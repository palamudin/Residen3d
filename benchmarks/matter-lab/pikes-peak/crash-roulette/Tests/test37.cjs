// Regression for wheel, spring and body response. Run against trusted builds only.
// node test37.cjs Crash-Roulette.html [other.html ...] [--kit=1] [--json]
// Each kit is held across every surface. Default 1 = Rally. Sleet, snow and
// sealed mud cover the underlying player even where they have no RR pickup.
// Speeds in km/h, distances in m unless marked MM, accelerations in m/s².
// Wheel values are the RMS of four time standard deviations. Load in N.
// Body and eye heights are standard deviations relative to the stage.
// Head height is relative to the cabin, pitch/roll are body RMS rates (°/s).
// bedMM is the filtered support height SD, sinkMM mean compression of the
// material, hubV the RMS vertical support velocity in m/s if instrumented.
// az = vertical acceleration RMS, az2 = same measurement on a second pass
// through the first vehicle's tracks. Lift counts ticks below four contacts.
// Brake = speed lost during one second of braking on a fresh surface.
// Yaw = final body yaw relative to course in degrees following a 0.7 s
// steering step. Every braking and steering run starts on an unmarked road.
// Wave times use simulation ticks, with the front dispatched at tick zero.
// Strike tests use a fixed local damage event and continue for 90 ticks.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const h=1/120,deg=180/Math.PI;
function bind(path){
 const html=fs.readFileSync(path,'utf8');
 const i=html.lastIndexOf('const ROUTE_NOTE ='),j=html.indexOf('// The demo only commands pedals');
 const rr=html.indexOf('const rrStandard=race;'),k=html.indexOf('const spec=',rr),l=html.indexOf(' const packs=',k);
 assert(i>0&&j>i&&rr>j&&k>rr&&l>k,'review extraction markers');
 const wi=html.indexOf('const keys22=roadSet.map',l),we=html.indexOf('let tiles,director,net,',wi);
 assert(wi>l&&we>wi,'review wave sync extraction');
 const cam=html.indexOf('function drivingLens(mode,speed)'),ce=html.indexOf('function wakeScissor(',cam);
 assert(cam>j&&ce>cam,'review seat extraction');
 const script=html.slice(cam,ce)+'\n'+html.slice(i,j)+'\n'+html.slice(k,l)+'\nconst r={};\n'+html.slice(wi,we);
 const core=new Function('globalThis',script+'\nreturn {Car:globalThis.Car,rig,seat:typeof seatStep37==="function"?seatStep37:null,r,keys22,road,coating,roadWater,spec,imprint,canImprint22,clearRuts,at,buildGrit}')({peakRivals:[]});
 core.buildGrit();return core;
}
const surfaces=[['dry',0,0],['rain',1,0],['gravel',0,1],['sealedMud',4,0],['mud',4,1],['snow',3,0],['deep',5,0],['ice',6,0],['sleet',2,0]];
// A straight section of the real course, open clutch and centred rack. No
// forced speed or pose rewrites. Monitor lateral drift and discard run-in.
const start=1268,end=start+42,runIn=10,across=1.4;
const kit=Number(process.argv.find(arg=>arg.startsWith('--kit='))?.slice(6)??1);
assert(Number.isInteger(kit)&&kit>=0&&kit<6);
const coast={auto:false,clutch:true,steer:0,pilot:true,wheelAngle:0};
function clean(core,key){
 const {road,coating,clearRuts,roadWater}=core;
 clearRuts();coating.setWave22(null,0);coating.swap();coating.set(key>>1);
 roadWater.clear();roadWater.replay28();road.resetObstacles?.();
}
function place(core,key,speed){
 const {Car,spec}=core;
 const c=new Car();c.reset(start);c.x=across;c.localKey22=key;
 c.rrKit=kit;[c.tyreChoice,c.suspensionChoice,c.engine,c.box]=spec[kit];
 for(const w of c.wheels)w.x=Math.sign(w.x)*(kit===3?.85:.791);
 c.gear=3;c.speed=c.longSpeed=speed/3.6;c.settle(!!(key&1));c.refit();
 c.rigid=new Car.Body(c);return c;
}
function drive(core,c,cmd,damaged=false){
 const {road,coating,imprint,canImprint22}=core,g=!!(c.localKey22&1);
 c.step(h,cmd,road,g,true);
 coating.tick(h);coating.mark(c,g);
 if(canImprint22(c,g)&&c.grounded)imprint(c,h,g);
 core.seat?.(c,h);
 assert(!c.crashing&&!c.off&&(damaged||!c.damage)&&!c.wrecked,'unexpected impact');
 assert(Number.isFinite(c.speed+c.roll+c.pitch+c.heave+c.s+c.x),'nonfinite pose');
 for(const w of c.wheels)assert(Number.isFinite(w.load+w.compression+w.road+w.travel)&&w.load>=0&&w.load<=20000);
}
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const rms=a=>Math.sqrt(mean(a.map(v=>v*v)));
const sigma=a=>{const m=mean(a);return rms(a.map(v=>v-m))};
function traverse(core,key,speed){
 const c=place(core,key,speed);
 const wheels=c.wheels.map(()=>({road:[],spring:[],load:[],travel:[],bed:[],hub:[],sink:[]})),az=[],pitch=[],roll=[],body=[];
 const head=[],eye=[],cam={mode:7};
 let x=0,lift=0,n=0;
 while(c.s<end){
  const vz=c.rigid.v[1],p=c.pitch,r=c.roll;
  drive(core,c,coast);
  assert(++n<800,'stalled');
  if(c.s<start+runIn)continue;
  az.push((c.rigid.v[1]-vz)/h);body.push(c.heave);
  const v=core.rig(c,cam,!!(key&1),n*h);
  eye.push(v.eye[1]-v.base[1]);
  head.push(v.y.reduce((d,b,i)=>d+b*(v.eye[i]-v.p[i]),0));
  pitch.push((c.pitch-p)*deg/h);roll.push((c.roll-r)*deg/h);
  for(let i=0;i<4;i++){
   const w=c.wheels[i],out=wheels[i];
   out.travel.push(w.travel*1000);out.road.push(w.road*1000);out.spring.push(w.compression*1000);out.load.push(w.load);
   if('bed37' in w){
    assert(Number.isFinite(w.bed37)&&Number.isFinite(w.hubV37)&&Number.isFinite(w.sink37),'invalid wheel support');
    out.bed.push(w.bed37*1000);out.hub.push(w.hubV37);out.sink.push(w.sink37*1000);
   }
  }
  x=Math.max(x,Math.abs(c.x-across));if(c.grounded<4)lift++;
 }
 const wrms=k=>rms(wheels.map(w=>sigma(w[k])));
 assert(x<.2,'line drift >20 cm');
 const row={roadMM:wrms('road'),travelMM:wrms('travel'),springMM:wrms('spring'),loadN:wrms('load'),
  bodyMM:1000*sigma(body),eyeMM:1000*sigma(eye),headMM:1000*sigma(head),
  az:rms(az),peakAZ:Math.max(...az.map(Math.abs)),pitch:rms(pitch),roll:rms(roll),coastLoss:speed-3.6*c.speed,x,lift};
 if(wheels[0].bed.length){
  row.bedMM=wrms('bed');row.hubV=rms(wheels.map(w=>rms(w.hub)));row.sinkMM=mean(wheels.map(w=>mean(w.sink)));
 }
 assert(Object.values(row).every(Number.isFinite),'invalid motion');
 return row;
}
// Check for vibration generated with zero input after an initial 2 s settle.
function stationary(core,key){
 clean(core,key);
 const c=place(core,key,0),heave=[],cmd={...coast,brake:1};
 for(let i=0;i<360;i++){
  drive(core,c,cmd);
  if(i>=240)heave.push(c.heave);
 }
 assert(sigma(heave)<.0001,'more than 0.1 mm RMS motion while parked');
}
function brake(core,key,speed){
 clean(core,key);
 const c=place(core,key,speed);
 const cmd={...coast,brake:1};for(let i=0;i<120;i++)drive(core,c,cmd);
 return speed-3.6*c.speed;
}
function steer(core,key,speed){
 clean(core,key);
 const c=place(core,key,speed),cmd={...coast,wheelAngle:.08};
 for(let i=0;i<120;i++)drive(core,c,i<36?coast:cmd);
 assert(Number.isFinite(c.yaw),'invalid steer response');
 return c.yaw*deg;
}
// Use the actual tree-strike damage solver without a collision impulse, so
// the wheel geometry and remaining supports are the independent variables.
function strike(core,name,key,joules){
 clean(core,key);
 const speed=64,c=place(core,key,speed),w=c.wheels[0];
 for(let i=0;i<45;i++)drive(core,c,coast);
 c.hitKind='tree';c.dent([w.x,-.2,w.z],joules,[1,0,0]);
 const detached=joules===66000;
 assert(w.hubDamage>0&&w.lost===detached,'strike missed front left');
 let minGround=4,peakLoad=0,peakAZ=0,minMM=Infinity,maxMM=-Infinity,openTicks=0;
 for(let i=0;i<90;i++){
  const v=c.rigid.v[1];
  drive(core,c,coast,true);
  assert(w.contact?.active,'missing damaged contact');
  if(detached)assert(w.lost&&w.contact.type==='lost'&&!w.contact.reach,'lost wheel regained contact');
  for(const p of c.wheels)if(p.lost||p.contact?.reach===false){
   assert(p.load===0&&p.watts===0,'absent tyre carrying force');
  }
  if(w.load===0)openTicks++;
  minGround=Math.min(minGround,c.grounded);peakLoad=Math.max(peakLoad,...c.wheels.map(p=>p.load));
  minMM=Math.min(minMM,w.travel*1000);maxMM=Math.max(maxMM,w.travel*1000);
  peakAZ=Math.max(peakAZ,Math.abs((c.rigid.v[1]-v)/h));
 }
 assert(detached||openTicks<90,'bent wheel never reached ground');
 return {name,speed,joules,openTicks,minGround,minMM,maxMM,peakLoad,peakAZ};
}
// An approaching pickup wave driven by the game's real per-tyre checks.
// A front starts 13 m up the road, and cuts diagonally across the axle.
function wave(core,from,to,speed){
 const {coating,road,at,keys22,r}=core,key=keys22[to],old=keys22[from];
 clean(core,old);
 const c=place(core,old,speed);
 for(let i=0;i<45;i++)drive(core,c,coast);
 const p=at(road(c.s+13),across-3).map(Math.fround);
 Object.assign(r,{time:0,surface:to,wave22:{p,start:0,key,old,live35:true},drivers:[{c}]});
 coating.set(key>>1);
 let first=-1,last=-1,split=0,maxAZ=0,peakLoad=0,loss=0,minGround=4,streak=0,maxStreak=0;
 for(let i=0;i<120;i++){
  r.time=i*h;r.sync22();
  const before=c.rigid.v[1];drive(core,c,coast);
  const n=c.wheels.filter(w=>w.waveKey22===key).length;
  if(n&&first<0)first=i;
  if(n&&n<4)split++;
  if(n===4&&last<0)last=i;
  assert(!i?n===0:last<0||n===4,'incorrect front propagation');
  maxAZ=Math.max(maxAZ,Math.abs(c.rigid.v[1]-before)/h);
  peakLoad=Math.max(peakLoad,...c.wheels.map(w=>w.load));
  minGround=Math.min(minGround,c.grounded);
  if(c.grounded<4){loss++;maxStreak=Math.max(maxStreak,++streak)}
  else streak=0;
 }
 assert(first>0&&split>0&&last>first,'missing a mixed axle or final surface');
 const name=k=>surfaces.find(([s,m,g])=>m*2+g===k)[0];
 return {from:name(old),to:name(key),speed,first,last,split,maxAZ,peakLoad,loss,minGround,maxStreak};
}
function run(path){
 const core=bind(path);
 const coastRuns=[],waves=[],strikes=[];
 for(const speed of [64,104]){
  for(const [name,m,g] of surfaces){
   const key=m*2+g;
   if(speed===64)stationary(core,key);
   clean(core,key);
   const result=traverse(core,key,speed),repeat=traverse(core,key,speed);
   const lost=brake(core,key,speed);
   assert(lost>0&&lost<=speed,'invalid braking response');
   coastRuns.push({name,speed,...result,az2:repeat.az,brake:lost,yaw:steer(core,key,speed)});
  }
  for(const [from,to] of [[0,4],[4,0],[0,3],[3,2]])waves.push(wave(core,from,to,speed));
 }
 for(const [name,m,g] of surfaces)if(['dry','gravel','mud','deep'].includes(name)){
  for(const joules of [8500,66000])strikes.push(strike(core,name,m*2+g,joules));
 }
 return {path,kit,coastRuns,waves,strikes};
}
const files=process.argv.slice(2).filter(s=>!s.startsWith('--'));
assert(files.length,'Pass at least one trusted standalone HTML');
const reports=files.map(run);
if(process.argv.includes('--json'))console.log(JSON.stringify(reports,null,2));
else for(const {path,kit,coastRuns,waves,strikes} of reports){
 console.log(path,'kit',kit);
 for(const rows of [coastRuns,waves,strikes]){
  console.log(Object.keys(rows[0]).join('\t'));
  for(const row of rows)console.log(Object.values(row).map(v=>typeof v==='number'?+v.toFixed(3):v).join('\t'));
 }
}
