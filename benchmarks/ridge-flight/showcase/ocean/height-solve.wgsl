// The original fragment path and the per-pixel path use the same five
// damped iterations. Only the fetch layout for waveElevation differs.
fn heightSolve(eye:vec3f,ray:vec3f,flat:f32)->f32{
  var t=flat;
  for(var k=0;k<5;k++){
    let p=eye+ray*t;
    let ht=waveElevation(p.xz,max(t,0.));
    t=mix(t,(ht-eye.y)/min(-.00015,ray.y),.7);
  }
  return t;
}
