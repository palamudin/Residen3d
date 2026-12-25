// Node model of the Web Audio wiring. Run the packed module in its own
// JS realm at the actual worklet block size. No browser, speakers or downloads.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.slice(html.indexOf('// Procedural engines with'),html.indexOf('// Adapter for Residen3d',html.indexOf('globalThis.MotorAudio=')));
assert(src.includes('globalThis.MotorAudio=MotorAudio;'));
function param(){
 return {value:0,setTargetAtTime(v,t,dt){assert(Number.isFinite(v)&&dt>0&&t>=0);this.value=v}}
}
class Link{
 constructor(outputs=1){
  for(const name of ['frequency','gain','Q','threshold','attack','release','knee','ratio','delayTime','pan','playbackRate'])this[name]=param();
  this.outputs=outputs;this.links=[]
 }
 connect(target,channel=0){assert(target instanceof Link&&channel<this.outputs);this.links.push([target,channel]);return target}
 disconnect(){this.links.length=0}
 start(){if(this.loop)assert(this.buffer);this.started=true}
}
async function run(worklet){
 const sampleRate=48000;
 let Processor,unit;
 class AudioWorkletProcessor{constructor(){this.port={}}}
 class AudioWorkletNode extends Link{
  constructor(ctx,name,opt){
   super();assert.equal(name,'peak-combustion');assert.equal(opt.numberOfInputs,0);
   assert.equal(opt.outputChannelCount[0],2);unit=new Processor();
   this.port={close(){},postMessage:data=>unit.port.onmessage({data:structuredClone(data)})}
  }
 }
 class AudioContext{
  constructor(){
   this.currentTime=0;this.destination=new Link();this.sampleRate=sampleRate;this.state='suspended';
   if(worklet)this.audioWorklet={async addModule(url){
    const payload=await (await fetch(url)).text();
    vm.runInNewContext(payload,{sampleRate,AudioWorkletProcessor,registerProcessor(name,C){
     assert.equal(name,'peak-combustion');Processor=C
    }})
   }}
  }
  close(){this.state='closed'}async resume(){this.state='running'}
  createBuffer(n,length,rate){
   const channels=new Array(n);
   for(let j=0;j<n;j++)channels[j]=new Float32Array(length);
   return {length,duration:length/rate,getChannelData(i){assert(channels[i]);return channels[i]}}
  }
  createChannelSplitter(n){return new Link(n)}
  createScriptProcessor(size,inputs,outputs){assert.equal(inputs,0);assert.equal(outputs,2);const node=new Link();node.size=size;return node}
 }
 for(const k of ['Gain','BiquadFilter','WaveShaper','DynamicsCompressor','StereoPanner','Oscillator','BufferSource','Delay'])AudioContext.prototype['create'+k]=()=>new Link();
 const env={AudioContext,AudioWorkletNode,Blob,URL,console,atob};
 vm.runInNewContext(src,env);const m=new env.MotorAudio();
 m.start();assert(m.ctx&&m.ctx.state==='running');
 const car={rpm:4500,gear:2,speed:23,coupled:true,slip:.08,damage:0,impact:0,wheels:[],throttle:.85,shiftTime:0,limiter:false};
 function update(i,paused=false,muted=false){env.peakEngine=i;m.update(car,false,1/120,paused,muted)}
 update(3);update(6);await m.engineReady;
 assert.equal(m.backend,worklet?'worklet':'buffer');
 const split=m.processor.links[0][0];
 assert.equal(split.links[0][0],m.exhaust);assert.equal(split.links[1][0],m.intake);
 assert.equal(split.links[0][1],0);assert.equal(split.links[1][1],1);
 assert.equal(m.exhaust.links[0][0],m.bus);assert.equal(m.intake.links[0][0],m.bus);
 function block(){
  const count=m.processor.size||128;
  const out=[new Float32Array(count),new Float32Array(count)];
  if(m.backend==='worklet')assert(unit.process([],[out]));
  else m.processor.onaudioprocess({outputBuffer:{getChannelData:i=>out[i]}});
  m.ctx.currentTime+=count/sampleRate;
  return out
 }
 function measure(){
  let total=0;
  for(let j=0;j<16384;j+=m.processor.size||128){
   const [a,b]=block();
   for(let i=0;i<a.length;i++)total+=a[i]*a[i]+b[i]*b[i]
  }
  return total
 }
 assert(measure()>1);
 if(worklet)assert.equal(unit.engine.motor.a.id,6);
 for(let i=0;i<7;i++){
  update(i);assert(measure()>1);
  if(worklet)assert.equal(unit.engine.motor.a.id,i)
 }
 for(let box=0;box<4;box++){
  car.box=box;car.top=[32,30,36,22][box];car.longSpeed=car.speed=17;
  for(let voice=0;voice<7;voice++){
   env.peakGearMuted=false;
   update(voice);assert(measure()>1);
   assert.equal(m.packet[7],box);assert.equal(m.packet[10],car.top);
   if(worklet){
    assert.equal(unit.engine.gear.id,box);assert.equal(unit.engine.gear.gain>0,box!==0);
    assert.equal(unit.engine.motor.a.id,voice)
   }
  }
  env.peakGearMuted=true;update(6);assert(measure()>1);
  assert.equal(m.packet[11],true);
  if(worklet)assert(unit.engine.gear.gain<.000001)
 }
 env.peakGearMuted=false;
 // The car wins over a stale UI selection. Changing the rev limit alone
 // cannot alter gear mesh frequency at identical road speed and gear.
 Object.assign(car,{engine:1,demand:.71,torque:80,boost:.57,motorSpec:{limit:8160,peakNm:320}});
 const base=22;
 for(const rpm of [8160,6300]){
  car.motorSpec.limit=rpm;car.top=base*rpm/7140;
  update(6);assert(measure()>1);assert.equal(m.packet[0],1);
  assert(Math.abs(m.packet[2]-(.38*.71+.62*.25))<1e-8);
  assert.equal(m.packet[13],car.boost);assert.equal(m.packet[14],rpm);
  if(worklet){
   assert(Math.abs(unit.engine.motor.a.spool-.57)<1e-6);
   assert(Math.abs(unit.engine.gear.stepTo*sampleRate-119*car.longSpeed/base*15)<1e-8)
  }
 }
 car.coupled=false;car.torque=0;update(3);
 assert(Math.abs(m.packet[2]-.47*car.demand)<1e-8);
 car.coupled=true;
 for(const k of ['engine','demand','torque','boost','motorSpec'])delete car[k];
 m.volume=.25;update(4,false,true);measure();assert.equal(measure(),0);assert.equal(m.master.gain.value,0);
 update(1);assert(measure()>1);assert.equal(m.master.gain.value,.83*.25);
 update(5,true);measure();assert.equal(measure(),0);update(0);assert(measure()>1);
 if(worklet){
  m.processor.onprocessorerror();assert.equal(m.backend,'buffer');
  update(4);assert(measure()>1)
 }
 console.log(worklet?'Isolated worklet with runtime failover':'Buffered fallback','passed. Graph, cold start, 28 combinations, gearbox isolation, switching, mute, pause, levels and recovery.')
}
run(true).then(()=>run(false)).catch(e=>{console.error(e);process.exitCode=1})
