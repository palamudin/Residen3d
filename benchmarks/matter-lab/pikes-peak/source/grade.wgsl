
fn neutralSdr(linear:vec3f)->vec3f {
  let rgb=max(vec3f(0.),linear);
  let l=dot(rgb,vec3f(.2126,.7152,.0722));
  let level=select(l,1.-.4*exp(-(l-.6)/.4),l>.6);
  let c=rgb*(level/max(.00000001,l));
  let peak=max(c.r,max(c.g,c.b));
  // Ease chroma into the display gamut before a channel reaches
  // full scale. This preserves panel highlights on saturated paint.
  let range=max(.00001,1.-level);
  let saturation=(peak-level)/range;
  let shoulder=.74+.26*(1.-exp(-max(0.,saturation-.74)/.26));
  let weight=select(1.,shoulder/max(.00001,saturation),saturation>.74);
  let gamut=clamp(vec3f(level)+(c-level)*weight,vec3f(0.),vec3f(1.));
  return select(1.055*pow(gamut,vec3f(1./2.4))-.055,12.92*gamut,gamut<=vec3f(.0031308));
}
