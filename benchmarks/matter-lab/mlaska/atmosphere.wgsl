// AllWeatherJS multiple-scattering LUT and continuous Mediterranean cumulus.
// Distances in the cloud functions are kilometres. Scene positions are metres.
@group(0) @binding(10) var atmosphere:texture_3d<f32>;
@group(0) @binding(11) var cloudNoise:texture_3d<f32>;
@group(0) @binding(12) var dome:texture_2d<f32>;
@group(0) @binding(13) var sunAtlas:texture_2d<f32>;
const SKY_W=select(1152.,384.,PHONE);
const SKY_H=select(320.,112.,PHONE);
const PI=3.141592654;
fn octSky(d:vec3f)->vec2f{
 return vec2f(.5+atan2(d.x,-d.z)/(2.*PI),clamp((sqrt(.3025+1.80*asin(sat(d.y))*(2./PI))-.55)/.9,.004,.996));
}
fn environment(d:vec3f)->vec3f{
 return textureSampleLevel(dome,sm,octSky(d),0.).rgb;
}
// Stars live in a rotating octahedral chart. Render only in visible sky,
// after reconstruction, so they stay sharp without speckling reflections.
fn nightLights(d:vec3f,mu:f32)->vec3f{
 let theta=(C.climate.z-22.7)*PI/12.;
 let axis=vec3f(-.114,.684,-.721);
 let r=d*cos(theta)+cross(axis,d)*sin(theta)+axis*dot(axis,d)*(1.-cos(theta));
 let q=r/(abs(r.x)+abs(r.y)+abs(r.z));
 let xy=select(q.xz,(1.-abs(q.zx))*sign(q.xz),q.y<0.)*137.;
 let code=floor(xy);
 let lum=hash2(code);
 // Invert the chart for radial falloff, so points stay round near its edges.
 let centre=(code+.5+.61*(vec2f(hash2(code+21.3),hash2(code+13.7))-.5))/137.;
 let y=1.-abs(centre.x)-abs(centre.y);
 let axisXZ=select(centre,(1.-abs(centre.yx))*sign(centre),y<0.);
 let off=r-normalize(vec3f(axisXZ.x,y,axisXZ.y));
 let radius=clamp(.00042+.93*C.up.w/C.opt.y,.00069,.0022);
 let power=pow(lum,29.)*exp(-dot(off,off)/(radius*radius));
 let stars=mix(vec3f(.27,.35,.51),vec3f(.66,.55,.4),hash2(code-16.1))*power;
 let sky=stars*smoothstep(.04,.39,d.y)*exp(-.53*C.met.z);
 if(mu<.99992){return sky;}
 let u=sunR();let v=sunUp();
 let disk=vec2f(dot(d,u),dot(d,v))/.0073;
 let h=sqrt(sat(1.-dot(disk,disk)));
 let aa=clamp(140.*C.up.w/C.opt.y,.025,.32);
 let mask=1.-smoothstep(1.-aa,1.+aa,length(disk));
 let phase=smoothstep(-.04,.2,dot(vec3f(disk,h),vec3f(-.53,.17,.827)));
 let seas=.66+.11*sin(7.*disk.x+3.*sin(3.*disk.y))+.13*h;
 return mix(sky,C.beam.rgb*(.43+16.*phase*seas),mask);
}
// Four offset bilinear taps reconstruct the cached sky for the background.
// Materials retain the single-sample reflection path.
fn skyVisible(d:vec3f)->vec3f{
 let uv=octSky(d);
 let a=vec2f(.488,.323)/vec2f(SKY_W,SKY_H);
 let b=vec2f(a.y*SKY_H/SKY_W,-a.x*SKY_W/SKY_H);
 let filtered=.25*(textureSampleLevel(dome,sm,uv+a,0.)+textureSampleLevel(dome,sm,uv-a,0.)+textureSampleLevel(dome,sm,uv+b,0.)+textureSampleLevel(dome,sm,uv-b,0.));
 let mu=dot(C.sun.xyz,d);
 let disc=smoothstep(.999982,.999995,mu);
 var emit=C.beam.rgb*(disc*34.);
 if(C.climate.y>.001&&filtered.a>.002){
   emit=mix(emit,nightLights(d,mu),C.climate.y);
 }
 return filtered.rgb+filtered.a*emit;
}
fn zenithColor(d:vec3f)->vec3f{
 let cosPhi=dot(normalize(d.xz+vec2f(.000001)),normalize(C.sun.xz+vec2f(.000001)));
 let x=acos(clamp(cosPhi,-1.,1.))/PI;
 let uvw=vec3f(x,sqrt(sat(d.y)),sqrt(sat(C.sun.y)));
 let cell=(uvw*vec3f(63.,39.,23.)+.5)/vec3f(64.,40.,24.);
 let color=textureSampleLevel(atmosphere,clampSam,cell,0.).rgb;
 return color*vec3f(.54,.802,1.115)*mix(1.72,1.12,smoothstep(.0,.3,C.sun.y));
}
// Condensation and erosion share the same wind-advected world coordinates.
// Shear and column humidity vary the lifting level and the growth ceiling.
fn windAt(y:f32)->vec2f{return vec2f(.819,.574)*C.met.y*(1.+.15*smoothstep(.8,3.7,y));}
fn cloudDensity(pos:vec3f,detail:f32)->f32{
 let h=pos.y;
 if(C.sun.w<.001||h<.55||h>4.12){return 0.;}
 let flat=C.fill.w;
 let drift=vec2f(4.72,11.2)+vec2f(3.4,-4.4)*max(0.,flat-.22)-windAt(h)*C.beam.w*.001;
 let xz=pos.xz+drift-.146*h*vec2f(.76,.44);
 let field=textureSampleLevel(cloudNoise,sm,vec3f(xz.x,.31,xz.y)*.048,0.).rg;
 let base=.94+.34*(field.y-.5)-.32*flat;
 let cap=base+(3.03-1.82*flat)*(.64+.44*field.x);
 let u=(h-base)/(cap-base);
 if(u<-.12||u>1.13){return 0.;}
 let profile=.40*sq(max(0.,(u-.24)*1.35))+.69*sq(max(0.,(.187-u)*4.4));
 let humidity=.745*(field.x-.5)+.061*flat+(C.sun.w-.49)*.88-.121-profile;
 if(humidity<-.36){return 0.;}
 let seed=vec3f(xz.x,h,xz.y);
 let vertical=vec3f(.135,.103,.135);
 let weather=textureSampleLevel(cloudNoise,sm,seed*vertical+.022*field.x,0.).rg;
 let body=humidity+.46*(weather.x-.5)+.165*(weather.y-.5);
 if(body<-.205){return 0.;}
 // A deformed, roughly isotropic 3D erosion field rounds the towers and lobes.
 let p=seed+.27*(vec3f(weather,field.y)-.5);
 let bill=textureSampleLevel(cloudNoise,sm,p.yzx*.303,0.).rg;
 var shape=body+.326*(bill.x-.5)+.17*(bill.y-.5);
 if(detail>.01&&abs(shape)<.205){
   let tuft=textureSampleLevel(cloudNoise,sm,p*.96+bill.x*.093,0.).rg;
   shape+=detail*(.113*(tuft.x-.5)+.064*(tuft.y-.5));
 }
 return smoothstep(-.051,.110,shape)*smoothstep(.0,.135,C.sun.w);
}
fn cloudSun(p:vec3f)->vec2f{
 let L=C.sun.xyz;
 var depth=cloudDensity(p+L*.046,.5)*.108;
 depth+=cloudDensity(p+L*.188,.0)*.24;
 depth+=cloudDensity(p+L*.493,.0)*.42;
 depth+=cloudDensity(p+L*1.06,.0)*.78;
 let optical=depth*7.5;
 return vec2f(exp(-optical),.65*exp(-optical*.28)+.35*exp(-optical*.085));
}
fn sunTrans(p:vec3f)->f32{
 let uv=(p.xz-p.y*C.sun.xz/max(.12,C.sun.y))/1800.+.5;
 return textureSampleLevel(sunAtlas,clampSam,uv,0.).r;
}
@fragment fn sunFog(in:SkyV)->@location(0) vec4f{
 let p=vec3f((in.clip.x/128.-.5)*1.8,0.,(in.clip.y/128.-.5)*1.8);
 let s=C.sun.xyz;let count=select(36,16,PHONE);
 let stepLength=min(28.,3.48/s.y)/f32(count);
 var tau=0.;
 for(var j=0;j<count;j++){
  let t=.56/s.y+stepLength*(f32(j)+.5);
  tau+=cloudDensity(p+s*t,0.)*stepLength;
  if(tau>1.){break;}
 }
 return vec4f(.13+.87*exp(-6.8*tau),0.,0.,1.);
}
fn scatterDeck(origin:vec3f,d:vec3f,air:vec3f,phaseNoise:f32)->vec4f{
 let mu=sat(dot(d,C.sun.xyz));
 let start=(.54-origin.y)/max(.006,d.y);
 let end=min(33.,(3.88-origin.y)/max(.006,d.y));
 if(end<=start){return vec4f(air,1.);}
 let count=select(select(60,90,C.opts.x>.5),24,PHONE);
 let dt=(end-start)/f32(count);
 var T=1.;var Li=vec3f(0.);
 let phase=.67+.46*pow(mu,5.)+1.05*pow(mu,23.)+1.74*pow(mu,134.);
 let boost=1.-.48*C.met.x-.14*C.climate.x;
 let dusk=1.-smoothstep(.0,.58,C.sun.y);
 for(var j=0;j<count;j++){
  // Aperiodic strata keep successive rays from revealing horizontal slices.
  let shift=.5+.478*(fract(phaseNoise+f32(j)*.618033989)-.5);
  let s=(f32(j)+shift)/f32(count);
  let dist=start+(end-start)*s*(.52+.48*s);
  let p=origin+d*dist;
  let density=cloudDensity(p,1.-smoothstep(8.,28.,dist));
  if(density>.002){
   let opacity=1.-exp(-density*dt*(.52+.96*s)*(7.85+4.*C.met.x));
   let incoming=cloudSun(p);
   let ceiling=cloudDensity(p+vec3f(0,.215,0),0.);
   let ambient=C.fill.xyz*(.64+1.09*smoothstep(.69,2.6,p.y))*(1.-.52*ceiling);
   let powder=.71+.31*(1.-exp(-6.*density));
   let diffuse=ambient*vec3f(.88,.94,1.06)+C.beam.xyz*incoming.y*.33;
   let bright=diffuse*boost+C.beam.xyz*phase*incoming.x*powder*vec3f(1.,.98-.15*dusk,.94-.26*dusk);
   let aerial=exp(-dist*(.041+.056*C.met.z));
   Li+=T*opacity*mix(air,bright,aerial);
   T*=1.-opacity;
   if(T<.007){break;}
  }
 }
 return vec4f(Li+air*T,T);
}
@fragment fn skyBake(in:SkyV)->@location(0) vec4f{
 let uv=in.clip.xy/vec2f(SKY_W,SKY_H);
 let a=(uv.x-.5)*2.*PI;let h=sin(uv.y*(.55+.45*uv.y)*PI*.5);
 let r=sqrt(1.-h*h);let d=vec3f(sin(a)*r,h,-cos(a)*r);
 let air=zenithColor(d);
 let mu=sat(dot(d,C.sun.xyz));
 let night=C.climate.y;
 let winter=C.climate.x;
 let haze=mix(mix(vec3f(.56,.68,.794),vec3f(.158,.212,.297),C.met.x),vec3f(.56,.622,.72),winter);
 let dusk=1.-smoothstep(.08,.49,C.sun.y);
 var sky=mix(air,haze,min(.97,.235*C.met.z+.72*C.met.x+.67*winter+.39*smoothstep(.9,1.75,C.met.z))*exp(-(1.55-C.met.x-.81*winter)*h));
 let blueHour=vec3f(.058,.087,.145)*exp(-4.85*h)+vec3f(.003,.007,.019);
 sky=mix(sky,blueHour,night);
 // Fibrous cirrus is a single optically thin high-altitude sheet whose
 // opacity varies with direction. It is attenuated by the lower volume.
 let plane=.001*C.eye.xz+d.xz*7.78/max(.035,h)-windAt(7.78)*C.beam.w*.001;
 let curl=textureSampleLevel(cloudNoise,sm,vec3f(plane*.012,.76),0.).rg;
 let fibre=textureSampleLevel(cloudNoise,sm,vec3f((plane.x+.66*plane.y)*.025+curl.y*.12,(plane.y-.58*plane.x)*.097+curl.x*.19,.127),0.).rg;
 let ice=textureSampleLevel(cloudNoise,sm,vec3f(plane*.087+fibre*.041,.253),0.).rg;
 let veil=.104*smoothstep(.525,.82,.17*curl.x+.19*curl.y+.28*fibre.x+.22*fibre.y+.14*ice.x)*smoothstep(.10,.58,C.sun.w)*smoothstep(.04,.16,h);
 sky=mix(sky,C.fill.rgb+C.beam.rgb*(.66+.42*pow(mu,5.)),veil);
 sky=mix(sky,vec3f(.964,.449,.232),.61*dusk*exp(-5.2*h)*mu*(1.-night)*(1.-winter));
 // Mie forward peak for the sun, much softer aureole for moonlight.
 let sunGlow=(pow(mu,124.)*.21+pow(mu,1480.)*.7+pow(mu,19700.)*mix(6.2,.43,night))*(1.-veil);
 let phaseNoise=fract(52.982*fract(dot(in.clip.xy,vec2f(.06711056,.00583715))));
 let cloudy=scatterDeck(C.eye.xyz*.001,d,sky,phaseNoise);
 let result=cloudy.rgb+C.beam.rgb*sunGlow*cloudy.a;
 return vec4f(max(vec3f(.0001),result),cloudy.a*(1.-veil));
}
fn hazePath(rgb:vec3f,dist:f32,d:vec3f)->vec3f{
 let trans=exp(-dist*(.000155+.0006*smoothstep(170.,1340.,dist)+C.met.z*.00067+C.met.x*.00209+C.climate.x*.0046));
 let L=C.sun.xyz;
 let haze=mix(vec3f(.56,.704,.84),vec3f(.222,.278,.329),C.met.x);
 let weather=max(C.met.x,C.climate.x);
 let hazeLight=mix(haze,C.fill.rgb*.79+C.beam.rgb*.42,.66)*mix(vec3f(1.),vec3f(.74,.916,1.13),weather);
 let skyLight=mix(hazeLight,vec3f(.046,.073,.126),C.climate.y);
 let tint=skyLight+C.beam.rgb*.41*pow(sat(dot(L,d)),8.);
 return mix(tint,rgb,trans);
}
