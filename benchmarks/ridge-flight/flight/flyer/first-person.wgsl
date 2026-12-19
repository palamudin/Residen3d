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
  @location(4) textile:vec4f,
}
struct Lit {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) normal:vec3f,
  @location(2) color:vec3f,
  @location(3) material:vec3f,
  @location(4) textile:vec4f,
  @location(5) restNormal:vec3f,
}
@vertex fn vertex(input:Input)->Lit {
  let model=view.body*parts[u32(input.material.w)];
  let p=model*vec4f(input.p,1.);
  let clip=view.clip*p;
  // World geometry starts at 80 cm. Use a near plane for the pilot
  // without changing screen XY or the shared world projection.
  let nearClip=vec4f(clip.xy,clip.w-.025,clip.w);
  return Lit(nearClip,p.xyz,(model*vec4f(input.n,0.)).xyz,input.color,input.material.xyz,input.textile,input.n);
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
// The weave is tied to the undeformed suit, so it does not slide when
// the wings ripple. Fade unresolved thread and reinforcement frequencies
// by their pixel footprint instead of making them alias as the head turns.
fn clothLayer(uv:vec2f,foot:vec2f,count:vec2f,kind:f32)->f32 {
  let detailWeight=1.-smoothstep(.19,.52,max(foot.x*count.x,foot.y*count.y));
  let p=uv*count*6.2831853;
  let thread=.64*sin(p.x)*cos(p.y)+.36*cos(p.x+p.y);
  let cage=uv*213.*6.2831853;
  let ripstop=.25*(1.-smoothstep(.18,.48,max(foot.x,foot.y)*213.))*
    (pow(.5+.5*cos(cage.x),8.)+pow(.5+.5*cos(cage.y),8.)-.50);
  return thread*detailWeight+select(0.,ripstop,kind<1.5);
}
fn fabric(rest:vec3f,normal:vec3f,kind:f32)->f32 {
  let fp=fwidth(rest);
  let count=select(vec2f(1280.,1460.),vec2f(920.,680.),kind>2.5);
  let w=pow(abs(normalize(normal)),vec3f(6.));
  let f=vec3f(clothLayer(rest.yz,fp.yz,count,kind),
    clothLayer(rest.xz,fp.xz,count,kind),clothLayer(rest.xy,fp.xy,count,kind));
  return dot(f,w)/max(.001,w.x+w.y+w.z)*step(.5,kind);
}
@fragment fn pixel(input:Lit,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let grain=fabric(input.textile.xyz,input.restNormal,input.textile.w);
  let surface=normalize(input.normal)*select(-1.,1.,front);
  let tx=dpdx(input.world);
  let ty=dpdy(input.world);
  let sx=cross(ty,surface);
  let sy=cross(surface,tx);
  let jac=dot(tx,sx);
  let grad=(sx*dpdx(grain)+sy*dpdy(grain))*(.000026*sign(jac)/max(1e-10,abs(jac)));
  let n=normalize(surface-grad);
  let pixel=vec2i(input.clip.xy);
  var depth=0.;
  for(var i=0;i<4;i++){depth=max(depth,textureLoad(sceneDepth,pixel,i));}
  let worldClip=view.clip*vec4f(input.world,1.);
  if worldClip.z/worldClip.w>depth+.0004 { discard; }
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let v=normalize(view.eye-input.world);
  let h=normalize(v+sun);
  let hemi=mix(vec3f(.24,.22,.20),vec3f(.48,.56,.65),n.y*.5+.5);
  let direct=vec3f(.73,.67,.59)*max(0.,dot(n,sun));
  let r=clamp(input.material.x,.14,1.);
  let m=input.material.y;
  let f0=mix(vec3f(.031),input.color,m);
  let nv=max(.035,dot(n,v));let nl=max(0.,dot(n,sun));let nh=max(0.,dot(n,h));
  let alpha=r*r;let a2=alpha*alpha;
  let denom=1.+(a2-1.)*nh*nh;
  let d=a2/(3.141593*denom*denom);
  let visibility=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  let f=f0+(1.-f0)*pow(1.-max(0.,dot(h,v)),5.);
  let spec=min(vec3f(1.8),f*d*visibility*nl*.68)+f*(.035+.09*(1.-r));
  let grazing=pow(1.-nv,4.)*step(.5,input.textile.w);
  let textile=(1.+.075*grain)*input.color+grazing*vec3f(.018,.015,.014);
  let color=textile*(hemi+direct)*(1.-.43*m)+spec+input.color*input.material.z*(.20+.85*view.power);
  return vec4f(display(color),1.);
}
