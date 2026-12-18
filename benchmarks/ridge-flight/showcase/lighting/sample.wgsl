// Scene-linear irradiance is injected exactly once. The terrain-space page
// stores genuine donor transfer and measured approximate sky/sun visibility.
@group(0) @binding(5) var<uniform> irradianceRegion:vec4f;
@group(0) @binding(6) var worldIrradianceMap:texture_2d_array<f32>;
struct SceneLighting { bounce:vec3f, sky:f32, direct:f32 }
fn worldLight(p:vec3f)->SceneLighting {
  let span=irradianceRegion.z;
  if span<=0. { return SceneLighting(vec3f(0.),1.,1.); }
  let uv=(p.xz-irradianceRegion.xy)/span;
  if any(uv<vec2f(0.))||any(uv>vec2f(1.)){return SceneLighting(vec3f(0.),1.,1.);}
  let margin=vec2f(.5/f32(textureDimensions(worldIrradianceMap).x));
  let q=clamp(uv,margin,1.-margin);
  let indirect=textureSampleLevel(worldIrradianceMap,linearRepeat,q,0,0.);
  let horizons=textureSampleLevel(worldIrradianceMap,linearRepeat,q,1,0.);
  let byEdge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))*span;
  let open=smoothstep(0.,irradianceRegion.w,byEdge);
  let lift=max(0.,p.y-horizons.y);
  let local=open*(1.-smoothstep(4.,35.,lift));
  return SceneLighting(indirect.rgb*local,mix(1.,indirect.a,local),mix(1.,horizons.x,local));
}
