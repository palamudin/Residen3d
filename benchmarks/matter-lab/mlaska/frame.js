// Keep up to four 25 ms intervals of *solved* water in hand. One display
// time for the whole draw, no extrapolation of breaking fronts or per-pass clocks.
// Worker replies never change the picture while paused or accumulating a still.
function makeFrameClock(send,recycle,start=550){
 const packets=[]
 let pending=false,tick=start,speed=1
 function fill(){
   if(pending||packets.length>=5)return
   pending=true
   send(packets.length?packets.at(-1).tick+5:start)
 }
 function push(packet){
   if(!pending||packet.tick!==(packets.length?packets.at(-1).tick+5:start))
     throw Error('Unexpected water sample at '+packet.tick)
   packets.push(packet)
   pending=false
   fill()
 }
 function selectTick(next){
   if(next<tick||next>packets.at(-1).tick)throw Error('Outside the solved interval')
   tick=next
   while(packets.length>1&&packets[1].tick<=tick)recycle(packets.shift())
   fill()
   return tick
 }
 function advance(steps){
   if(!steps)return tick
   const available=packets.at(-1).tick-tick
   // At a steady 200 Hz, keep playback at exactly 1x. Under load, adjust
   // speed over ~40 ms instead of jumping by five ticks at each worker reply.
   // The exponential cap leaves part of the last interval for the next draw.
   const target=Math.min(1,available/10)
   speed+=(target-speed)*(-Math.expm1(-steps/8))
   const safe=available*(-Math.expm1(-steps/4))
   return selectTick(Math.min(tick+Math.min(steps*speed,safe),packets.at(-1).tick))
 }
 return {push,fill,advance,selectTick,get tick(){return tick},get ready(){return packets.length===5},
   get lower(){return packets[0]},get upper(){return packets[1]||packets[0]},
   get solved(){return packets.at(-1).tick}}
}

// Measurements count encoded views and their actual packed uniform timestamps.
// Renderer callbacks refused at the queue limit are reported separately.
function frameAudit(){
 let draws=0,above=0,mirrors=0,stale=0,held=0,longest=0,run=0
 let last=null,maxSkew=0,late=0,under=0
 const steps=[],lead=[]
 function record(direct,mirror,submerged,seconds,solved,requested){
   const t=Math.fround(seconds)
   draws++
   if(!submerged)above++
   if(mirror)mirrors++
   const skew=Math.max(Math.abs(direct[19]-t),Math.abs(direct[51]-t),
      mirror?Math.abs(mirror[19]-t):0,mirror?Math.abs(mirror[51]-t):0)
   if(skew>0||!!mirror===submerged)stale++
   maxSkew=Math.max(maxSkew,skew*1000)
   if(last!==null&&requested>0){
     const dt=(seconds-last)*1000
     steps.push(dt)
     if(Math.fround(last)===t){held++;longest=Math.max(longest,++run)}else run=0
     if(dt+0.01<requested*5)under++
     if(dt>12.5)late++
   }else run=0
   lead.push(Math.max(0,solved*5-seconds*1000))
   last=seconds
 }
 function report(stat){
   return {draws,aboveWater:above,mirrorDraws:mirrors,unpairedOrStale:stale,maxUniformSkewMs:maxSkew,
     heldAnimationFrames:held,longestHoldFrames:longest,solverLimitedFrames:under,
     animationStepsOver12_5ms:late,animationStepP95Ms:stat(steps,.95),solverLeadP05Ms:stat(lead,.05)}
 }
 return {record,report}
}
