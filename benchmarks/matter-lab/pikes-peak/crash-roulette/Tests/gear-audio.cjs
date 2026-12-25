// Replay the turbo inline-six with each transmission from the same start.
// Usage: node gear-audio.cjs trusted.html [transmissions.wav]
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
const {Car,road,autopilot}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,autopilot}')({});
const dsp=html.slice(html.indexOf('// PEAK_MOTOR_BEGIN'),html.indexOf('function peakRegister()'));
const {PeakOutput,PeakGear,peakPacket}=new Function(dsp+';return {PeakOutput,PeakGear,peakPacket}')();
const sr=48000,seconds=8,n=sr*seconds,dt=1/120;
const audio=new Float32Array(4*n),levels=[],starts=[];
const x=new Float32Array(128),y=new Float32Array(128);
let max=0;
const db=a=>a===0?'silent':(20*Math.log10(a)).toFixed(2)+' dBFS';
for(const [i,b] of Car.boxes.entries()){
 const g=new PeakGear(sr),buf=new Float32Array(sr);
 const c=new Car();c.engine=3;c.box=i;c.reset(688);c.settle(false);
 assert.equal(c.engine,3);assert.equal(c.box,i);
 function rms(v,muted){
  const top=b.ceiling[4]*c.redlineScale;
  g.update([3,c.motorSpec.limit*v/top,.8,.8,false,false,false,i,4,v,top,muted,true,.8,c.motorSpec.limit]);
  for(let k=0;k<2;k++){buf.fill(0);g.mix(buf)}
  return .71*Math.sqrt(buf.reduce((p,s)=>p+s*s,0)/sr)
 }
 assert.equal(rms(0,false),0);
 levels.push(rms(100/3.6,false));
 assert(rms(100/3.6,true)<1e-6);

 const rows=[],shifts=[];
 for(let tick=0;tick<seconds*120;tick++){
  const t=tick*dt,d=autopilot(c,road,false,dt),gear=c.gear;
  if(t<.48||t>=6.2)d.throttle=0;
  if(t>=.48)c.step(dt,d,road,false);
  assert(!c.wrecked&&c.damage===0);
  if(gear!==c.gear)shifts.push(+t.toFixed(3));
  const p=peakPacket(3,c,false);
  assert.equal(p[0],3);assert.equal(p[7],i);
  assert.equal(p[13],c.boost);assert.equal(p[14],c.motorSpec.limit);
  rows.push(p)
 }
 assert(shifts.length>0);starts.push(shifts[0]);
 const mix=new PeakOutput(sr);
 let last=-1,dc=0,active=0;
 for(let k=0;k<n;k+=128){
  const j=Math.floor(k*120/sr);
  if(last!==j){mix.update(rows[j]);last=j}
  mix.play(x,y);
  active=Math.max(active,mix.gear.gain);
  for(let h=0;h<128;h++){
   const z=k+h,v=x[h]*.88+y[h]*.71;
   dc+=(v-dc)*.00379;
   const amp=Math.max(0,Math.min(1,z/(sr*.045),(n-.12*sr-z)/(sr*.28)));
   const sample=audio[i*n+z]=(v-dc)*amp;
   max=Math.max(max,Math.abs(sample))
  }
 }
 assert.equal(active>0,i!==0);
 console.log(i*seconds+'s',b.name,'shifts',shifts,'s. Isolated gearbox RMS at 100 km/h in fourth',db(levels[i]))
}
const legacy=.021*(1-.48*.8)/Math.sqrt(3);
assert.equal(levels[0],0);
assert(levels[1]>0&&levels[1]<legacy*.35&&levels[2]>levels[1]&&levels[3]>levels[2]);
assert.equal(new Set(starts).size,4);
console.log('v7 ideal triangle at 80% throttle',db(legacy),'Sport change', (20*Math.log10(levels[1]/legacy)).toFixed(1),'dB');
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
console.log('PASS. Four ratios and gear sounds, silent idle, mute and distinct shifts.');
