import {shelfCode} from './shore-distance.mjs'
// Single 20-km showcase water. The author FFT fields feed the same motion,
// cloud, world depth, reflection and final HDR/temporal work as dry terrain.
export function withOpenOcean(shader,shared=false,shore=false,shelf=false){
  function one(from,to){
    if(shader.split(from).length!==2)throw Error('Expanded ocean source seam missing: '+from.slice(0,49))
    shader=shader.replace(from,()=>to)
  }
  one('  let waterT=select(1e8,-frame.eye.y/min(-.000001,ray.y),ray.y<0.);',
      shared?'  let waterT=bitcast<f32>(pack4x8unorm(textureLoad(seaDistance,vec2i(pos.xy),0)));':
      '  let flat=select(1e8,-frame.eye.y/min(-.000001,ray.y),ray.y<0.);\n  var waterT=flat;\n  if ray.y<0.&&flat<33000. {waterT=heightSolve(frame.eye,ray,flat);}')
  if(shore){
    // Marine perspective between the eye and cloud base. Fade only
    // the cloud contribution, preserving clear sky and terrain radiance.
    one('  let sc=cloudAt(uv,select(travel,waterT,isSea));',`  let clouds=cloudAt(uv,select(travel,waterT,isSea));
  let airDistance=max(0.,1080.-frame.eye.y)/max(.025,ray.y);
  let airT=exp(-.000086*airDistance);
  let sc=vec4f(clouds.rgb*airT+sky(ray)*(1.-airT)*(1.-clouds.a),clouds.a);`)
    one('let humidity=.59;', 'let humidity=.82;')
  }
  const wash=shore?`
    // The resolved water/bed gap follows the same FFT intersection used
    // for visibility. Restrict foam work to the contact strip.
    var wash=opacity;
    let gap=wp.y-hit.y;
    if terrainDepth<1. && gap<.85 && waterT<740. {
      let sharp=1.-smoothstep(100.,435.,waterT);
      let streak=field(wp.xz*.023+wave.yz*.009+vec2f(.002,-.006)*frame.seconds);
      let lace=field(wp.xz*.166+.016*streak.gb+vec2f(-.014,.009)*frame.seconds);
      let pulse=.5+.5*sin(frame.seconds*1.19+windAt(wp.xz).y*8.+streak.r*3.);
      let front=.046+.18*pulse+.067*streak.b;
      let edge=1.-smoothstep(.005,front,gap);
      let wake=1.-smoothstep(.015,front*2.38,gap);
      let bubbles=mix(.43,smoothstep(.24,.68,lace.r+.28*streak.g-.16),sharp);
      let froth=(.10+.67*bubbles)*edge+.27*wake*bubbles*streak.g;
      wash=max(wash,froth*(1.-smoothstep(340.,740.,waterT)));
    }
    let whiteWater=foamLight*mix(vec3f(1.),skyBed*.75+sunColor*.12+.26,max(0.,wash-opacity));
    color=aerial(mix(shine,whiteWater,wash),ray,waterT,wp.y);`:
    '    color=aerial(mix(shine,foamLight,opacity),ray,waterT,wp.y);'
  const begin='    let wp=frame.eye+waterT*ray;',end='    let clip=frame.clip*vec4f(wp,1.);'
  const a=shader.indexOf(begin),b=shader.indexOf(end,a)
  if(a<0||b<0)throw Error('Expanded sea colour path moved')
  shader=shader.slice(0,a)+`    let wp=frame.eye+waterT*ray;
    let wave=oceanWave(wp.xz,waterT);
    let surfaceNormal=normalize(vec3f(-wave.y,1.,-wave.z));
    let v=-ray;
    let n=normalize(surfaceNormal+v*max(0.,.02-dot(surfaceNormal,v)));
    let nv=max(.02,dot(n,v));
    let refracted=refract(ray,n,1./1.3335);
    let reflectRay=reflect(ray,n);
    let uvShift=clamp(uv+n.xz*${shore?'(.18+.10*(1.-nv))':'.037'},vec2f(.002),vec2f(.998));
    let mirror=textureSampleLevel(reflected,linearRepeat,uvShift,1.2+min(3.,22.*wave.w));
    let cloudReflection=textureSampleLevel(cloudSea,linearRepeat,uvShift,0.);
    let reflectedSky=mix(sky(reflectRay),cloudReflection.rgb/max(.0001,cloudReflection.a),cloudReflection.a);
    let light=vec3f(.49010709,.45404007,-.74407168);
    let receiver=worldLight(wp);
    let dayUV=clamp((wp.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
    let sunColor=vec3f(6.,5.4,4.44)*textureSampleLevel(cloudDirect,linearRepeat,dayUV,0.).r*sampledSun(wp,n,receiver.direct);
    ${shore?`let skyAverage=mix(vec3f(.21,.32,.407),sky(reflectRay),.4);
    let cloudImage=mix(reflectedSky,skyAverage,clamp(.24+6.*wave.w+.19*exp(-9.*nv),0.,.84));
    let reflection=cloudImage*(1.-mirror.a)+mirror.rgb;`:'let reflection=mix(reflectedSky,mirror.rgb,mirror.a);'}
    // Estimate the displacement using the real depth underneath the incident
    // view ray, then accept a refracted sample only if it is below the wave.
    let bedY=select(-55.,min(wp.y-.03,hit.y),terrainDepth<1.);
    let path0=clamp((bedY-wp.y)/min(-.06,refracted.y),.01,160.);
    var bottom=wp+path0*refracted;
    let bentClip=frame.clip*vec4f(bottom,1.);
    let bentUv=bentClip.xy/max(.001,bentClip.w)*vec2f(.5,-.5)+.5;
    var bed=vec3f(.135,.128,.101);
    var observed=false;
    if bentClip.w>0.&&all(bentUv>vec2f(.001))&&all(bentUv<vec2f(.999)){
      let ij=vec2i(bentUv*frame.size);
      let backZ=textureLoad(surface,ij,i);
      let Q=frame.rays*vec4f(bentUv*vec2f(2.,-2.)+vec2f(-1.,1.),backZ,1.);
      let bedPoint=frame.eye+Q.xyz/Q.w;
      if backZ<1.&&bedPoint.y<wp.y-.025&&dot(bedPoint-wp,refracted)>0. {
        bottom=bedPoint;
        bed=textureLoad(terrain,ij,i).rgb;
        observed=true;
      }
    }
    let path=clamp(dot(bottom-wp,refracted),.01,160.);
    let dz=max(.015,wp.y-bottom.y);
    let absorption=vec3f(.428,.126,.156);
    let trans=exp(-absorption*path);
    // Author photon map is at one optical calibration depth. Fade its
    // contrast away from that range and when sub-pixel, not a painted decal.
    let spot=waveAt(bottom.xz*512./4.6,512,0u,2u).rgb;
    let sharpness=(1.-smoothstep(.04,.38,waterT/frame.size.y))*exp(-.26*abs(dz-oceanSettings.z))${shore?'*smoothstep(.05,.67,dz)':''};
    let caustic=mix(vec3f(1.),clamp(spot,vec3f(.18),vec3f(5.5)),sharpness);
    let refractSun=refract(-light,vec3f(0.,1.,0.),1./1.3335);
    let sunBed=caustic*sunColor*(1.-dielectric(light.y))*(-refractSun.y)*exp(-absorption*dz/max(.2,-refractSun.y));
    let skyBed=vec3f(.4285,.4838,.5391)*exp(-vec3f(.4112,.0948,.1152)*dz*1.25);
    // The refracted scene already has diffuse illumination and AO. Apply
    // underwater spectral filtering and caustic redistribution, not a second
    // copy of the same irradiance. A material-only fallback does need light.
    let drySun=min(1.,max(0.,light.y))*receiver.direct;
    let skyWeight=receiver.sky*.55+.17;
    let sunWater=exp(-absorption*dz/max(.2,-refractSun.y))*(1.-dielectric(light.y));
    let inWater=(skyWeight*exp(-absorption*dz*1.25)+drySun*caustic*sunWater)/(skyWeight+drySun);
    let outgoing=select(bed*(sunBed+skyBed+receiver.bounce),bed*inWater,observed);
    ${shelf?`var under=trans*outgoing+vec3f(.024,.12,.163)*(1.-trans);
    ${shelfCode}
    if extension>0. {
      let offshore=max(0.,coastDistance);
      let trench=field(wp.xz*.0036).g;
      let deep=.02+offshore*(.057+.0014*offshore*offshore)*(.86+.33*trench);
      let depth=max(.04,wp.y+deep);
      let through=exp(-absorption*depth*(1.1/max(.22,-refracted.y)+1.4));
      let sandLight=vec3f(.158,.129,.096)*(skyWeight+.4*drySun)*(.78+.47*trench);
      let ocean=vec3f(.024,.12,.163);
      under=mix(under,mix(ocean,sandLight,through),extension);
    }`:'let under=trans*outgoing+vec3f(.024,.12,.163)*(1.-trans);'}
    let halfDir=normalize(v+light);
    let nh=max(0.,dot(n,halfDir));let nl=max(0.,dot(n,light));
    let a2=max(.00012,.00012+1.2*wave.w+.000025*waterT);
    let c2=max(nh*nh,.0001);
    let D=exp(-(1.-c2)/(c2*a2))/(3.14159265359*a2*c2*c2);
    let visibility=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+.00001);
    let spec=sunColor*min(12000.,D*visibility*dielectric(dot(halfDir,v))*nl);
    let F=dielectric(nv)${shore?'*(1.-min(.22,3.9*wave.w))':''};
    let foam=waveFoam(wp.xz);
    let young=smoothstep(.015,.20,foam.y);
    let age=smoothstep(.3,6.,foam.w);
    let area=clamp(waveAt(wp.xz*256./4.6,256,196608u,0u).w,.18,4.);
    let limiting=mix(area,1.,smoothstep(.012,.08,waterT*1.25/frame.size.y/max(.18,nv)));
    let concentration=max(0.,foam.x-.004)/max(.05,limiting)*exp(-max(0.,limiting-1.)*(18.+age*60.));
    let opacity=1.-exp(-smoothstep(.025,.045,concentration)*(1.4+young*2.5)*(1.-age*.30));
    let foamLight=vec3f(.86,.88,.85)*(.6+.4*nl)*(.90+.10*young);
    let shine=mix(under,reflection,F)+spec;
${wash}
`+shader.slice(b)
  one('@group(1) @binding(5) var surface:', '@group(1) @binding(5) var cloudDirect:texture_2d<f32>;\n@group(1) @binding(6) var surface:')
  if(shared)one('@group(1) @binding(6) var surface:',
    '@group(1) @binding(6) var seaDistance:texture_2d<f32>;\n@group(1) @binding(7) var surface:')
  if(shelf){
    const i=shared?7:6
    one('@group(1) @binding('+i+') var surface:',
      '@group(1) @binding('+i+') var shoreDistance:texture_2d<f32>;\n@group(1) @binding('+(i+1)+') var surface:')
  }
  return shader
}
