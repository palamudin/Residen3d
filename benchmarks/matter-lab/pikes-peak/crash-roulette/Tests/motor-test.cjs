// Run with Node 24 and a trusted release HTML. Only numbers are reported.
'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.match(/\/\/ PEAK_MOTOR_BEGIN\b([\s\S]*?)\/\/ PEAK_MOTOR_END\b/);
assert(src,'Missing inline PeakMotor source');
const Motor=new Function(src[1]+'\nreturn PeakMotor')();
const names=['I4','I4 turbo','I6','I6 turbo','V8','V8 turbo','V8 supercharged'];
const cylinders=[4,4,6,6,8,8,8],rate=48000,block=128;
const tail=new Float32Array(block),inlet=new Float32Array(block);
let peak=0;
function render(dsp){
 tail.fill(0);inlet.fill(0);dsp.render(tail,inlet);
 for(let j=0;j<block;j++)peak=Math.max(peak,Math.abs(tail[j]),Math.abs(inlet[j]));
 // Raw buses before the game's mixer. Guard against NaNs and runaway feedback.
 assert(Number.isFinite(peak)&&peak<4,'Unbounded raw bus, peak '+peak)
}
function rms(x){
 let energy=0;
 for(let i=0;i<x.length;i++)energy+=x[i]*x[i];
 return Math.sqrt(energy/x.length)
}
// Measure amplitude, independent of initial phase, in a one-second Hann window.
const win=Float64Array.from({length:rate},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/rate));
function amplitude(x,hz){
 const c=2*Math.cos(2*Math.PI*hz/rate);
 let u=0,v=0;
 for(let i=0;i<x.length;i++){
  const q=x[i]*win[i]+c*u-v;
  v=u;u=q
 }
 return 4*Math.sqrt(Math.max(0,u*u+v*v-c*u*v))/rate
}
function firing(x,y,expected){
 let hz=0,best=0,side=0;
 for(let k=-10;k<=10;k++){
  const f=expected+k,a=Math.hypot(amplitude(x,f),amplitude(y,f));
  if(a>best){best=a;hz=f}
  if(Math.abs(k)>=8)side=Math.max(side,a)
 }
 assert(Math.abs(hz-expected)<=Math.max(2,.02*expected),'Expected '+expected+' Hz, found '+hz);
 assert(best>.02*Math.hypot(rms(x),rms(y))&&best>side*1.5,'Weak firing line at '+expected+' Hz');
 return hz
}
// Compare band energies across both buses. Normalization suppresses gain-only differences.
function fingerprint(x,y){
 const sig=[];
 for(const samples of [x,y]){
  let previous=samples;
  for(const f of [130,280,600,1200,2400,4800,9600]){
   const a=1-Math.exp(-2*Math.PI*f/rate),band=new Float32Array(rate);
   let low=0,squared=0;
   for(let i=0;i<rate;i++){
    low+=a*(previous[i]-low);band[i]=previous[i]-low;squared+=low*low
   }
   sig.push(Math.sqrt(squared/rate));
   previous=band
  }
  sig.push(rms(previous))
 }
 const n=Math.hypot(...sig);
 return sig.map(a=>a/n)
}
const dsp=new Motor(rate),shapes=[];
console.log('3000 rpm, 85% load. Preset | firing Hz | exhaust RMS | intake RMS');
for(let id=0;id<names.length;id++){
 dsp.set(id,3000,.85,.9,false,false);
 for(let n=0;n<rate;n+=block)render(dsp);
 const x=new Float32Array(rate),y=new Float32Array(rate);
 for(let n=0;n<rate;n+=block){
  render(dsp);x.set(tail,n);y.set(inlet,n)
 }
 const a=rms(x),b=rms(y);
 assert(a>1e-4&&b>1e-4,names[id]+' silent bus');
 const measured=firing(x,y,3000*cylinders[id]/120);
 console.log(names[id],measured,a.toFixed(5),b.toFixed(5));
 shapes.push(fingerprint(x,y))
}
let closest=Infinity,pair='';
for(let i=0;i<shapes.length;i++)for(let j=0;j<i;j++){
 const gap=Math.hypot(...shapes[i].map((a,k)=>a-shapes[j][k]));
 if(gap<closest){closest=gap;pair=names[j]+' / '+names[i]}
}
console.log('Smallest normalized spectral distance',closest.toFixed(4),pair);
assert(closest>.005,'Indistinguishable profiles at matched speed and load, '+pair);
for(const sr of [44100,48000]){
 const live=new Motor(sr);
 let change=0,last=0;
 for(const id of [0,1,2,3,4,5,6,0]){
  let total=0;
  // A single running processor receives 120 Hz control updates, out of phase
  // with the 128-sample buffers. Include boost build, a cut, shift and lift.
  let next=0;
  for(let n=0;n<sr*1.6;n+=block){
   if(n>=next){
    const t=next/sr;next+=sr/120;
    const limit=t>=.8&&t<.96,shift=t>=.96&&t<1.05,lift=t>=1.28;
    const rpm=t<.8?850+6350*t/.8:t<.96?7200:t<1.05?7200-2200*(t-.96)/.09:t<1.28?5000:5000-7500*(t-1.28);
    live.set(id,rpm,lift ? 0 : shift ? .1 : limit ? .4 : 1,lift?0:1,limit,shift)
   }
   render(live);
   change=Math.max(change,Math.abs(tail[0]-last));last=tail[block-1];
   total+=rms(tail)+rms(inlet)
  }
  assert(total*block/(sr*1.6)>1e-4,names[id]+' silent during sweep')
 }
 console.log(sr,'Hz, peak raw bus so far',peak.toFixed(4),'largest exhaust step at a block seam',change.toFixed(4))
}
// A real turbo packet is authoritative even if demanded load is the opposite.
// Check the switch back to standalone mode with no boost field as well.
for(const id of [1,3,5]){
 const drive=new Motor(rate);
 drive.set(id,5000,1,1,false,false,0,7100);
 for(let i=0;i<48;i++)render(drive);
 assert.equal(drive.a.spool,0);
 drive.set(id,5000,.3,1,false,false,.84,7100);
 for(let i=0;i<5;i++)render(drive);
 assert(Math.abs(drive.a.spool-.84)<.004);
 drive.set(id,5000,0,0,false,true,.23,7100);
 for(let i=0;i<5;i++)render(drive);
 assert(Math.abs(drive.a.spool-.23)<.004&&drive.a.release>.3);
 drive.set(id,5000,1,1,false,false);
 for(let i=0;i<220;i++)render(drive);
 assert(drive.a.spool>.7)
}
console.log('All three turbo models follow the supplied boost state within 0.4 percentage points after 13.3 ms.');
// Local throughput only. Exclude analysis and control scheduling from this figure.
let cpu=0,wall=0;
for(let id=0;id<names.length;id++){
 dsp.set(id,6200,.95,1,false,false);
 for(let i=0;i<80;i++)render(dsp);
 const before=process.cpuUsage(),start=performance.now();
 for(let i=0;i<rate;i+=block)dsp.render(tail,inlet);
 wall+=performance.now()-start;
 const used=process.cpuUsage(before);cpu+=used.user+used.system
}
console.log('Render only, ms per second of signal. CPU',(cpu/1000/names.length).toFixed(2),'elapsed',(wall/names.length).toFixed(2));
console.log('PASS. Seven distinct profiles, firing orders, live changes, rev sweep, lift, shifts and limiter inputs.');
