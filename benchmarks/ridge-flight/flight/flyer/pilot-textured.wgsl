struct View {
  clip:mat4x4f,
  body:mat4x4f,
  eye:vec3f,
  gust:f32,
  time:f32,
  padding:vec3f,
}
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage,read> bones:array<mat4x4f>;
@group(0) @binding(2) var baseMap:texture_2d<f32>;
@group(0) @binding(3) var normalMap:texture_2d<f32>;
@group(0) @binding(4) var materialMap:texture_2d<f32>;
@group(0) @binding(5) var atlasSampler:sampler;
@group(1) @binding(0) var sceneDepth:texture_depth_multisampled_2d;
struct Input {
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) uv:vec2f,
  @location(3) joints:vec4u,
  @location(4) weights:vec4f,
  @location(5) cloth:f32,
  @location(6) collar:f32,
}
struct Lit {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) normal:vec3f,
  @location(2) uv:vec2f,
  @location(3) collar:f32,
}
@vertex fn vertex(i:Input)->Lit {
  let skin=bones[i.joints.x]*i.weights.x+bones[i.joints.y]*i.weights.y+
           bones[i.joints.z]*i.weights.z+bones[i.joints.w]*i.weights.w;
  var p=skin*vec4f(i.p,1.);
  let n=normalize((skin*vec4f(i.n,0.)).xyz);
  // Local interior only. No displacement where a membrane meets the suit.
  let flutter=i.cloth*i.cloth*view.gust;
  p=vec4f(p.xyz+n*(.003*flutter*sin(i.p.x*27.+i.p.y*12.+view.time*12.)+
    .0015*flutter*sin(i.p.y*43.-view.time*18.)),p.w);
  let w=view.body*p;
  let clip=view.clip*w;
  // World geometry starts at 80 cm. Use a near plane for the pilot
  // without changing screen XY or the shared world projection.
  let nearClip=vec4f(clip.xy,clip.w-.025,clip.w);
  return Lit(nearClip,w.xyz,(view.body*vec4f(n,0.)).xyz,i.uv,i.collar);
}
// Same display transfer as Cloudsurf's temporal resolve. This near-body pass
// is drawn after world history, so changing pose cannot leave a ghost trail.
fn display(linear:vec3f)->vec3f {
  let rgb=max(linear,vec3f(0.));
  let l=dot(rgb,vec3f(.2126,.7152,.0722));
  let tone=select(l,1.-.4*exp(-(l-.6)/.4),l>.6);
  let c=rgb*(tone/max(1e-8,l));
  let peak=max(c.r,max(c.g,c.b));
  let weight=select(1.,(1.-tone)/max(.00001,peak-tone),peak>1.);
  let g=clamp(vec3f(tone)+(c-tone)*weight,vec3f(0.),vec3f(1.));
  return select(1.055*pow(g,vec3f(1./2.4))-.055,12.92*g,g<=vec3f(.0031308));
}
@fragment fn pixel(i:Lit,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let surface=normalize(i.normal)*select(-1.,1.,front);
  let dx=dpdx(i.world);let dy=dpdy(i.world);
  let ux=dpdx(i.uv);let uy=dpdy(i.uv);
  let t=cross(dy,surface)*ux.x+cross(surface,dx)*uy.x;
  let b=cross(dy,surface)*ux.y+cross(surface,dx)*uy.y;
  let denom=max(dot(t,t),dot(b,b));
  let nm=textureSample(normalMap,atlasSampler,i.uv).xyz*2.-1.;
  let n=normalize(mix(normalize(surface*max(.1,nm.z)+(t*nm.x+b*nm.y)*inverseSqrt(max(denom,1e-12))),surface,clamp(i.collar*.75,0.,1.)));
  // Dark textile balaclava liner at the headless first-person cut.
  let collar=clamp(i.collar,0.,1.);
  let clothColor=vec3f(.034,.040,.047);
  let color=mix(textureSample(baseMap,atlasSampler,i.uv).rgb,clothColor,collar);
  let rm=textureSample(materialMap,atlasSampler,i.uv).gb;
  let pixel=vec2i(i.clip.xy);
  var z=0.;
  for(var k=0;k<4;k++){z=max(z,textureLoad(sceneDepth,pixel,k));}
  let worldClip=view.clip*vec4f(i.world,1.);
  if worldClip.z/worldClip.w>z+.0004 {discard;}
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let v=normalize(view.eye-i.world);
  let h=normalize(v+sun);
  let hemi=mix(vec3f(.24,.22,.20),vec3f(.48,.56,.65),n.y*.5+.5);
  let nl=max(0.,dot(n,sun));
  let direct=vec3f(.73,.67,.59)*nl;
  let r=mix(clamp(rm.x,.16,1.),.88,collar);
  let metallic=rm.y*(1.-collar);
  let f0=mix(vec3f(.031),color,metallic);
  let nv=max(.035,dot(n,v));let nh=max(0.,dot(n,h));
  let a2=r*r*r*r;
  let k=1.+(a2-1.)*nh*nh;
  let d=a2/(3.141593*k*k);
  let visibility=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  let f=f0+(1.-f0)*pow(1.-max(0.,dot(h,v)),5.);
  let spec=min(vec3f(1.8),f*d*visibility*nl*.68)+f*(.035+.09*(1.-r));
  return vec4f(display(color*(hemi+direct)*(1.-.70*metallic)+spec),1.);
}
