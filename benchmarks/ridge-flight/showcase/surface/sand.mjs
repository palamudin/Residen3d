// Both coasts read the same periodic Studio sediment in world metres.
import {CONTACT_PAGES,STONE_TILE} from './shore-stones.mjs'
import {fetchAsset} from '../../flight/asset-fetch.mjs'
export const SAND_SIZE=512
export function sandPlanes(bytes){
  const size=SAND_SIZE,plane=size*size*4
  if(!(bytes instanceof Uint8Array)||bytes.byteLength!==2*plane)throw Error('Invalid Matter sand bake')
  return {size,pigment:bytes.subarray(0,plane),detail:bytes.subarray(plane)}
}
export async function loadSand(signal){
  const response=await fetchAsset(new URL('./matter-sand.bin',import.meta.url),{signal})
  if(!response.ok)throw Error('Missing Matter sand bake')
  return sandPlanes(new Uint8Array(await response.arrayBuffer()))
}

// Ridge's 1024-square array stores two repeats along each axis. Explicit
// gradients allow coherent beach-only branches after the derivative calls.
export function sandShader(arrayLayers=null,contact=false){
  const period=(CONTACT_PAGES*STONE_TILE).toFixed(1)
  const mask=arrayLayers?' && abs(p.x+68.)<27. && abs(p.z+271.)<46.':''
  const tap=(name,uv,x,y)=>arrayLayers?
    'textureSampleGrad(ridge0,linearRepeat,'+uv+'*.5,'+arrayLayers[name]+','+x+'*.5,'+y+'*.5)':
    'textureSampleGrad('+name+',linearRepeat,'+uv+','+x+','+y+')'
  return `
${contact?'@group(1) @binding('+(arrayLayers?3:9)+') var stoneContact:texture_2d<f32>;':''}
struct Sand { base:vec3f, slope:vec2f, rough:f32, cavity:f32, film:f32 }
fn shoreSand(p:vec3f,dx:vec2f,dy:vec2f,span:f32,adaptive:bool)->Sand {
  let metre=p.xz;
  let wind=field(metre*.00273);
  let drift=field(metre*.0179+vec2f(.04,.52));
  // The signed vertical separation from mean sea level only controls
  // retained moisture. Actual sea visibility still comes from the FFT.
  let separation=p.y-.09*(drift.g-.5)-.21*(wind.b-.5);
  let wet=1.-smoothstep(.28,.89,separation);
  let film=smoothstep(-.12,.075,separation)*(1.-smoothstep(.10,.45,separation));
  let belt=1.-smoothstep(.05,.33,abs(separation-.79-.14*drift.b));
  let fan=field(metre*.00086+.0071*wind.rg);
  let band=separation*5.6+6.3*drift.r+13.*wind.b;
  let sorting=clamp(-.19+.65*wind.g+.46*fan.g+.25*drift.g+
    .115*cos(band)*(1.-smoothstep(1.,4.,p.y))+.28*belt,0.,1.);
  var pigment=vec3f(.822,.739,.617);
  var slope=vec2f(0.);
  var rough=.76;
  var cavity=.96;
  let grainScale=1.-smoothstep(.012,.09,span);
  let relief=1.-smoothstep(.035,.32,span);
  if !adaptive || relief>0. {
    // Oblique secondary cut avoids doubling the same scatter pattern.
    let turn=mat2x2f(vec2f(.8,.6),vec2f(-.6,.8));
    let uv=metre*.45+.11*sin(metre.yx*1.3+wind.rg*2.);
    let ax=dx*.45;
    let ay=dy*.45;
    let c=${tap('sandColour','uv','ax','ay')};
    let m=${tap('sandDetail','uv','ax','ay')};
    let deposit=mix(.18,1.,smoothstep(.32,.84,sorting));
    pigment+=relief*deposit*(c.rgb-pigment);
    slope+=relief*deposit*(m.rg*2.-1.)*.78;
    cavity+=relief*deposit*(m.a-cavity);
    rough+=relief*deposit*(m.b-rough);
    if !adaptive || grainScale>0. {
      let fine=(turn*metre)*2.54;
      let bx=(turn*dx)*2.54;
      let by=(turn*dy)*2.54;
      let tint=${tap('sandColour','fine','bx','by')};
      let grain=${tap('sandDetail','fine','bx','by')};
      pigment+=grainScale*.65*(tint.rgb-vec3f(.822,.739,.617));
      slope+=grainScale*.59*(transpose(turn)*(grain.rg*2.-1.));
      // Low contact shadows from raised chips. The world sun has a fixed
      // azimuth. Scale the horizon by the actual texture footprint.
      let probe=uv+vec2f(.0029,-.0044);
      let blocker=${tap('sandColour','probe','ax','ay')}.a;
      cavity*=1.-.52*grainScale*smoothstep(.18,.55,blocker-c.a);
    }
    // Wind ripples, broken up by drift and suppressed in the swash zone.
    let axis=normalize(vec2f(.32+.83*(wind.r-.5),1.));
    let phase=dot(metre,vec2f(6.36,19.4))+wind.g*17.+drift.r*4.3+sin(metre.x*1.83+drift.b*3.);
    let lee=cos(phase)+.31*cos(phase*2.+.84);
    let raked=(.22+.78*smoothstep(.31,.74,drift.b))*(1.-.85*wet)*relief;
    slope+=axis*(lee*.134*raked);
    cavity*=1.-.095*raked*(1.-sin(phase));
  }
  // Mix suspended fines and darker heavy minerals in linear light.
  let bed=pow((max(vec3f(0.),pigment)+.055)/1.055,vec3f(2.4));
  let iron=mix(vec3f(1.045,1.062,1.10),vec3f(.76,.70,.65),sorting*sorting);
  let stain=mix(vec3f(1.),vec3f(.47,.405,.34),wet);
  var energy=(.85+.14*drift.g+.19*wind.b+.11*fan.b)*(1.-.115*belt);
  ${contact?`let eyeRange=distance(frame.eye.xyz,p);
  if eyeRange<14.${mask} {
    let contact=textureSampleLevel(stoneContact,linearRepeat,metre/${period},0.).r*(1.-smoothstep(10.,14.,eyeRange));
    cavity*=1.-.72*contact;
    energy*=1.-.27*contact;
  }`:''}
  return Sand(bed*iron*stain*energy,slope*(1.-.76*film),mix(rough,.17,film),cavity,film);
}
fn sandLight(s:Sand,viewDir:vec3f,n:vec3f,sunDir:vec3f,skyLight:vec3f,visibility:f32)->vec3f {
  let nv=clamp(dot(n,viewDir),.015,1.);
  let nl=clamp(dot(n,sunDir),0.,1.);
  let h=normalize(viewDir+sunDir);
  let nh=clamp(dot(n,h),0.,1.);
  let hv=clamp(dot(h,viewDir),0.,1.);
  let a=s.rough*s.rough;
  let d=1.+nh*nh*(a*a-1.);
  let k=.5*a;
  let v=1./max(.0001,4.*mix(nv,1.,k)*mix(nl,1.,k));
  let directLobe=a*a/(3.14159265*d*d)*v*(.024+.976*pow(1.-hv,5.));
  let sheen=s.film*(.023+.84*pow(1.-nv,5.));
  return vec3f(1.18,1.073,.895)*visibility*nl*min(5.,directLobe)+skyLight*sheen;
}
`
}
