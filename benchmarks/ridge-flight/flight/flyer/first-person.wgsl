struct View {
  clip:mat4x4f,
  body:mat4x4f,
  eye:vec3f,
  power:f32,
}
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage,read> parts:array<mat4x4f>;
@group(1) @binding(0) var sceneDepth:texture_depth_multisampled_2d;
struct Input {
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) color:vec3f,
  @location(3) material:vec4f,
}
struct Lit {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) normal:vec3f,
  @location(2) color:vec3f,
  @location(3) material:vec3f,
}
@vertex fn vertex(input:Input)->Lit {
  let model=view.body*parts[u32(input.material.w)];
  let p=model*vec4f(input.p,1.);
  return Lit(view.clip*p,p.xyz,(model*vec4f(input.n,0.)).xyz,input.color,input.material.xyz);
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
@fragment fn pixel(input:Lit,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let pixel=vec2i(input.clip.xy);
  var depth=0.;
  for(var i=0;i<4;i++){depth=max(depth,textureLoad(sceneDepth,pixel,i));}
  if input.clip.z>depth+.0004 { discard; }
  let n=normalize(input.normal)*select(-1.,1.,front);
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let v=normalize(view.eye-input.world);
  let h=normalize(v+sun);
  let hemi=mix(vec3f(.24,.22,.20),vec3f(.48,.56,.65),n.y*.5+.5);
  let direct=vec3f(.73,.67,.59)*max(0.,dot(n,sun));
  let r=clamp(input.material.x,.14,1.);
  let m=input.material.y;
  let spec=mix(vec3f(.035),input.color,m)*pow(max(0.,dot(n,h)),mix(88.,7.,r))*(.9-.5*r);
  let color=input.color*(hemi+direct)*(1.-.37*m)+spec+input.color*input.material.z*(.20+.85*view.power);
  return vec4f(display(color),1.);
}
