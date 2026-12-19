// Use the same field, sky, footprint, lighting and view transform as
// the full-rate path. Pixel centers are always in full-resolution units.
fn pixelView()->PixelView{
  return PixelView(vec2u(cam.view.xy),2.*cam.look.w/cam.view.y,cam.view.z==5.);
}
fn sampleSurface(pos:vec2f)->SurfaceSample{
  let rd=ray(pos);
  let hit=trace(rd);
  return SurfaceSample(resolveHit(pos,rd,hit).rgb,u32(hit.kind+1.),hit.t);
}
fn sampleSky(pos:vec2f)->vec3f{
  return display(pos,sky(cam.eye.xyz-center,ray(pos)));
}
fn tracePixel(pos:vec2f)->vec3f{
  let rd=ray(pos);
  return resolveHit(pos,rd,trace(rd)).rgb;
}
