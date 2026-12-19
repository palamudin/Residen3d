// The contact stage already uploads this 160-byte camera block.
struct Frame {
  clip:mat4x4f, rays:mat4x4f, eye:vec3f, seconds:f32,
  size:vec2f, exposure:f32, focal:f32
}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var depth:texture_depth_multisampled_2d;
@group(0) @binding(2) var distanceMap:texture_storage_2d<rgba8unorm,write>;

// Two dispatches share the packed cells and maximum. Readers use ordinary
// storage loads so a screen of rays never contends on one atomic address.
@group(0) @binding(3) var<storage,read_write> waveMax:atomic<u32>;
@group(0) @binding(4) var<storage,read> peak:f32;
@group(0) @binding(5) var<storage,read_write> corners:array<vec4f>;
@group(0) @binding(6) var<storage,read> cells:array<vec4f>;
@group(0) @binding(7) var<storage,read> fftSurface:array<vec4f>;
var<workgroup> localPeak:atomic<u32>;

// The first three 256² planes carry the wave heights in .x. Copy each
// periodic bilinear footprint once. Wrap X and Y within their own cascade.
@compute @workgroup_size(64) fn packWaves(@builtin(global_invocation_id) id:vec3u,
  @builtin(local_invocation_index) tid:u32,@builtin(num_workgroups) groups:vec3u){
  var m=0.;
  for(var i=id.x;i<3u*65536u;i+=groups.x*64u){
    let a=fftSurface[i].x;
    let row=i&0xffffff00u;
    let below=((i+256u)&0xff00u)|(i&0xffff0000u);
    let x=i&255u;
    let right=(i+1u)&255u;
    corners[i]=vec4f(a,fftSurface[row|right].x,fftSurface[below|x].x,fftSurface[below|right].x);
    m=max(m,abs(a));
  }
  // Nonnegative finite f32 values have the same unsigned bit ordering.
  atomicMax(&localPeak,bitcast<u32>(m));
  workgroupBarrier();
  if tid==0u {atomicMax(&waveMax,atomicLoad(&localPeak));}
}

fn interpolateHeight(p:vec2f,offset:u32)->f32{
  let ij=vec2u(vec2i(floor(p)))&vec2u(255);
  let cell=cells[offset+ij.y*256u+ij.x];
  let f=fract(p);
  return mix(mix(cell.x,cell.y,f.x),mix(cell.z,cell.w,f.x),f.y);
}
fn waveElevation(p:vec2f,distance:f32)->f32{
  return interpolateHeight(p*256./4.6,0u)+interpolateHeight(p*256./37.,65536u)+
         interpolateHeight(p*256./293.,131072u);
}

@compute @workgroup_size(8,8) fn classifySea(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=vec2u(frame.size)){return;}
  let p=vec2i(id.xy);
  let uv=(vec2f(id.xy)+.5)/frame.size;
  let clipXY=uv*vec2f(2.,-2.)+vec2f(-1.,1.);
  let H=frame.rays*vec4f(clipXY,.5,1.);
  let ray=normalize(H.xyz/H.w);
  let flat=select(1e8,-frame.eye.y/min(-.000001,ray.y),ray.y<0.);
  var t=flat;
  if ray.y<0. && flat<33000. {
    // Each of the three bilinear heights is bounded by peak. Each solver
    // step is a convex mix with a negative denominator. Therefore t cannot
    // fall below closest. Bias both tests toward running the full solver.
    let highest=3.001*peak+.01;
    let closest=min(flat,(highest-frame.eye.y)/min(-.00015,ray.y));
    // Conventional depth, increasing with travel. The farthest of all
    // four samples keeps mixed shorelines on the exact per-sample path.
    let far=max(max(textureLoad(depth,p,0),textureLoad(depth,p,1)),
                max(textureLoad(depth,p,2),textureLoad(depth,p,3)));
    let B=frame.rays*vec4f(clipXY,far,1.);
    let travel=length(B.xyz/B.w);
    if closest<=min(travel,32000.)+1. {t=heightSolve(frame.eye,ray,flat);}
  }
  // Preserve all four bytes of the float in a regular texture binding.
  // No float32 filtering feature, sampling or interpolation is required.
  textureStore(distanceMap,p,unpack4x8unorm(bitcast<u32>(t)));
}
