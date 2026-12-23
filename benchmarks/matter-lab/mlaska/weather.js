// A coherent weather state is shared by the sky, geometry, sea and tracing passes.
// Local solar hour, Hvar latitude. North is aligned artistically with the bay.
const climates=[
 // solar hour, cover, rain, wind m/s, aerosol, initial wetness, flatness, snow
 [11,.27,0,3.3,.25,.02,.08,0],
 [15.6,.52,0,6.8,.33,.04,.22,0],
 [18.04,.445,0,3.9,.49,.05,.14,0],
 [16.1,.825,.93,13,.76,.91,.71,0],
 [17.35,.51,.13,6.4,.49,.98,.46,0],
 [9.1,.69,.04,1.1,1.7,.67,.85,0],
 [22.7,.225,0,2.3,.21,.018,.09,0],
 [13.4,.819,0,5.4,.92,.36,.75,.86],
 [5.22,.428,0,2.5,.33,.16,.15,0]
]
// The snow slider eases solar declination towards winter. The moon is an
// art-directed gibbous phase, not an ephemeris for a particular date.
function localSun(hour,snow){
 return sunPosition(hour,208+148*snow,43.13777,-9)
}
function nightFactor(hour,snow=0){
 return 1-smooth(-.19,.051,localSun(hour,snow).y)
}
// Optical integration depends on these four controls. Surface wetness,
// simulation time and gusts advance independently of that expensive path.
let lastSkyLight
function skyLightState(hour,cover,rain,snow){
 const sun=localSun(hour,snow)
 const night=1-smooth(-.19,.051,sun.y)
 const overcast=smooth(.48,.83,cover),dusk=1-smooth(.035,.47,sun.y)
 const change=smooth(-.21,-.105,sun.y)
 const moon=sunPosition(hour+15.6,380-148*snow,43.13777,57)
 const source=[mix(moon.x,sun.x,change),Math.max(.009,mix(moon.y,sun.y,change)),mix(moon.z,sun.z,change)]
 const len=Math.hypot(...source)
 const direct=(1.53+dusk*.72)*(1-rain*.76)*(1-.43*smooth(.56,.91,cover))*(1-.69*snow)*smooth(-.033,.064,sun.y)
 const lunar=smooth(-.01,.22,moon.y)*(1-change)*(1-.77*overcast)
 const tint=direct>0?solarBeam(.012,Math.max(.001,sun.y),40):[0,0,0]
 const light=tint.map((v,k)=>v*direct+[.080,.111,.171][k]*lunar)
 const ambient=(.33-.065*dusk-.073*rain+.054*snow)*(.28+.72*smooth(-.093,.13,sun.y))
 const diffuse=[ambient*(.74+.23*overcast+.52*dusk),ambient*(.95-.07*dusk),ambient*(1.27-.26*overcast-.26*dusk)]
 const cold=Math.max(snow,.68*rain)
 const fill=diffuse.map((v,k)=>mix(v*mix(1,[.825,.98,1.24][k],cold),[.032,.045,.079][k]*(1-.25*overcast),night))
 return {hour,cover,rain,snow,dir:source.map(v=>v/len),light,fill}
}
function weatherState(id,hour,cover,rain,wind,haze,wet,clock,mode,grade,frame,bloom,snow=0){
 let s=lastSkyLight
 if(!s||s.hour!==hour||s.cover!==cover||s.rain!==rain||s.snow!==snow){
  s=lastSkyLight=skyLightState(hour,cover,rain,snow)
 }
 return [...s.dir,cover,rain,wind,haze,wet,mode,grade,frame,bloom,...s.light,clock,...s.fill,climates[id][6]]
}

// Calibrated inlet forcing for a short, sheltered fetch. Wind supplies swell,
// direct rain adds a small agitation term. The waveform retains its phase.
function waveForcing(wind,rain,trim=1){
 const w=Math.max(0,Math.min(20,wind))
 const speed=w<=2.5?.25+w*.06:w<=6.8?.4+.51*(w-2.5)/4.3:
       w<=13?.91+.42*(w-6.8)/6.2:1.33+.16*(w-13)/7
 const spray=.075*Math.min(1,Math.max(0,rain))
 return Math.min(1.55,Math.max(.25,trim*(speed+spray)))
}
