// Drive all seven engines on Sport tarmac or set RALLY=1 for Rally gravel. Node 24,
// trusted HTML as first argument. Optional second argument writes a PCM WAV.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
const {Car,road,autopilot}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,autopilot}')({});
const dsp=html.slice(html.indexOf('// PEAK_MOTOR_BEGIN'),html.indexOf('function peakRegister()'));
const {PeakOutput,peakPacket}=new Function(dsp+';return {PeakOutput,peakPacket}')();
const dt=1/120,sr=48000,seconds=8,n=seconds*sr,gravel=process.env.RALLY==='1';
globalThis.peakGearMuted=true;
console.log('Station 688 m.',gravel?'Rally on gravel':'Sport on tarmac','with gearbox noise muted.');
const x=new Float32Array(128),y=new Float32Array(128),audio=new Float32Array(n*7);
const names=['I4','I4 turbo','I6','I6 turbo','V8','V8 turbo','V8 supercharged'];
let max=0;
for(let i=0;i<7;i++){
 const c=new Car(),rows=[],shifts=[];
 c.engine=i;c.box=gravel?3:1;c.reset(688);c.settle(gravel);
 const spec=c.motorSpec;
 assert.equal(c.engine,i);assert.equal(c.box,gravel?3:1);
 assert.equal(c.rpm,spec.idle);
 let top=0,boost=0;
 for(let tick=0;tick<seconds*120;tick++){
  const t=tick*dt,d=autopilot(c,road,gravel,dt),gear=c.gear;
  if(t<2||t>6.7)d.throttle=0;
  if(t>=2)c.step(dt,d,road,gravel);
  assert(!c.wrecked&&!c.damage);
  if(gear!==c.gear)shifts.push(+t.toFixed(3));
  top=Math.max(top,c.rpm);boost=Math.max(boost,c.boost);
  const p=peakPacket(i,c,false);
  assert.equal(p[0],i);assert.equal(p[13],c.boost);assert.equal(p[14],spec.limit);
  rows.push(p)
 }
 assert(shifts.length>0&&top>spec.idle&&top<=spec.limit+1);
 console.log(i*seconds+'s',names[i],spec.idle+' to '+Math.round(top)+' rpm, limit '+spec.limit,'shifts',shifts,'s');
 const mix=new PeakOutput(sr);
 let last=-1,dc=0,power=0,spool=0,vent=0;
 for(let k=0;k<n;k+=128){
  const j=Math.floor(k*120/sr);
  if(last!==j){mix.update(rows[j]);last=j}
  mix.play(x,y);
  const engine=mix.motor.a;
  spool=Math.max(spool,engine.spool);vent=Math.max(vent,engine.release);
  for(let h=0;h<128;h++){
   const z=k+h,v=x[h]*.88+y[h]*.71;
   dc+=(v-dc)*.00379;
   const amp=Math.max(0,Math.min(1,z/(sr*.045),(n-.12*sr-z)/(sr*.28)));
   const sample=audio[i*n+z]=(v-dc)*amp;
   max=Math.max(max,Math.abs(sample));power+=sample*sample
  }
 }
 if([1,3,5].includes(i))assert(boost>.3&&Math.abs(spool-boost)<.03&&vent>.04);
 else assert(spool===0&&vent===0);
 console.log(i*seconds+'s',names[i],(10*Math.log10(power/n)).toFixed(2),'dB RMS. Peak spool and release',spool.toFixed(2),vent.toFixed(2))
}
assert(max>0&&Number.isFinite(max));
if(process.argv[3]){
 const out=Buffer.alloc(44+audio.length*2);
 out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);
 out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);
 out.writeUInt32LE(sr,24);out.writeUInt32LE(sr*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);
 out.write('data',36);out.writeUInt32LE(out.length-44,40);
 for(let k=0;k<audio.length;k++)out.writeInt16LE(Math.round(28672*audio[k]/max),44+2*k);
 fs.writeFileSync(process.argv[3],out,{flag:'wx'})
}
console.log('PASS. Separate drive for each engine, isolated exhaust and induction, one shared output scale.');
