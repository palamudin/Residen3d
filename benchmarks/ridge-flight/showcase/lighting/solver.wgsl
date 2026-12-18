struct Patch {
  ground:vec4f,
  normal:vec4f,
  reflectance:vec4f,
}
struct Task {
  size:vec4u,
  sun:vec4f,
  direct:vec4f,
  sky:vec4f,
}
struct Link { id:u32, factor:f32 }
@group(0) @binding(0) var<uniform> cfg:Task;
@group(0) @binding(1) var<storage,read> sites:array<Patch>;
@group(0) @binding(2) var<storage,read> links:array<Link>;
@group(0) @binding(3) var cloud: texture_2d<f32>;
@group(0) @binding(4) var cloudSample:sampler;
@group(0) @binding(5) var<storage,read_write> outgoing:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> once:array<vec4f>;
@group(0) @binding(7) var lighting:texture_storage_2d_array<rgba16float,write>;

@compute @workgroup_size(64)
fn illuminate(@builtin(global_invocation_id) q:vec3u){
  if q.x>=cfg.size.x {return;}
  let p=sites[q.x];
  let uv=clamp((p.ground.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
  let visibility=textureSampleLevel(cloud,cloudSample,uv,0.).r*p.normal.w;
  let cosine=max(0.,dot(p.normal.xyz,cfg.sun.xyz));
  outgoing[q.x]=vec4f(p.reflectance.rgb*(cfg.sky.rgb*p.ground.w+cfg.direct.rgb*visibility*cosine),0.);
}
@compute @workgroup_size(64)
fn gatherOnce(@builtin(global_invocation_id) q:vec3u){
  if q.x>=cfg.size.x {return;}
  var c=vec3f(0.);
  for(var j=0u;j<cfg.size.z;j++){
    let link=links[q.x*cfg.size.z+j];
    c+=outgoing[link.id].rgb*link.factor;
  }
  once[q.x]=vec4f(c,0.);
}
@compute @workgroup_size(64)
fn gatherTwice(@builtin(global_invocation_id) q:vec3u){
  if q.x>=cfg.size.y*cfg.size.y {return;}
  var c=vec3f(0.);
  for(var j=0u;j<cfg.size.z;j++){
    let link=links[q.x*cfg.size.z+j];
    c+=sites[link.id].reflectance.rgb*once[link.id].rgb*link.factor;
  }
  let p=sites[q.x];
  let xy=vec2i(i32(q.x%cfg.size.y),i32(q.x/cfg.size.y));
  textureStore(lighting,xy,0,vec4f(once[q.x].rgb+c,p.ground.w));
  textureStore(lighting,xy,1,vec4f(p.normal.w,p.ground.y,0.,1.));
}
