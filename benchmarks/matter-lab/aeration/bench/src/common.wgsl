struct Params {
  frame: vec4f, // width px, height px, simulation time seconds, dt
  eye: vec4f, // focus xyz, horizontal view span
  right: vec4f, // camera right xyz, light azimuth rad
  up: vec4f, // up xyz, quality 0/1/2
  view: vec4f, // from focus towards camera xyz, exposure linear
  medium: vec4f, // aeration, wetness, turbulence, film survival (all 0..1)
  brush: vec4f, // world x, z, radius, signed strength (+1 inject/-1 burst/0 off)
  sim: vec4u, // count, seed, preset, tick
  style: vec4f, // mode 0 lit 1 film 2 gas 3 density, surface cell scale, iridescence 0..1, unused
}
@group(0) @binding(0) var<uniform> u:Params;
fn project(p:vec3f)->vec2f{
 let v=p-u.eye.xyz;
 return u.frame.xy*0.5+vec2f(dot(v,u.right.xyz),-dot(v,u.up.xyz))*u.frame.x/u.eye.w;
}
fn unproject(px:vec2f)->vec3f{
 let t=(px-u.frame.xy*0.5)*(u.eye.w/u.frame.x);
 return u.eye.xyz+t.x*u.right.xyz-t.y*u.up.xyz;
}
fn keyLight()->vec3f{
 return vec3f(cos(u.right.w)*0.8,0.6,sin(u.right.w)*0.8);
}
