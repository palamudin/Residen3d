// RGB stores bounded single-bounce diffuse irradiance plus in-scattering.
// In Apex it also carries a signed correction for lost sky illumination.
// Alpha records opaque eye depth for reprojection and edge-aware resolve.
// Never feed the composite back into the diffuse gather.
struct PriorLens{
 right:vec4f, up:vec4f, forward:vec4f, sample:vec4f
}
@group(0) @binding(40) var indirectMap:texture_2d<f32>;
@group(0) @binding(41) var<uniform> prior:PriorLens;
@group(0) @binding(43) var firstReturn:texture_2d<f32>;

fn diffuseGather(uv:vec2f,view:vec3f,z:f32)->vec3f{
 let size=vec2f(textureDimensions(depth));
 let dx=vec2f(1./size.x,0.);
 let dy=vec2f(0.,1./size.y);
 // Shorter one-sided depth slope ignores the far surface at silhouettes.
 let dl=z-zView(uv-dx);let dr=zView(uv+dx)-z;
 let dt=z-zView(uv-dy);let db=zView(uv+dy)-z;
 let m=z*2.*C.aim.w/size.y;
 let slope=vec2f(select(dr,dl,abs(dl)<abs(dr)),select(db,dt,abs(dt)<abs(db)));
 let normal=normalize(vec3f(slope,-m-dot(view.xy,slope)));
 let base=textureSampleLevel(hdr,clampSam,uv,0.).rgb;
 let radius=min(.088,1.42/(2.*C.aim.w*z));
 let axis=vec2f(1./C.right.w,1.);
 let spin=prior.sample.zw;
 let turn=mat2x2f(spin,vec2f(-spin.y,spin.x));
 var flux=vec3f(0.);
 // Integrate a rotating cosine-weighted neighbourhood in eye space.
 // XY in this basis points to screen right and down, Z points forward.
 for(var i=0;i<8;i++){
  let du=(turn*C.spiral[i].xy)*(.35355339*radius);
  let tap=uv+du*axis;
  if(any(tap<vec2f(0.))||any(tap>=vec2f(1.))){continue;}
  let other=zView(tap);
  let delta=view*(other-z)+vec3f(du*other*(2.*C.aim.w),0.);
  let r2=dot(delta,delta);
  if(r2<2.56){
   let facing=sat(.075+dot(normal,delta)*inverseSqrt(r2+.0004));
   let weight=facing*(1.-.390625*r2)/(1.+1.8*r2);
   let colour=textureLoad(hdr,vec2i(tap*size),0).rgb;
   flux+=min(colour,vec3f(1.25))*weight;
  }
 }
 let reflectance=sqrt(clamp(base,vec3f(.01),vec3f(.72)));
 return min(flux*reflectance*.090,vec3f(.084))*(1.-smoothstep(24.,42.,z));
}

// Walk ten azimuths outwards. Each new horizon segment replaces part of
// the sky with indirect light from the surface that hides it. Only count
// newly covered angles so a long wall doesn't contribute once per tap.
fn horizonGather(uv:vec2f,view:vec3f,z:f32,pixel:vec2f,radiance:texture_2d<f32>,second:bool)->vec4f{
 let dim=vec2i(textureDimensions(depth));
 let size=vec2f(dim);
 let support=vec2f(textureDimensions(radiance));
 let pos=vec2i(uv*size);
 let dx=vec2f(1./size.x,0.);
 let dy=vec2f(0.,1./size.y);
 let left=z-zView(uv-dx);let right=zView(uv+dx)-z;
 let up=z-zView(uv-dy);let down=zView(uv+dy)-z;
 let m=z*2.*C.aim.w/size.y;
 let slope=vec2f(select(right,left,abs(left)<abs(right)),select(down,up,abs(up)<abs(down)));
 let normal=normalize(vec3f(slope,-m-dot(view.xy,slope)));
 let worldUp=vec3f(C.right.y,-C.up.y,C.aim.y);
 let base=textureLoad(hdr,pos,0).rgb;
 // Snap samples to the exact projection of the depth texel. Assuming
 // continuous offsets here produces false occlusion on tilted roads.
 // Alternate short contact sectors with wider paths to the opposite
 // shoulder. This preserves fine shadows near the tyre without charging
 // a second full neighbourhood search to every pixel.
 let radius=max(5.,min(.185*size.y,2.52/m));
 let jitter=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
 let angle=.62831853*jitter+select(0.,.31415927,second);
 var dir=vec2f(cos(angle),sin(angle));
 let turn=mat2x2f(vec2f(.809016994,.587785252),vec2f(-.587785252,.809016994));
 var flux=vec3f(0.);
 var occlusion=0.;
 for(var sector=0;sector<10;sector++){
  var horizon=0.;
  let phase=fract(jitter+.381966*f32(sector));
  let reach=radius*select(.54,1.,(sector&1)==0||second);
  for(var j=0;j<5;j++){
   let u=(f32(j)+phase+.25)*.2;
   var tap=pos+vec2i(round(dir*(1.25+reach*u*u*u)));
   if(any(tap<vec2i(0))||any(tap>=dim)){break;}
   var emitter=tap;
   if(second){
    // Depth and radiance must address the same surface at the half-
    // resolution source, even with odd viewport sizes or a thin rail.
    emitter=vec2i((vec2f(tap)+.5)*support/size);
    tap=vec2i((vec2f(emitter)+.5)*size/support);
   }
   let offset=vec2f(tap-pos);
   let other=linearDepth(textureLoad(depth,tap,0));
   let delta=view*(other-z)+vec3f(offset*(2.*C.aim.w*other/size.y),0.);
   let d2=dot(delta,delta);
   let omega=delta*inverseSqrt(max(1.e-8,d2));
   // Attenuate distant, disconnected silhouettes and ignore grazing
   // tangents. Scale the minimum bias with the pixel cone at the receiver.
   let facing=sat(dot(normal,omega)-.036-(.00075+.032*m)*inverseSqrt(max(1.e-8,d2)));
   let block=facing*(1.-smoothstep(.11,6.35,d2))/(1.+.54*d2);
   if(block>horizon){
    let segment=block-horizon;
    let skyFacing=sat(.5+.5*dot(worldUp,omega));
    occlusion+=segment*(.66+.68*skyFacing);
    let source=textureLoad(radiance,emitter,0).rgb;
    // Limit direct glints and emission before estimating diffuse exitance.
    let brightest=max(source.x,max(source.y,source.z));
    // Compress highlights as a triplet. Clipping each channel would
    // turn bright copper gravel and yellow road paint into white light.
    let exitant=source/(1.+max(0.,brightest-.79)*.89);
    flux+=exitant*segment;
    horizon=block;
   }
  }
  dir=turn*dir;
 }
 let reflectance=sqrt(clamp(base,vec3f(.008),vec3f(.68)));
 let bounce=min(flux*reflectance*select(.084,.066,second),vec3f(select(.116,.037,second)));
 return vec4f(bounce,min(.49,occlusion*.072))*(1.-smoothstep(30.,56.,z));
}

// Only the nonnegative diffuse return enters the next transport step.
// Occlusion in alpha is applied once at the receiver. No historical
// samples, shafts or final display colour can become a secondary emitter.
@fragment fn firstReturnFS(v:SkyV)->@location(0)vec4f{
 let size=vec2f(textureDimensions(depth));
 let uv=(floor(v.uv*size)+.5)/size;
 let z=zView(uv);
 if(z>=56.){return vec4f(0.);}
 let view=vec3f((2.*uv-1.)*C.aim.w*vec2f(C.right.w,1.),1.);
 return horizonGather(uv,view,z,v.clip.xy,hdr,false);
}

fn forestAir(dir:vec3f,z:f32,pixel:vec2f)->vec3f{
 let mu=sat(dot(dir,C.sun.xyz));
 let travel=min(48.,z/max(.15,dot(dir,C.aim.xyz)));
 let woods=1.-smoothstep(3260.,3670.,C.eye.y);
 if(travel<1.2||mu<.035||woods<.001){return vec3f(0.);}
 // Transform the ray just once. Its projected slope samples the same
 // wrapping atlas as opaque receivers, including off-screen tree shadows.
 let origin=(C.sl*vec4f(C.eye.xyz,1.)).xyz;
 let slope=(C.sl*vec4f(dir,0.)).xyz;
 let deep=C.apex.y>.5;
 let taps=select(12,40,deep);
 let stride=travel/f32(taps);
 let shift=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715)))+prior.sample.y);
 let originUV=origin.xy*vec2f(.5,-.5)+.5+C.tune.yz;
 let stepUV=slope.xy*vec2f(.5,-.5);
 var amount=0.;
 for(var i=0;i<taps;i++){
  let t=(f32(i)+shift)*stride;
  let edge=abs(origin.xy+slope.xy*t-C.sunOffset.xy);
  let clear=textureSampleCompareLevel(shadows,shadSampler,originUV+stepUV*t,origin.z+slope.z*t-.0000008);
  let sun=mix(clear,1.,smoothstep(.76,.98,max(edge.x,edge.y)));
  amount+=sun*select(1.-t*.005,exp(-t*.009),deep);
 }
 let lobe=mu*mu*mu*mu;
 var beam=.00012+.00114*lobe+.00346*lobe*lobe*lobe*lobe*lobe*lobe;
 if(deep){
  // Broad forward scattering plus a narrower core at low sun.
  let core=.0039+.00165*(1.-smoothstep(.22,.48,C.sun.y));
  beam=.00016+.00136*lobe+core*pow(mu,30.);
 }
 if(C.apex.w>.5){beam*=cloudVisibility(C.eye.xyz+dir*(.5*travel));}
 return C.beam.rgb*amount*stride*beam*woods*smoothstep(.035,.44,mu)*smoothstep(1.2,3.,travel);
}

@fragment fn bounceFS(v:SkyV)->@location(0)vec4f{
 let deep=C.apex.y>.5;
 var uv=v.uv;
 if(deep){
  let size=vec2f(textureDimensions(depth));
  uv=(floor(uv*size)+.5)/size;
 }
 let z=min(128.,zView(uv));
 let view=vec3f((2.*uv-1.)*C.aim.w*vec2f(C.right.w,1.),1.);
 let ray=C.aim.xyz+C.right.xyz*view.x-C.up.xyz*view.y;
 let local=ray*z;
 var light=forestAir(normalize(ray),z,v.clip.xy);
 if(deep){
  if(z<56.){
   var incoming:vec4f;
   if(C.optics.x>.5){
    incoming=textureLoad(firstReturn,vec2i(v.clip.xy),0);
    light+=horizonGather(uv,view,z,v.clip.xy,firstReturn,true).rgb;
   }else{
    incoming=horizonGather(uv,view,z,v.clip.xy,hdr,false);
   }
   let base=textureLoad(hdr,vec2i(uv*vec2f(textureDimensions(depth))),0).rgb;
   light+=incoming.rgb-min(base,vec3f(.38))*vec3f(.86,.94,1.)*incoming.a;
  }
 }else if(z<42.){light+=diffuseGather(v.uv,view,z);}
 let toBody=local+(C.eye.xyz-C.body.xyz);
 let body=abs(vec3f(dot(toBody,C.bx.xyz),dot(toBody,C.by.xyz)-.87,dot(toBody,C.bz.xyz)));
 // The Virek moves independently of the terrain. Never drag static
 // radiance across its glass, cockpit, bodywork or a contact patch.
 if(prior.sample.x>.0&&any(body>vec3f(1.18,1.10,2.67))){
  let q=vec4f(local,1.);
  let clip=vec3f(dot(prior.right,q),dot(prior.up,q),dot(prior.forward,q));
  let oldUV=clip.xy*vec2f(.5,-.5)/max(.001,clip.z)+.5;
  if(clip.z>.09&&all(oldUV>vec2f(0.))&&all(oldUV<vec2f(1.))){
   let old=textureSampleLevel(indirectMap,clampSam,oldUV,0.);
   // Reject light trails when a fast lens reveals road behind a
   // guardrail. Project the acceptance depth from this pixel's cone.
   let cone=2.*C.aim.w*z/f32(textureDimensions(indirectMap).y);
   let error=abs(old.a-min(128.,clip.z))/select(.035+z*.028,.027+z*.011+2.4*cone,deep);
   let trust=prior.sample.x*(1.-smoothstep(.22,1.,error));
   let limit=.005+abs(light)*.62;
   light=mix(light,clamp(old.rgb,light-limit,light+limit),trust);
  }
 }
 return vec4f(light,z);
}

fn applyBounce(base:vec3f,uv:vec2f,center:f32)->vec3f{
 let z=min(128.,center);
 let deep=C.apex.y>.5;
 let threshold=select(.048+.043*z,.013+.016*z,deep);
 if(!deep){
  let sample=textureSampleLevel(indirectMap,clampSam,uv,0.);
  if(abs(sample.a-z)<threshold){return base+sample.rgb;}
 }
 // Reconstruct only taps on the same side of a foreground edge. Tiny
 // features without any valid neighbours retain their original shading.
 let dim=vec2i(textureDimensions(indirectMap));
 let p=uv*vec2f(dim)-.5;
 let f=fract(p);let start=vec2i(floor(p));
 var flux=vec3f(0.);var total=0.;
 for(var i=0;i<4;i++){
  let offset=vec2i(i&1,i>>1);
  let s=textureLoad(indirectMap,clamp(start+offset,vec2i(0),dim-1),0);
  let w=mix(1.-f,f,vec2f(offset));
  let weight=w.x*w.y*(1.-smoothstep(.6,2.,abs(s.a-z)/threshold));
  total+=weight;
  flux+=s.rgb*weight;
 }
 let resolved=base+flux/max(.15,total);
 if(deep){return max(base*.56,resolved);}
 return resolved;
}
