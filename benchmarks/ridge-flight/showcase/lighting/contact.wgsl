// Reconstruct nearby occluders from engine depth in world metres.
// Only missing short-range ambient visibility is estimated here. Sky and
// direct sun remain separate and rays never leave this visible depth buffer.
struct ContactFrame { clip:mat4x4f, rays:mat4x4f, eye:vec3f, time:f32, size:vec2f, exposure:f32, focal:f32 }
@group(0) @binding(0) var<uniform> f:ContactFrame;
@group(0) @binding(1) var geometry:texture_depth_multisampled_2d;
@group(0) @binding(2) var visibility:texture_storage_2d<rgba16float,write>;
fn nearest(q:vec2i)->f32 {
  var h=1.;
  let c=clamp(q,vec2i(0),vec2i(textureDimensions(geometry))-1);
  for(var i=0;i<4;i++){h=min(h,textureLoad(geometry,c,i));}
  return h;
}
fn point(q:vec2i,z:f32)->vec3f {
  let uv=(vec2f(q)+.5)/f.size;
  let a=f.rays*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),z,1.);
  return a.xyz/a.w;
}
@compute @workgroup_size(8,8)
fn contact(@builtin(global_invocation_id) i:vec3u) {
  let dims=textureDimensions(visibility);
  if any(i.xy>=dims){return;}
  let q=vec2i(i.xy)*2+1;
  let z=nearest(q);
  let p=point(q,z);
  let range=length(p);
  let logD=log2(1.+min(36000.,range));
  let radius=2.1;
  let px=min(28.,.5*f.focal*f.size.y*radius/max(.05,range));
  if z>=1.||px<2.3||range>165.||range<.08 {
    textureStore(visibility,vec2i(i.xy),vec4f(1.,logD,0.,1.));return;
  }
  let u=vec2i(1,0);let v=vec2i(0,1);
  let x=point(q+u,nearest(q+u))-p;
  let y=point(q+v,nearest(q+v))-p;
  let X=p-point(q-u,nearest(q-u));
  let Y=p-point(q-v,nearest(q-v));
  let dx=select(X,x,dot(x,x)<dot(X,X));let dy=select(Y,y,dot(y,y)<dot(Y,Y));
  let raw=cross(dx,dy);
  if dot(raw,raw)<1.e-16 {
    textureStore(visibility,vec2i(i.xy),vec4f(1.,logD,0.,1.));return;
  }
  let n=normalize(raw)*select(-1.,1.,dot(raw,p)<0.);
  let facing=clamp(dot(n,-p)/range,0.,1.);
  let bias=.038+.061*(1.-facing);
  let vectors=array<vec2f,8>(vec2f(1.,0.),vec2f(.707,.707),vec2f(0.,1.),vec2f(-.707,.707),
    vec2f(-1.,0.),vec2f(-.707,-.707),vec2f(0.,-1.),vec2f(.707,-.707));
  var sum=0.;
  for(var a=0u;a<8u;a++){
    var horizon=0.;
    for(var b=1u;b<=3u;b++){
      let k=q+vec2i(round(vectors[a]*(1.5+px*f32(b)/3.)));
      if all(k>=vec2i(0))&&all(k<vec2i(f.size)){
        let hit=textureLoad(geometry,k,0);
        if hit<1. {
          let d=point(k,hit)-p;let span=length(d);
          if span>.045&&span<radius {
            let h=max(0.,(dot(n,d)-bias)/span)*(1.-smoothstep(.24,radius,span));
            horizon=max(horizon,h);
          }
        }
      }
    }
    sum+=horizon;
  }
  let confidence=smoothstep(.16,.55,facing)*(1.-smoothstep(75.,165.,range));
  textureStore(visibility,vec2i(i.xy),vec4f(clamp(1.-sum*.153*confidence,.58,1.),logD,0.,1.));
}
