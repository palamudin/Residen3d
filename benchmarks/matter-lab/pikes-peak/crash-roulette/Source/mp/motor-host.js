// Audio and rendering run on independent clocks. Read the authoritative
// drivetrain once per presentation and slew between its latest values.
function peakPacket(id,car,quiet){
 const shift=car.shiftTime>0,s=car.motorSpec,gas=car.demand??car.throttle;
 const pull=s&&car.coupled?Math.min(1,Math.max(0,car.torque/s.peakNm)):gas;
 const load=(.38*gas+.62*pull)*(shift?.1:car.limiter?.4:car.coupled===false?.47:1)*(1-.27*(car.damage||0));
 return [car.engine??id??3,car.rpm,load,gas,!!car.limiter,shift,!!quiet,
  car.box??1,car.gear,car.longSpeed??car.speed,car.top,!!globalThis.peakGearMuted,car.coupled!==false,
  car.boost,s?.limit]
}
class PeakOutput {
 constructor(fs){
  this.motor=new PeakMotor(fs);this.gear=new PeakGear(fs);this.sleep=0;this.tail=Math.round(.16*fs)
 }
 update(p){
  this.motor.set(p[0],p[1],p[2],p[3],p[4],p[5],p[13],p[14]);this.gear.update(p);
  if(!p[6])this.sleep=-1;
  else if(this.sleep===-1)this.sleep=this.tail
 }
 play(x,y){
  if(this.sleep===0){x.fill(0);y.fill(0);return}
  this.motor.render(x,y);this.gear.mix(y);
  if(this.sleep>0)this.sleep=Math.max(0,this.sleep-x.length)
 }
}
function peakRegister(){
 class PeakProcessor extends AudioWorkletProcessor{
  constructor(){
   super();this.engine=new PeakOutput(sampleRate);
   this.port.onmessage=e=>this.engine.update(e.data)
  }
  process(_,outputs){
   this.engine.play(outputs[0][0],outputs[0][1]);return true
  }
 }
 registerProcessor('peak-combustion',PeakProcessor)
}
async function peakConnect(host,ctx,destination){
 const attach=(node,send,backend)=>{
  if(host.ctx!==ctx||ctx.state==='closed')return;
  host.processor=node;host.backend=backend;host.sendEngine=send;
  if(host.packet)send(host.packet);
  node.connect(destination)
 };
 const fallback=()=>{
  if(host.ctx!==ctx||ctx.state==='closed')return;
  const local=new PeakOutput(ctx.sampleRate),node=ctx.createScriptProcessor(1024,0,2);
  node.onaudioprocess=e=>local.play(e.outputBuffer.getChannelData(0),e.outputBuffer.getChannelData(1));
  attach(node,p=>local.update(p),'buffer')
 };
 if(ctx.audioWorklet&&typeof AudioWorkletNode!=='undefined'){
  let url;
  try{
   const source=[PeakPipes,PeakMotor,PeakGear,PeakOutput,peakRegister].map(v=>v.toString()).join('\n')+'\npeakRegister();';
   url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
   await ctx.audioWorklet.addModule(url);
   const node=new AudioWorkletNode(ctx,'peak-combustion',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});
   node.onprocessorerror=()=>{
    node.onprocessorerror=null;node.disconnect();node.port.close();fallback()
   };
   attach(node,p=>node.port.postMessage(p),'worklet');return
  }catch(e){console.warn('Peak engine running on the buffered audio path',e)}
  finally{if(url)URL.revokeObjectURL(url)}
 }
 fallback()
}
