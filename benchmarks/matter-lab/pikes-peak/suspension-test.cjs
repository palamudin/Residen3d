// Run with node suspension-test.cjs. Isolate steering and suspension from
// rail strikes on a wide pad, then repeat with the course's surface sampler.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=n=>fs.readFileSync(path.join(__dirname,'source',n+'.js'),'utf8');
const code=['route','dem','table','world','frame','structure','physics'].map(source).join('\n');
const {Car,clearRuts}=new Function(code+';return {Car,clearRuts}')();
clearRuts();
const dt=1/120;
const pad=Object.assign(()=>({width:2000,grade:0,curvature:0,bank:0}),{lengthMeters:20000});
function uniform(){
 this.grip=this.frontGrip=this.rearGrip=1;
 // Cancel the highway crown in the patch height on the flat pad.
 for(const w of this.wheels)w.h=.012*Math.abs(this.x)
}
function launch(kmh,gravel,dir,program,sampled){
 const c=new Car();c.reset(5500);c.speed=kmh/3.6;
 c.gear=[0,18,30,41,52,63,74].findIndex(v=>v>=c.speed);
 if(!sampled)c.sampleRoad=uniform;
 let roll=0,g=0,minWheels=4;
 for(let i=0;i<340;i++){
   const input=program(i);
   c.step(dt,{...input,steer:dir*input.steer},pad,gravel);
   // Measure the integrated body basis directly, including any crash phase.
   const [right,up]=c.rigid.basis;
   roll=Math.max(roll,Math.abs(Math.atan2(-right[1],up[1]))*180/Math.PI);
   minWheels=Math.min(minWheels,c.grounded);
   g=Math.max(g,Math.abs(c.ay)/9.81)
 }
 assert.equal(c.chassisJ,0);
 assert(roll>.25&&roll<3.5,'Expected body roll below 3.5 degrees, got '+roll);
 assert(minWheels>=3,'Lost an entire side or axle');
 return {roll,g,minWheels}
}
const programs={
 step:i=>({steer:i<200?1:0,throttle:.2}),
 fishhook:i=>({steer:i<65?1:i<160?-1:i<240?1:0,throttle:.12}),
 trail:i=>({steer:i<150?1:0,brake:i<60?.7:0,throttle:i>=60?.6:0}),
 flick:i=>({steer:i<60?1:i<120?-1:0,throttle:i<50?.55:1,handbrake:i>=52&&i<80})
};
for(const sampled of [false,true])for(const gravel of [false,true]){
 let roll=0,count=0;
 for(const [name,program] of Object.entries(programs)){
  for(const kmh of [45,72,90,120,160,200,240])for(const dir of [1,-1]){
   const test=launch(kmh,gravel,dir,program,sampled);
   roll=Math.max(roll,test.roll);count++;
   if(!sampled&&name==='step'){
    assert.equal(test.minWheels,4,'Flat steady corner should retain four contacts');
    if(kmh===72){
     assert(test.g>(gravel?.7:1),'Check that grip was retained');
     if(dir===1)console.log(gravel?'Gravel':'Tarmac','72 km/h step',test.roll.toFixed(2)+' deg',test.g.toFixed(2)+'g')
    }
   }
  }
 }
 console.log(sampled?'Road texture and crown':'Flat pad',gravel?'gravel':'tarmac',count,'runs, peak',roll.toFixed(2)+' deg')
}
// A 10 mm heave step measures both wheel rates without winding up the bars.
// Then a 10 mm one-sided front bump transfers 137 N between the two fronts.
{
 const c=new Car();c.reset(5500);c.sampleRoad=uniform;
 c.step(dt,{},pad,false);
 const staticLoad=1300*9.81/4;
 c.rigid.y-=.01;
 c.step(dt,{},pad,false);
 const check=expected=>expected.forEach((n,i)=>assert(Math.abs(c.wheels[i].load-staticLoad-n)<.01));
 check([700,700,680,680]);
 c.reset(5500);c.step(dt,{},pad,false);c.wheels[0].h+=.01;
 c.step(dt,{},pad,false);
 check([837,-137,0,0])
}
console.log('Wheel rates, anti-roll transfer and steering stress tests passed.');
