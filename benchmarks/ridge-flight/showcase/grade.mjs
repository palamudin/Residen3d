// Scene-linear shared presentation: one neutral SDR look, not a LUT before
// diffuse lighting or tone mapping of individual effects. This soft knee is
// not a complete ACES/OCIO transform and does not claim ACES conformance.
const srgb=x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055
export function neutralSdr(linear){
  const rgb=linear.map(x=>Math.max(0,x)),l=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
  const level=l<=.6?l:1-.4*Math.exp(-(l-.6)/.4)
  const c=rgb.map(x=>x*level/Math.max(1e-8,l))
  const peak=Math.max(...c),weight=peak<=1?1:(1-level)/Math.max(.00001,peak-level)
  return c.map(x=>srgb(Math.max(0,Math.min(1,level+(x-level)*weight))))
}
const code=`
fn neutralSdr(linear:vec3f)->vec3f {
  let rgb=max(vec3f(0.),linear);
  let l=dot(rgb,vec3f(.2126,.7152,.0722));
  let level=select(l,1.-.4*exp(-(l-.6)/.4),l>.6);
  let c=rgb*(level/max(.00000001,l));
  let peak=max(c.r,max(c.g,c.b));
  let weight=select(1.,(1.-level)/max(.00001,peak-level),peak>1.);
  let gamut=clamp(vec3f(level)+(c-level)*weight,vec3f(0.),vec3f(1.));
  return select(1.055*pow(gamut,vec3f(1./2.4))-.055,12.92*gamut,gamut<=vec3f(.0031308));
}
`
export function presentLinear(source,heatCode=null){
  const original='return Result(vec4f(result,1.),vec4f(result,linearDepth));'
  if(source.split(original).length!==2)throw Error('Temporal output anchor changed; cannot apply one presentation transform')
  const display=heatCode?'displayThermals(neutralSdr(result),hit,depth)':'neutralSdr(result)'
  return code+'\n'+(heatCode??'')+'\n'+source.replace(original,'return Result(vec4f('+display+',1.),vec4f(result,linearDepth));')
}
