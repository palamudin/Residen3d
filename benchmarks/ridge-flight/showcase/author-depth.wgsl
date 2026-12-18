// ProcThreeTree's default upper-hemisphere depth impostor reconstruction,
// ported from the author's view shader. Authored triangle blending,
// parallax sample, premultiplied attributes, silhouette and surface depth.
// Uses the showcase's live direct sunlight instead of a baked lighting tint.
@group(1) @binding(0) var pigment:texture_2d<f32>;
@group(1) @binding(1) var details:texture_2d<f32>;
@group(1) @binding(2) var directCloud:texture_2d<f32>;
@group(1) @binding(3) var intrinsic:texture_2d<f32>;
@group(1) @binding(4) var densityMap:texture_3d<f32>;
const grid=5.;
const tile=192.;

struct Quad {
  @builtin(position) clip:vec4f,
  @location(0) p:vec3f,
  @location(1) @interpolate(flat) center:vec3f,
  @location(2) @interpolate(flat) eye:vec3f,
  @location(3) @interpolate(flat) turn:vec2f,
  @location(4) @interpolate(flat) scale:vec3f,
  @location(5) @interpolate(flat) radius:f32,
  @location(6) @interpolate(flat) shade:f32,
  @location(7) @interpolate(flat) root:vec4f,
  @location(8) @interpolate(flat) pivot:vec3f,
  @location(9) @interpolate(flat) lean:vec3f,
}
fn orientation(r:vec2f)->mat3x3f {
  return mat3x3f(vec3f(r.x,0.,r.y),vec3f(0.,1.,0.),vec3f(-r.y,0.,r.x));
}
fn basis(d:vec3f)->mat3x3f {
  var right=vec3f(1.,0.,0.);
  if abs(d.y)<.99999 { right=normalize(cross(vec3f(0.,1.,0.),d)); }
  return mat3x3f(right,cross(d,right),d);
}
@vertex fn vertex(@builtin(vertex_index) i:u32,@location(0) root:vec4f,@location(1) turn:vec4f,
  @location(2) shape:vec4f,@location(3) atlas:vec4f)->Quad {
  let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),
    vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.));
  let scale=root.w*vec3f(turn.z,1.,turn.z*shape.y);
  let rot=orientation(turn.xy);
  let lean=root.w*vec3f(shape.x,0.,shape.w*.24);
  let center=root.xyz+rot*(atlas.xyz*scale)+lean*atlas.y;
  let eye=transpose(rot)*(frame.eye-center)/scale;
  let toward=normalize(eye);
  let extent=atlas.w*scale.x;
  let delta=frame.eye-center;
  let zoom=inverseSqrt(max(.5,1.-extent*extent/max(.0001,dot(delta,delta))));
  let p=basis(toward)*vec3f(corners[i]*zoom,0.);
  let world=center+rot*(p*atlas.w*scale);
  return Quad(frame.clip*vec4f(world,1.),p,center,eye,turn.xy,scale,atlas.w,turn.w,root,atlas.xyz,lean);
}
fn unfold(o:vec2f)->vec3f {
  let p=o*2.-1.;
  var n=vec3f(p,1.-abs(p.x)-abs(p.y));
  let xy=n.xy-sign(n.xy)*max(0.,-n.z);
  n=vec3f(xy,n.z);
  return normalize(n);
}
fn coord(id:vec2f,v:vec2f,lod:f32)->vec2f {
  let inset=.5*exp2(ceil(lod))/tile;
  return (id+clamp(v*.5+.5,vec2f(inset),vec2f(1.-inset)))/grid;
}
struct Tap { normal:vec3f, color:vec3f, depth:f32, rough:f32, coverage:f32, uv:vec2f }
fn tap(id:vec2f,weight:f32,point:vec3f,ray:vec3f,lod:f32)->Tap {
  if weight<.001 { return Tap(vec3f(0.),vec3f(0.),0.,0.,0.,vec2f(0.)); }
  let k=id/(grid-1.);
  let h=vec2f(k.x+k.y-1.,k.x-k.y);
  let d=normalize(vec3f(h.x,max(0.,1.-abs(h.x)-abs(h.y)),h.y));
  let capture=transpose(basis(d));
  let q=capture*point;
  let v=capture*ray;
  var uv=coord(id,q.xy,lod);
  var c=textureSampleLevel(pigment,linearRepeat,uv,lod);
  var s=textureSampleLevel(details,linearRepeat,uv,lod);
  let denom=max(.35,v.z);
  var w=weight;
  let z=select(0.,1.-2.*s.b/max(.0001,c.a),c.a>.06);
  let probe=coord(id,q.xy+v.xy*((z-q.z)/denom),lod);
  let correctedC=textureSampleLevel(pigment,linearRepeat,probe,lod);
  let correctedS=textureSampleLevel(details,linearRepeat,probe,lod);
  if correctedC.a>.05 { c=correctedC; s=correctedS; uv=probe; } else { w*=.72; }
  if c.a<.004 { return Tap(vec3f(0.),vec3f(0.),0.,0.,0.,vec2f(0.)); }
  s/=c.a;
  w*=c.a;
  let col=c.rgb/c.a;
  return Tap(unfold(s.rg)*w,col*col*w,clamp((1.-2.*s.b-q.z)/denom,-1.,1.)*w,s.a*w,w,uv);
}
struct CrownSample { @location(0) color:vec4f, @location(1) share:vec4f, @builtin(frag_depth) depth:f32, @builtin(sample_mask) sampleMask:u32 }
struct CrownHit {
  normal:vec3f, world:vec3f, rough:f32, albedo:vec3f, coverage:f32, local:vec3f,
  a:vec2f, b:vec2f, c:vec2f, weights:vec3f
}
fn crownHit(s:Quad,lod:f32,threshold:f32)->CrownHit {
  let toward=normalize(s.eye);
  var oct=normalize(vec3f(toward.x,max(0.,toward.y),toward.z)+vec3f(0.,.00001,0.));
  oct/=dot(abs(oct),vec3f(1.));
  let d=(.5+.5*vec2f(oct.x+oct.z,oct.x-oct.z))*(grid-1.);
  let a=min(floor(d),vec2f(grid-2.));
  let f=clamp(d-a,vec2f(0.),vec2f(1.));
  let ray=normalize(s.eye-s.p*s.radius);
  let L=tap(a,1.-max(f.x,f.y),s.p,ray,lod);
  let M=tap(a+select(vec2f(0.,1.),vec2f(1.,0.),f.x>f.y),abs(f.x-f.y),s.p,ray,lod);
  let H=tap(a+1.,min(f.x,f.y),s.p,ray,lod);
  let coverage=L.coverage+M.coverage+H.coverage;
  if coverage<threshold { discard; }
  let rot=orientation(s.turn);
  let rotationN=rot*((L.normal+M.normal+H.normal)/s.scale);
  let n=normalize(vec3f(rotationN.x,rotationN.y-dot(rotationN.xz,s.lean.xz/s.scale.y),rotationN.z));
  let offset=(s.p+ray*((L.depth+M.depth+H.depth)/coverage))*s.radius;
  let world=s.center+rot*(offset*s.scale)+s.lean*offset.y;
  let base=(L.color+M.color+H.color)/coverage;
  let rough=clamp((L.rough+M.rough+H.rough)/coverage,.12,1.);
  return CrownHit(n,world,rough,base,coverage,s.pivot+offset,L.uv,M.uv,H.uv,vec3f(L.coverage,M.coverage,H.coverage)/coverage);
}
@fragment fn shadowPixel(s:Quad)->@builtin(frag_depth) f32{
  let h=crownHit(s,0.,.39);
  let clip=frame.clip*vec4f(h.world,1.);
  return clamp(clip.z/clip.w,0.,1.);
}
@fragment fn pixel(s:Quad)->CrownSample{
  // Footprint on the actual billboard plane, independent of camera
  // distance unit and atlas view. Original near/depth casters are unchanged.
  let footprint=max(length(dpdx(s.p)),length(dpdy(s.p)))*tile*.5;
  let lod=clamp(log2(max(1.,footprint))-.4,0.,6.);
  let far=smoothstep(.75,2.5,lod);
  let h=crownHit(s,lod,mix(.39,.11,far));
  let clip=frame.clip*vec4f(h.world,1.);
  let ma=textureSampleLevel(intrinsic,linearRepeat,h.a,lod);
  let mb=textureSampleLevel(intrinsic,linearRepeat,h.b,lod);
  let mc=textureSampleLevel(intrinsic,linearRepeat,h.c,lod);
  let pbr=mat3x2f(ma.rg/max(.0001,ma.a),mb.rg/max(.0001,mb.a),mc.rg/max(.0001,mc.a))*h.weights;
  let value=crownLighting(s.root,s.turn,h.local,h.world,h.normal,h.albedo,h.rough,pbr.y,pbr.x,crownTint(s.shade));
  let masks=array<u32,5>(0u,1u,9u,13u,15u);
  let screenCoverage=mix(1.,min(1.,h.coverage*1.65),far);
  return CrownSample(value.color,value.ambientShare,clamp(clip.z/clip.w,0.,1.),masks[u32(round(screenCoverage*4.))]&crownLodMask(s.shade,s.clip.xy,false));
}
