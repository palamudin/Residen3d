// node corner35.cjs Crash-Roulette.html [other.html ...] [--all] [--hard] [--gas=0.5] [--surface=0] [--matched]
// Repeatable controller inputs on two stage bends. Run only on trusted builds.
const fs=require('node:fs'),assert=require('node:assert/strict'),h=1/120,deg=180/Math.PI;
function bind(path){
 const html=fs.readFileSync(path,'utf8');
 const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
 const rr=html.slice(html.indexOf('const rrStandard=race;'));
 const ctx={peakRivals:[]};
 const core=new Function('globalThis',src+'\n'+rr.slice(rr.indexOf('const spec='),rr.indexOf(' const packs='))+'\nreturn {Car:globalThis.Car,road,coating,clearRuts,roadWater,roads,spec,roadSet}')(ctx);
 core.clearRuts();return core
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function run(core,surf,kit,{start=940,dir=-1,gas=1,kmh=100,slip=12,stick=.56,hold=96,exit=54}={}){
 const {Car,road,coating,roadWater,roadSet,spec}=core,[mode,g]=roadSet[surf];
 coating.set(mode);coating.clear(true);roadWater.clear();roadWater.replay28();road.resetObstacles?.();
 const c=new Car();c.reset(start);c.rrKit=kit;[c.tyreChoice,c.suspensionChoice,c.engine,c.box]=spec[kit];
 for(const w of c.wheels)w.x=Math.sign(w.x)*(kit===3?.85:.791);
 c.speed=kmh/3.6;c.longSpeed=c.speed*Math.cos(slip/deg);
 c.yaw=c.slide=dir*slip/deg;c.vLat=-c.speed*Math.sin(c.yaw);c.yawRate=.22*dir;
 c.x=-.4*dir;c.settle(g);c.gear=3;c.throttle=.1;c.rigid=new Car.Body(c);
 const entry=road(c.s).heading;
 let peakSlip=0,peakOffset=0,turn=0,prev=entry,spin=0,apex=0,peakYaw=0,slipQuarter=0,offset=0,peakRoll=0,liftTicks=0,hit=0;
 for(let i=0;i<hold+exit;i++){
  c.step(h,{throttle:gas,auto:true,steer:i<hold?dir*stick:0},road,g,true);
  const v=c.rigid.v,angle=road(c.s).heading+Math.atan2(v[0],v[2]);
  turn+=dir*wrap(angle-prev)*deg;prev=angle;
  if(i===hold-1)apex=turn;
  if(i===29)slipQuarter=Math.abs(c.slide)*deg;
  peakSlip=Math.max(peakSlip,Math.abs(c.slide)*deg);
  peakOffset=Math.max(peakOffset,Math.abs(c.x));
  peakYaw=Math.max(peakYaw,Math.abs(c.yawRate)*deg);
  if(c.speed<0||peakSlip>75)spin=1;
  peakRoll=Math.max(peakRoll,Math.abs(c.roll+c.tumbleRoll)*deg);
  if(c.grounded<3)liftTicks++;
  if(c.damage||c.off||c.wrecked||c.crashing)hit=1;
  offset=-c.x*dir;
 }
 assert(Number.isFinite(turn+c.speed+peakOffset+peakSlip));
 return {apex,turn,kmh:3.6*c.speed,slipQuarter,peakSlip,endSlip:Math.abs(c.slide)*deg,offset,peakOffset,peakYaw,spin,hit,peakRoll,liftMs:1000*liftTicks*h}
}
// Initial velocity is tangent to the road, chassis already yawed into a slide.
// Left and right bends are measured independently. Positive offset is wide.
// Angles are in degrees, speed in km/h and offset in metres. Summary = average
// of both directions, with spin/hit as fractions. Hit includes rollovers and
// other crashes. liftMs counts milliseconds on two or fewer contacts.
const gas=Number(process.argv.find(s=>s.startsWith('--gas='))?.slice(6)??1);
assert(gas>=0&&gas<=1);
const selected=Number(process.argv.find(s=>s.startsWith('--surface='))?.slice(10)??-1);
assert(Number.isInteger(selected)&&selected>=-1&&selected<=5);
const extra=process.argv.includes('--hard')?{slip:20,kmh:112,stick:.82,hold:80,exit:40}:{};
const bends=[{start:1700,dir:-1},{start:1440,dir:1}];
for(const path of process.argv.slice(2).filter(p=>!p.startsWith('--'))){
 const core=bind(path);
 console.log(path);let header=true;
 for(let surf=0;surf<6;surf++){
  if(selected>=0&&surf!==selected)continue;
  const kits=[surf,core.roads.map((_,k)=>k).sort((a,b)=>core.Car.affinity(a,surf)-core.Car.affinity(b,surf))[0]];
  if(process.argv.includes('--matched'))kits.pop();
  for(const kit of kits){
   const rows=bends.map(b=>run(core,surf,kit,{...b,...extra,gas}));
   if(header){console.log('surface kit',Object.keys(rows[0]).join(' '));header=false}
   if(process.argv.includes('--all'))console.log(core.roads[surf],kit,rows.map(row=>Object.values(row).map(v=>v.toFixed(1)).join(' ')).join('\n'));
   else console.log(core.roads[surf],kit,...Object.keys(rows[0]).map(k=>(rows.reduce((a,r)=>a+r[k],0)/rows.length).toFixed(1)));
  }
 }
}
