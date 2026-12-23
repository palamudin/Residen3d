// Integrate AllWeatherJS transmittance and multiple scattering once, then
// parameterize the sky by azimuth from the sun and both elevation sines.
import {airRadiance,bakeAtmosphere,airExposure} from '../vendor/atmosphere.js'
import fs from 'node:fs'
const table=bakeAtmosphere()
const L=new Uint16Array(64*40*24*4)
function half(x){
 if(x<2**-14)return Math.round(Math.max(x,0)*2**24)
 let e=Math.floor(Math.log2(x));return Math.min(65504,(15+e)*1024+Math.round((x/(2**e)-1)*1024))
}
for(let k=0,n=0;k<24;k++){
 let s=(k/23)**2,exposure=airExposure(table,s)
 for(let j=0;j<40;j++)for(let i=0;i<64;i++){
  let h=(j/39)**2,mu=h*s+Math.sqrt((1-h*h)*(1-s*s))*Math.cos(i*Math.PI/63)
  let raw=airRadiance(table,.012,h,s,mu,{steps:32,higher:true})
  if(i===42&&j===23&&k%5===0)console.log('sun',s,raw.map(x=>x*exposure))
  for(const c of raw)L[n++]=half(c*exposure)
  L[n++]=half(1)
 }
}
fs.writeFileSync(new URL('../assets/sky',import.meta.url),new Uint8Array(L.buffer))
