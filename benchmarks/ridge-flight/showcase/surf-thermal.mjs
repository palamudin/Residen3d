// Game-scaled convective pockets, not forecasts. Air lift and navigation
// cues share these numerical columns; visual heat never applies force.
import {hash2,sat} from './region.mjs'

const SMOOTH=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const SPAN=1230
// Preserve the recorded lift envelope when the cloud renderer changes altitude.
const THERMAL_DATUM=830
export const SURF=Object.freeze({id:'coastal-thermal-surf/1',cloudBase:THERMAL_DATUM,
  fullThrough:THERMAL_DATUM+285,ceiling:THERMAL_DATUM+820,maxWind:64,boostThrust:24.5})
export function surfCell(i,j,seed){
  const p=hash2(i,j,seed)
  if(p<.32)return null
  const exceptional=p>.93
  return {x:SPAN*(i+.15+.7*hash2(i,j,seed^671)),z:SPAN*(j+.15+.7*hash2(i,j,seed^19)),
    radius:231+160*p,peak:exceptional?53+8*hash2(i,j,seed^348):24+22*p,
    leanX:(hash2(i,j,seed^103)-.5)*85,leanZ:(hash2(i,j,seed^169)-.5)*85,exceptional}
}
export function surfCellsInBounds(xRange,zRange,seed){
  const cells=[]
  for(let i=Math.floor(xRange[0]/SPAN);i<=Math.floor(xRange[1]/SPAN);i++)
    for(let j=Math.floor(zRange[0]/SPAN);j<=Math.floor(zRange[1]/SPAN);j++){
      const c=surfCell(i,j,seed)
      if(c&&c.x>=xRange[0]&&c.x<=xRange[1]&&c.z>=zRange[0]&&c.z<=zRange[1])cells.push(c)
    }
  return cells
}
export function surfColumn(x,z,seed){
  const i=Math.floor(x/SPAN),j=Math.floor(z/SPAN),near=[]
  for(let q=i-1;q<=i+1;q++)for(let v=j-1;v<=j+1;v++){
    const c=surfCell(q,v,seed)
    if(c&&Math.hypot(x-c.x,z-c.z)<c.radius+92)near.push(c)
  }
  return (agl,altitude)=>{
    if(!near.length||agl<=0||altitude>=SURF.ceiling)return 0
    const breadth=.84+.15*SMOOTH(32,360,agl),lean=SMOOTH(57,SURF.ceiling,altitude)
    let max=0
    for(const c of near){
      const dx=x-c.x-c.leanX*lean,dz=z-c.z-c.leanZ*lean
      const r=c.radius*breadth,t=sat(1-(dx*dx+dz*dz)/(r*r))
      max=Math.max(max,c.peak*t*t*(3-2*t))
    }
    return max*SMOOTH(4,102,agl)*(1-SMOOTH(SURF.fullThrough,SURF.ceiling,altitude))
  }
}
export function surfStation(region){
  let best=null
  for(let j=0;j<=8;j++)for(let i=-7;i<=7;i++){
    const c=surfCell(i,j,region.seed)
    if(!c?.exceptional||c.peak<55)continue
    const x=c.x+c.leanX*.42,z=c.z+c.radius*.24+c.leanZ*.42
    const bed=region.heightAt(x,z)
    if(bed>720||bed<30)continue
    const y=Math.max(bed+190,SURF.cloudBase+33)
    const score=Math.hypot(x-3180,z-7750)-76*c.peak
    if(!best||score<best.score)best={score,c,start:{x,z,y,yaw:.023,pitch:.1,speed:41}}
  }
  return best
}
