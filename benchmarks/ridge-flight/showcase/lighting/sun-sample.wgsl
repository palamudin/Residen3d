// One sunlight occlusion signal per receiver. Geometry maps replace the
// coarse terrain-horizon answer where available, rather than multiplying it.
@group(0) @binding(12) var hardSunMap:texture_depth_2d_array;
@group(0) @binding(13) var hardSunCompare:sampler_comparison;
struct SunDepth { near:mat4x4f, far:mat4x4f, origin:vec4f, scale:vec4f }
@group(0) @binding(14) var<uniform> hardSun:SunDepth;
fn sunBand(p:vec3f,n:vec3f,i:i32)->vec2f {
  var g=hardSun.near;
  if i==1i {g=hardSun.far;}
  let size=select(hardSun.scale.x,hardSun.scale.y,i==1i);
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let slant=1.-clamp(dot(n,sun),0.,1.);
  let metre=select(.042,.49,i==1i);
  let q=g*vec4f(p+n*metre*(.55+.75*slant),1.);
  let margin=max(abs(q.x),abs(q.y));
  if margin>=.994||q.z<.01||q.z>.99 {return vec2f(1.,0.);}
  let uv=q.xy*vec2f(.5,-.5)+.5;
  let depth=q.z-(.018+metre*(.13+.23*slant))/size;
  var open=0.;
  // Symmetric, fixed texel kernel: no temporal dither in shadows.
  for(var y=-1i;y<=1i;y++){
    for(var x=-1i;x<=1i;x++){
      let offset=vec2f(f32(x),f32(y))*hardSun.scale.z;
      open+=textureSampleCompareLevel(hardSunMap,hardSunCompare,uv+offset,i,depth);
    }
  }
  return vec2f(open/9.,1.-smoothstep(.80,.992,margin));
}
fn sampledSun(p:vec3f,n:vec3f,terrainHorizon:f32)->f32 {
  if hardSun.origin.w<.5 {return terrainHorizon;}
  let a=sunBand(p,n,0);
  if a.y>.999 {return a.x;}
  let b=sunBand(p,n,1);
  return mix(mix(terrainHorizon,b.x,b.y),a.x,a.y);
}
