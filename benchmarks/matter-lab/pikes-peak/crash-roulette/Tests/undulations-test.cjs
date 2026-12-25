// Exercise the drive surface, with the stored profile enabled and zeroed.
// The station interval isolates the approach to Cog Cut on a straight fixture.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,road,coating,profileAt,roadSurface,roadProfiles}=new Function('globalThis',sim+
 ';return {Car:globalThis.Car,road,coating,roadSurface,profileAt,roadProfiles}')({});
const p=roadProfiles(),saved=p.slice();
A.equal(p.length,20200*3);
const rms=a=>Math.sqrt(a.reduce((s,t)=>s+t*t,0)/a.length);
function inspect(g,lo,hi){
 const h=[],slope=[];
 let worst=0;
 for(let j=0;j<12*(hi-lo);j++){
  const s=lo+j/12,y=profileAt(s,0,g);
  h.push(y);slope.push(12*(profileAt(s+1/12,0,g)-y));
  worst=Math.max(worst,Math.abs(y));
  if(j%12===0){
   // The coarse mesh and the fine ribbon must agree on the one-metre anchors.
   const offset=(s+24)*3;
   A(Math.abs(y-p[offset+Number(g)])<1e-9);
   const l=profileAt(s,-1,g),r=profileAt(s,1,g);
   A(Math.abs(r-l-2*p[offset+2])<1e-8);
   for(const x of [-6.6,-5.95,-5.1,5.1,5.95,6.6])A.equal(profileAt(s,x,g),0);
   if(s%17===0)for(const x of [-4,-.8,.8,4]){
    const eps=.0001;
    const m=profileAt(s,x,g);
    const err=Math.abs(profileAt(s-eps,x,g)+profileAt(s+eps,x,g)-2*m)/eps;
    A(err<.00002,'slope discontinuity at '+s)
   }
  }
 }
 const roughness=rms(h),grade=rms(slope);
 A(worst<.075&&roughness>.003&&grade<.009);
 console.log(g?'Gravel':'Tarmac',lo,hi,'m, RMS height mm',(+roughness*1e3).toFixed(2),'RMS grade %',(grade*100).toFixed(3),'max absolute mm',(worst*1000).toFixed(2));
 return {roughness,grade}
}
const low=inspect(false,0,16769),high=inspect(false,17460,19613),cog=inspect(false,19350,19613);
const base=inspect(true,0,16769),upper=inspect(true,17460,19613);
A(high.roughness>low.roughness*1.3&&high.grade>low.grade*1.5);
A(cog.grade>high.grade&&base.grade>low.grade&&upper.grade>base.grade);
for(const g of [false,true])for(const s of [126.125,1568.25,17650.42,19460.25,19524.95,19987.25]){
 const xs=[-5.1,-3.3,.33,2.8,4.9],h=xs.map(x=>roadSurface(s,x,g).height);
 p.fill(0);
 const delta=xs.map((x,i)=>h[i]-roadSurface(s,x,g).height);
 p.set(saved);
 xs.forEach((x,i)=>A(Math.abs(delta[i]-profileAt(s,x,g))<1e-9))
}
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
function drive(g,v,flat){
 if(flat)p.fill(0);else p.set(saved);
 const c=new Car();c.reset(19416);c.speed=v;c.gear=5;c.settle(g);
 const input={steer:0,throttle:.23,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
 const initial=c.heave;
 let heave=0,slow=Infinity,fast=0;
 for(let i=0;i<1024&&c.s<19606;i++){
  c.step(1/120,input,straight,g);
  A(!c.wrecked&&!c.crashing&&c.grounded===4&&Number.isFinite(c.heave+c.speed));
  heave=Math.max(heave,Math.abs(c.heave-initial));
  for(const w of c.wheels){slow=Math.min(slow,w.load);fast=Math.max(fast,w.load)}
 }
 A(c.s>=19606&&slow>0);
 return {mm:heave*1000,spread:fast-slow}
}
coating.set(0);
for(const g of [false,true])for(const v of [24,36,52]){
 const control=drive(g,v,true),live=drive(g,v,false);
 console.log(g?'Gravel':'Tarmac',v,'m/s start. Peak heave change with / without profile, mm',live.mm.toFixed(2),control.mm.toFixed(2),'wheel load range, N',Math.round(live.spread),Math.round(control.spread));
 A(live.mm>control.mm+14&&live.mm<110&&live.spread>control.spread+200)
}
A.deepEqual(p,saved);
console.log('PASS. Profile reaches actual contacts, continuous crossfall and grade, quiet apron and sustained support through the upper rough band.');
