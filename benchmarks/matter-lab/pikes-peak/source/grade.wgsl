
const REC709=vec3f(.2126,.7152,.0722);
fn displayColour(rgb:vec3f,l:f32,level:f32)->vec3f {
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
fn neutralSdr(linear:vec3f)->vec3f {
  let rgb=max(vec3f(0.),linear);
  let l=dot(rgb,REC709);
  let level=select(l,1.-.4*exp(-(l-.6)/.4),l>.6);
  return displayColour(rgb,l,level);
}
// Alpine daylight print. Apply one scene-referred balance after compositing
// reflections and dust. Both grades share the gamut shoulder and sRGB OETF.
fn alpineSdr(linear:vec3f,uv:vec2f)->vec3f{
  let warm=1.-smoothstep(.23,.51,C.sun.y);
  let high=smoothstep(.55,.85,C.sun.y);
  let iris=1.-.28*dot(uv-.5,uv-.5);
  let balance=mix(vec3f(1.006,1.,.996),vec3f(.989,1.016,.955),warm);
  let rgb=max(vec3f(0.),linear)*balance*iris*C.info.y*(1.246-.111*high);
  let l=dot(rgb,REC709);
  // Lift reflected light under the canopy, retaining a dark tyre contact.
  // A long shoulder holds texture in sunlit paint and dense white clouds.
  let toe=l*(1.055-.15*exp(-l*31.));
  let x=max(0.,toe-.385);
  let level=min(toe,.385)+x*inverseSqrt(1.+x*(1.14+2.644*x));
  let satGain=.941+.061*smoothstep(.04,.32,l)-.102*smoothstep(.55,1.66,l);
  let lifted=vec3f(.0012,.00158,.00205)*(1.-smoothstep(.02,.21,l));
  let c=mix(vec3f(l),rgb,satGain)+lifted;
  return displayColour(c,dot(c,REC709),min(1.,level+dot(lifted,REC709)));
}
