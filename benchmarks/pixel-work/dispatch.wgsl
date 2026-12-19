// One same-frame guide for every two pixels. The adapter provides a
// full-screen vertex, pixelView(), sampleSurface(), sampleSky() and
// tracePixel(). Scene inputs use group 0, bindings 0 to 8.
struct PixelView {
  size:vec2u,
  rayWidth:f32, // metres per pixel at unit distance
  inspect:bool
}
struct SurfaceSample {
  rgb:vec3f, // display RGB in [0,1]
  id:u32,    // 0 means sky, 1..255 identify materials
  depth:f32  // linear ray distance, ignored on a miss
}
@group(0) @binding(9) var guides:texture_2d<u32>;
struct Pending {
  count:atomic<u32>,
  slots:array<u32>
}
@group(0) @binding(10) var<storage,read_write> pending:Pending;
@group(0) @binding(11) var<storage,read_write> blocks:atomic<u32>;
@group(0) @binding(12) var<storage,read_write> results:array<u32>;
// Read the two completed buffers through ordinary storage bindings in
// subsequent dispatches. The first word of ready is the queue length.
@group(0) @binding(13) var<storage,read> pixels:array<u32>;
@group(0) @binding(14) var<storage,read> ready:array<u32>;

const backgroundPixel=1u;
const smoothPixel=2u;
const primaryPixel=3u;
fn packed(rgb:vec3f,tag:u32)->u32{
  return pack4x8unorm(vec4f(rgb,0.))|(tag<<24u);
}
fn guideAt(p:vec2u)->vec2u{
  return textureLoad(guides,vec2u(p.x>>1u,p.y),0).xy;
}
fn oddPixel(xy:vec2u)->vec2u{
  return vec2u(xy.x*2u+1u-(xy.y&1u),xy.y);
}

@fragment fn guideSamples(@builtin(position) pos:vec4f)->@location(0) vec2u{
  let p=vec2u(pos.xy);
  let centerPixel=vec2u(p.x*2u+(p.y&1u),p.y);
  if centerPixel.x>=pixelView().size.x {return vec2u(0);}
  let s=sampleSurface(vec2f(centerPixel)+.5);
  return vec2u(packed(s.rgb,s.id),bitcast<u32>(s.depth));
}

// Return packed display colour and a decision tag. No off-screen fetches.
// A common material is necessary but insufficient at folds and in shadows.
fn classify(p:vec2u,view:PixelView)->u32{
  let restart=primaryPixel<<24u;
  if any(p==vec2u(0)) || any(p+1u>=view.size) {return restart;}
  let a=guideAt(p-vec2u(1,0));
  let b=guideAt(p+vec2u(1,0));
  let c=guideAt(p-vec2u(0,1));
  let d=guideAt(p+vec2u(0,1));
  let id=a.x>>24u;
  if any((vec3u(b.x,c.x,d.x)>>vec3u(24))!=vec3u(id)) {return restart;}
  if id==0u {
    // Expand the silhouette guard into the next ring before accepting
    // sky. Re-evaluate stars, atmosphere and sun on this pixel's own ray.
    if any(p<vec2u(2)) || any(p+2u>=view.size) {return restart;}
    let e=guideAt(p-vec2u(1,2)).x|guideAt(p+vec2u(1,2)).x;
    let f=guideAt(p+vec2u(2,0)-vec2u(0,1)).x|guideAt(p+vec2u(0,1)-vec2u(2,0)).x;
    if ((e|f)>>24u)!=0u {return restart;}
    return packed(sampleSky(vec2f(p)+.5),backgroundPixel);
  }
  let z=bitcast<vec4f>(vec4u(a.y,b.y,c.y,d.y));
  let lo=min(min(z.x,z.y),min(z.z,z.w));
  let hi=max(max(z.x,z.y),max(z.z,z.w));
  if lo<=0. || hi-lo>32.*lo*view.rayWidth {return restart;}
  let ca=unpack4x8unorm(a.x).rgb;
  let cb=unpack4x8unorm(b.x).rgb;
  let cc=unpack4x8unorm(c.x).rgb;
  let cd=unpack4x8unorm(d.x).rgb;
  let diff=max(max(ca,cb),max(cc,cd))-min(min(ca,cb),min(cc,cd));
  if any(diff>vec3f(20.01/255.)) {return restart;}
  return packed((ca+cb+cc+cd)*.25,smoothPixel);
}

// Compact within each 8×8 block. One invocation reserves a contiguous
// span globally and raises the indirect dispatch count to cover its end.
// All lanes, including padding at the edges, reach both barriers.
var<workgroup> jobCount:atomic<u32>;
var<workgroup> firstJob:u32;
@compute @workgroup_size(8,8) fn classifyPixels(@builtin(global_invocation_id) gid:vec3u,
  @builtin(local_invocation_index) tid:u32){
  let dims=textureDimensions(guides);
  let p=oddPixel(gid.xy);
  let view=pixelView();
  let index=gid.y*dims.x+gid.x;
  var deferred=false;
  var offset=0u;
  if all(gid.xy<dims) && p.x<view.size.x {
    let value=classify(p,view);
    if (value>>24u)==primaryPixel {
      deferred=true;
      offset=atomicAdd(&jobCount,1u);
    }else{results[index]=value;}
  }
  workgroupBarrier();
  if tid==0u {
    let n=atomicLoad(&jobCount);
    if n>0u {
      firstJob=atomicAdd(&pending.count,n);
      atomicMax(&blocks,(firstJob+n+127u)/128u);
    }
  }
  workgroupBarrier();
  if deferred {pending.slots[firstJob+offset]=index;}
}

@compute @workgroup_size(128) fn tracePrimary(@builtin(global_invocation_id) gid:vec3u){
  if gid.x>=ready[0] {return;}
  let index=ready[1u+gid.x];
  let stride=(pixelView().size.x+1u)/2u;
  let p=oddPixel(vec2u(index%stride,index/stride));
  results[index]=packed(tracePixel(vec2f(p)+.5),primaryPixel);
}

@fragment fn presentPixels(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let p=vec2u(pos.xy);
  var colour=guideAt(p).x&0xffffffu;
  if ((p.x+p.y)&1u)!=0u {
    colour=pixels[p.y*textureDimensions(guides).x+(p.x>>1u)];
  }
  if pixelView().inspect {
    let palette=array<vec3f,4>(vec3f(.065,.10,.15),vec3f(.25,.48,.91),
      vec3f(.16,.84,.67),vec3f(.98,.25,.31));
    return vec4f(palette[colour>>24u],1.);
  }
  return vec4f(unpack4x8unorm(colour).rgb,1.);
}
