// Month selects a representative day. Auto retains the original solar
// behaviour for the nine weather presets. All quantities below are relative
// art controls, not measurements from the campsite.
let calendarMonth=0
function dayOfBay(snow){
 return calendarMonth?[0,15,46,74,105,135,166,196,227,258,288,319,349][calendarMonth]:208+148*snow
}
function marineState(hour,snow,rain,wind){
 const d=dayOfBay(snow),year=d*2*Math.PI/365
 const summer=.5+.5*Math.cos(year-3.62)
 const spring=.5+.5*Math.cos(year-1.65),autumn=.5+.5*Math.cos(year-5.12)
 const bloom=.04+.59*spring**6+.33*autumn**8
 const visit=smooth(7.3,11.2,hour)*(1-smooth(15.7,19.16,hour))
 const activity=visit*summer**3*(1-snow)*(1-.82*rain)*(1-.4*smooth(7,15,wind))
 return {summer,bloom,activity,storm:rain,breeze:smooth(.6,15,wind)}
}
