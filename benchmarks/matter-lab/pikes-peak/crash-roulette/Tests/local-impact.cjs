// Node 24. Run against a trusted standalone page, optionally with --measure
// for an older build. All impact responses come from the packed game.
'use strict';
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const dt=1/120;
function world(game){
 const h=fs.readFileSync(game,'utf8');
 const section=(a,b,i=h.indexOf(a))=>{const j=h.indexOf(b,i);A(i>=0&&j>i,a);return h.slice(i,j)};
 const sim=section('const ROUTE_NOTE =','// The demo only commands pedals',h.lastIndexOf('const ROUTE_NOTE ='));
 const camera=section('const crashViews=','function wakeScissor(');
 const repair=section('const rrBays=','function rrSectors(');
 const service=section(' function collect(d,from)',' function step(cmd){');
 const pit=h.match(/const pit=(\[\{s:1048,.*?\]);/)[1];
 // No pickups or HUD in this isolated test of the real service gate.
 return new Function('globalThis',sim+';const Car=globalThis.Car;'+camera+repair+
  ';const pit='+pit+';const items=[];function signal(){};'+service+
  ';return {Car,road,rig:VIREK_RIG,rrRemember,collect,pit}')({})
}
// Use the actual road slope and physics, with one straight, mature trunk
// from the Lite tree grid planted in the lane for a repeatable impact.
const cases={centre:0,left:-.76,right:.76,brush:-1.02,angle:-.76,clear:-1.4};
function plant(Car,road,name,options={}){
 const {s=1036,x=2.98,offset=cases[name],yaw=name==='angle'?.31:0,speed=120,ticks=17,height=16,course=0,spin=0}=options;
 const c=new Car(),lane=road(s),u=x+offset,base=lane.p.map((a,j)=>a+u*lane.right[j]);
 road.resetObstacles();
 road.bindTrees([{buf:new Float32Array([...base,height,.5,.1,0,.5])}],true);
 c.reset(s-3.4);c.x=x;c.speed=c.longSpeed=speed/3.6;c.gear=4;c.course=course;c.yaw=yaw;c.yawRate=spin;
 c.settle(false);c.rigid=new Car.Body(c);
 const hits=[],original=c.dent;
 c.dent=function(p,work,n,...rest){
  hits.push({p:p.slice(),work,n:n.slice(),kind:this.hitKind});
  return original.call(this,p,work,n,...rest)
 };
 for(let i=0;i<ticks;i++)c.step(dt,{},road,false);
 delete c.dent;
 if(c.structure.dirty)c.structure.flush();
 return {car:c,hits}
}
module.exports={plant,world};
function opponent({Car,road},offset){
 road.resetObstacles();road.bindTrees([],true);
 const a=new Car(),b=new Car();
 for(const [c,dir] of [[a,1],[b,-1]]){
  c.reset(1036-dir*3.4,dir);c.netId=dir===1?1:2;c.x=c===a?0:offset;
  c.speed=c.longSpeed=120/3.6;c.gear=4;c.settle(false);c.rigid=new Car.Body(c);
 }
 for(let i=0;i<18;i++){
  for(const c of [a,b])c.step(dt,{},road,false);
  Car.pair([a,b],i,()=>{},road)
 }
 A(a.chassisJ>0&&b.chassisJ>0);
 return a
}
function driveToService({Car,road,rrRemember,collect,pit},brakeLimit=1){
 // 120 km/h with lateral slip and yaw towards the tree. The stem clips
 // the left front wheel opening. No recovery, position or velocity edits.
 const {car:c,hits}=plant(Car,road,'left',{s:1012,x:3.45,offset:-1.98,yaw:.1,course:-.35,spin:-1,ticks:14});
 const d={c,repaired:0},free=rrRemember(d);
 A.equal(hits[0].kind,'tree');A.equal(c.hubMask,1);
 A(c.wheels[0].lost&&c.wheels[0].load===0);
 const start=c.s;
 let arrived,throttleTicks=0;
 for(let tick=0;tick<1200&&d.repaired<1;tick++){
  const from=c.s,v=c.longSpeed;
  const aim=Math.atan((pit[0].x-c.x)/Math.max(4,c.speed*.8));
  const demand=((aim-c.course)*1.7-.31*c.yawRate+.3*(aim-c.yaw))*(brakeLimit<1?1.2:1);
  const steer=Math.max(-1,Math.min(1,demand));
  const throttle=Math.max(0,Math.min(.8,(10-v)/3)),brake=Math.max(0,Math.min(brakeLimit,(v-10)/4));
  c.step(dt,{auto:true,steer,throttle,brake},road,false);
  if(!arrived){
   A.equal(c.hubMask,1);A.equal(c.wheels[0].load,0);
   if(c.throttle>.05)throttleTicks++;
  }
  collect(d,from);
  if(d.pitting&&!arrived)arrived={s:c.s,kph:c.longSpeed*3.6};
  A(!c.off&&!c.wrecked&&Number.isFinite(c.s+c.speed));
 }
 free();
 A(arrived&&arrived.s-start>20&&arrived.kph<60);
 if(brakeLimit===1)A(throttleTicks>10);
 A.equal(d.repaired,1);A.equal(c.hubMask,0);A.equal(c.damage,0);A.equal(c.chassisJ,0);
 A(c.grounded===4&&c.wheels.every(w=>!w.lost&&w.load>0&&w.shaft===1&&w.hubDamage===0));
 A(c.structure.delta.every(v=>v===0));
 console.log('Rolling service, brake limit',brakeLimit,'front left lost,', (arrived.s-start).toFixed(1),'m to pit entry at',arrived.s.toFixed(1),'m,',arrived.kph.toFixed(1),'km/h. Four loaded tyres and intact cage at',c.s.toFixed(1),'m.');
}
function main(game,measure){
 const w=world(game),{Car,road,rig}=w;
 const result={};
 // Symmetric front rail endpoints on the authored Virek cage.
 A(rig.rest[294]<-.47&&rig.rest[18]>.47);
 const capture=(name,c)=>{
  const mag=i=>Math.hypot(...c.structure.delta.slice(i*3,i*3+3));
  const wing=side=>Math.max(...Array.from(rig.id,(v,i)=>rig.groups[v]==='front_wing_'+side?mag(i):0));
  const [left,right,fl,fr]=[mag(98),mag(6),wing('L'),wing('R')];
  A(c.structure.delta.every(Number.isFinite));
  result[name]={left,right,fl,fr,mask:c.hubMask,tyres:c.wheels.map(w=>w.pressure),exit:Math.abs(c.speed)};
  console.log(name.padEnd(14),Math.round(c.chassisJ/1000),...[left,right,fl,fr].map(v=>Math.round(v*1000)),c.hubMask||0)
 };
 console.log('120 km/h initial speeds. Test / work kJ / rail L R mm / peak wing L R mm / lost wheel bits');
 for(const n of Object.keys(cases)){
  const {car,hits}=plant(Car,road,n);
  if(n==='clear')A.equal(hits.length,0);
  else A.equal(hits[0].kind,'tree');
  capture(n,car)
 }
 capture('full car',opponent(w,0));
 capture('offset car',opponent(w,-1.30));
 if(measure)return;
 const {left:L,right:R,centre:C,brush:B,angle:G,clear:M,'full car':F,'offset car':O}=result;
 for(const n of [C,F])A(n.left>.65&&n.right>.65&&Math.abs(n.left-n.right)<.08&&n.mask===3);
 for(const n of [L,O,B])A(n.mask===1&&n.left>.22&&n.right<n.left*.30&&n.fr<n.fl*.37&&n.tyres[1]>220);
 A(R.mask===2&&R.right>.55&&R.left<R.right*.30&&R.fl<R.fr*.37&&R.tyres[0]>220);
 A(Math.abs(L.left-R.right)<.05&&Math.abs(L.right-R.left)<.05);
 A(B.exit>L.exit&&B.left<L.left&&G.exit>L.exit&&G.left<L.left*.5);
 A(M.left===0&&M.right===0&&M.fl===0&&M.fr===0);
 driveToService(w);driveToService(w,.8);
 console.log('PASS. Partial overlap, mirror, glancing contact, full width, clearance and three-wheel recovery.');
}
if(require.main===module)main(process.argv[2]||path.resolve(__dirname,'../Pikes-Peak-Residen3d.html'),process.argv.includes('--measure'));
