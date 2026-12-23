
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
  // Lens falloff follows the cone angle. A long drone lens does
  // not lose the same amount of light at the corners as a wide bumper.
  let cone=(uv*2.-1.)*vec2f(C.right.w,1.)*C.aim.w;
  let fall=dot(cone,cone);
  let iris=1.-.235*fall/(1.+.55*fall);
  let balance=mix(vec3f(1.006,1.,.996),vec3f(.989,1.016,.955),warm);
  let sensor=max(vec3f(0.),linear)*balance*iris*C.info.y*(1.162-.139*high);
  let luminance=dot(sensor,REC709);
  let shadow=1.-smoothstep(.025,.26,luminance);
  let highlights=smoothstep(.32,1.16,luminance);
  // Gentle cool skylight in shade, warm sun in the upper midtones.
  // Desaturate bright clouds before compressing their luminance.
  let rgb=sensor*(1.+shadow*vec3f(-.035,.004,.057)+highlights*vec3f(.018,.002,-.022));
  let l=dot(rgb,REC709);
  // Lift reflected light under the canopy, retaining a dark tyre contact.
  // A long shoulder holds texture in sunlit paint and dense white clouds.
  let toe=l*(.962+.116*smoothstep(.058,.45,l)-.083*exp(-l*28.));
  let x=max(0.,toe-.358);
  let level=min(toe,.358)+x*inverseSqrt(1.+x*(1.32+2.49*x));
  let chroma=(max(rgb.r,max(rgb.g,rgb.b))-min(rgb.r,min(rgb.g,rgb.b)))/max(.02,l);
  let satGain=.925+.071*smoothstep(.04,.32,l)-.143*highlights-.062*smoothstep(.44,1.64,chroma);
  let lifted=vec3f(.0012,.00158,.00205)*(1.-smoothstep(.02,.21,l));
  let c=mix(vec3f(l),rgb,satGain)+lifted;
  return displayColour(c,dot(c,REC709),min(1.,level+dot(lifted,REC709)));
}
