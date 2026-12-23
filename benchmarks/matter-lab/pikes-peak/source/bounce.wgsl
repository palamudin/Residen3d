// RGB stores bounded single-bounce diffuse irradiance plus in-scattering.
// Alpha records opaque eye depth for reprojection and edge-aware resolve.
// Never feed the composite back into the diffuse gather.
struct PriorLens{
 right:vec4f, up:vec4f, forward:vec4f, sample:vec4f
}
@group(0) @binding(40) var indirectMap:texture_2d<f32>;
@group(0) @binding(41) var<uniform> prior:PriorLens;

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

fn forestAir(dir:vec3f,z:f32,pixel:vec2f)->vec3f{
 let mu=sat(dot(dir,C.sun.xyz));
 let travel=min(48.,z/max(.15,dot(dir,C.aim.xyz)));
 let woods=1.-smoothstep(3260.,3670.,C.eye.y);
 if(travel<1.2||mu<.035||woods<.001){return vec3f(0.);}
 // Transform the ray just once. Its projected slope samples the same
 // wrapping atlas as opaque receivers, including off-screen tree shadows.
 let origin=(C.sl*vec4f(C.eye.xyz,1.)).xyz;
 let slope=(C.sl*vec4f(dir,0.)).xyz;
 let taps=12;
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
  amount+=sun*(1.-t*.005);
 }
 let lobe=mu*mu*mu*mu;
 let beam=.00012+.00114*lobe+.00346*lobe*lobe*lobe*lobe*lobe*lobe;
 return C.beam.rgb*amount*stride*beam*woods*smoothstep(.035,.44,mu)*smoothstep(1.2,3.,travel);
}

@fragment fn bounceFS(v:SkyV)->@location(0)vec4f{
 let z=min(128.,zView(v.uv));
 let view=vec3f((2.*v.uv-1.)*C.aim.w*vec2f(C.right.w,1.),1.);
 let ray=C.aim.xyz+C.right.xyz*view.x-C.up.xyz*view.y;
 let local=ray*z;
 var light=forestAir(normalize(ray),z,v.clip.xy);
 if(z<42.){light+=diffuseGather(v.uv,view,z);}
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
   let error=abs(old.a-min(128.,clip.z))/(.035+z*.028);
   let trust=prior.sample.x*(1.-smoothstep(.22,1.,error));
   let limit=.005+light*.62;
   light=mix(light,clamp(old.rgb,light-limit,light+limit),trust);
  }
 }
 return vec4f(light,z);
}

fn applyBounce(base:vec3f,uv:vec2f,center:f32)->vec3f{
 let z=min(128.,center);
 let sample=textureSampleLevel(indirectMap,clampSam,uv,0.);
 let threshold=.048+.043*z;
 if(abs(sample.a-z)<threshold){return base+sample.rgb;}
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
 return base+flux/max(.15,total);
}
