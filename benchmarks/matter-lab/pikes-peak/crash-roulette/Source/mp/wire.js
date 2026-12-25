// Protocol 8. Peers send their own car. Hosted rooms send all cars from
// the authority, which accepts inputs and setup choices from each driver.
const peakWire=(()=>{
 // Two retired camera floats now carry travel along the departure tangent
 // and a flag. Earlier senders used -1, 0 or 1 for the side of impact.
 const fields='s x yaw course speed longSpeed yawRate steer heave roll pitch lift tumbleRoll tumblePitch gear rpm brake throttle damage impact direction crashing wrecked grounded grip slide vLat shiftTime crashTime runout off crashDirection impactBlend stick'.split(' ');
 const wheel='angle steer compression set pressure spin load road liftWX'.split(' ');
 const size=10+fields.length+4*wheel.length+19;
 // Buffer depth needs three bits (0..6). Above it, two decimal digits
 // encode suspension and tyres. A zero digit follows the road.
 const setup=c=>10*((c.suspensionChoice??-1)+1)+(c.tyreChoice??-1)+1;
 function select(c,n){
  if(!Number.isInteger(n)||n<0||n>99||n===setup(c))return false;
  c.tyreChoice=n%10-1;c.suspensionChoice=Math.floor(n/10)-1;return true
 }
 function frame(players,tick,mode,base,go,finish,dir,start){
  let a=new Float32Array(8+players.length*size),i=8;
  new Uint32Array(a.buffer)[0]=83;
  a.set([tick,mode,+base,go,finish,dir,start],1);
  for(const p of players){
   const c=p.c,b=c.rigid;
   a.set([p.id,p.gen,p.ack,p.guessed,p.late,p.result,p.event,p.pause?1:0,p.recovered,(p.pad||0)+8*setup(c)],i);i+=10;
   for(let k of fields)a[i++]=k==='off'&&c.off?2:+c[k]||0;
   // Keep pressure loss below the 115 kPa solver floor across swaps.
   for(let w of c.wheels)for(let k of wheel)a[i++]=k==='pressure'?w.pressure-(w.heldLoss||0):+w[k]||0;
   if(b)a.set([...b.v,...b.L,...b.basis.flat(),b.y,b.flash,b.air,1],i);
   i+=19
  }
  return new Uint8Array(a.buffer)
 }
 function read(a,fn){
  for(let i=8;i+size<=a.length;){
   const [id,gen,ack,guessed,late,result,event,park,recovered,pad]=a.subarray(i,i+10);i+=10;
   const state={id,gen,ack,guessed,late,result,event,park,recovered,pad:pad&7,fit:pad>>>3,wheels:[]};
   for(const k of fields)state[k]=a[i++];
   state.off=state.off===2;
   if(!state.off)state.runout=0;
   for(let j=0;j<4;j++){
    const w={};for(let k of wheel)w[k]=a[i++];
    w.heldLoss=Math.max(0,115-w.pressure);w.pressure+=w.heldLoss;state.wheels.push(w)
   }
   state.b=a.subarray(i,i+19);i+=19;fn(state)
  }
 }
 function fall(c,b,h,d=0){
  c.s=b.s;c.runout=b.runout+b.b[2]*h+d;
  if(!b.grounded&&!b.wrecked&&b.b[17]>0)c.lift+=h*(b.b[1]-4.905*h)+.012*(Math.abs(c.x)-Math.abs(b.x))
 }
 return {frame,read,fields,wheel,size,setup,select,fall}
})();
