// Shared environmental wind field: gameplay-scaled thermal pockets and slope
// deflection. Atmosphere input is separate from any specific flight model.
const cores=Object.freeze([
  [-24,-125,110,27],[-44,-285,111,25],[-28,-521,137,25],[-26,-700,155,26],
  [180,-829,174,28],[405,-1143,190,25],[590,-1458,220,26],[638,-1778,220,25],
  [551,-2081,224,25],[421,-2317,230,28],[312,-2447,220,30],[137,-2529,233,34],[-64,-2470,239,34],[150,-2375,218,31],
  [77,-2185,218,30],[158,-1990,220,29],[296,-1807,198,26],[481,-1610,186,25],[-60,-2315,200,27],[35,-2170,210,27]
])
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function smooth(t){return t*t*(3-2*t)}
function randomCell(x,z,seed){let q=Math.imul(x^seed,0x45d9f3b)^Math.imul(z+seed,0x119de1f3);q=Math.imul(q^(q>>>16),0x45d9f3b);return ((q^(q>>>16))>>>0)/4294967296}
function draft(x,z,agl,seed){
  let main=0
  for(const [cx,cz,r,w] of cores){
    const dx=x-cx,dz=z-cz,q=(dx*dx+dz*dz)/(r*r)
    if(q<1){main=Math.max(main,smooth(1-q)*w*(.84+.16*randomCell(cx,cz,seed)))}
  }
  return main*(.62+.38*Math.exp(-((agl-74)**2)/24900))
}
export function createWind(environment,upper,draftAt=draft,lift=null){
  const {windSpeed,windYaw,thermalStrength,seed}=environment
  const x=-Math.sin(windYaw)*windSpeed,z=-Math.cos(windYaw)*windSpeed
  const sx=windSpeed>.01?x/windSpeed*16:0,sz=windSpeed>.01?z/windSpeed*16:0
  function column(px,pz){
    const floor=upper(px,pz)
    const slope=windSpeed>.01?clamp((upper(px+sx,pz+sz)-upper(px-sx,pz-sz))/32,0,1.5):0
    const thermal=lift?.column(px,pz,seed)
    return Object.freeze({floor,vertical(py){
      const agl=Math.max(0,py-floor),orographic=slope*windSpeed*.88*Math.exp(-agl/114)
      const convection=thermal?thermal(agl,py):draftAt(px,pz,agl,seed)
      return clamp(orographic+convection*thermalStrength,0,lift?.maxWind??39)
    }})
  }
  return Object.freeze({x,z,column,
    vertical(px,py,pz){
      if(lift)return column(px,pz).vertical(py)

      const slope=windSpeed>.01?clamp((upper(px+sx,pz+sz)-upper(px-sx,pz-sz))/32,0,1.5):0
      const agl=Math.max(0,py-upper(px,pz))
      const orographic=slope*windSpeed*.88*Math.exp(-agl/114)
      return clamp(orographic+draftAt(px,pz,agl,seed)*thermalStrength,0,39)
    }
  })
}
