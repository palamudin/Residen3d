// Usage: node grip33.cjs arcade.html [original-R32.html]. Run only trusted builds.
const fs=require('node:fs'),assert=require('node:assert/strict');
const h=1/120;
function bind(path){
 const html=fs.readFileSync(path,'utf8');
 const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
 const rr=html.slice(html.indexOf('const rrStandard=race;'));
 const ctx={peakRivals:[]};
 return new Function('globalThis',src+'\n'+rr.slice(rr.indexOf('const spec='),rr.indexOf(' const packs='))+'\nreturn {Car:globalThis.Car,road,coating,clearRuts,roadWater,roads,spec,roadSet}')(ctx);
}
function single(core,{surf=0,kit=surf,start=1500,v=13,side=0,boost=true,gas=1,gear=2,flags={},ticks=1,angle=0,lift=0,solo=false,shaft=1}={}){
 const {Car,road,coating,clearRuts,roadWater,roadSet,spec}=core,[mode,g]=roadSet[surf];
 coating.set(mode);clearRuts();coating.clear(true);roadWater.clear();roadWater.replay28();
 const c=new Car();c.reset(start);
 if(!solo){c.rrKit=kit;[c.tyreChoice,c.suspensionChoice,c.engine,c.box]=spec[kit];}
 c.settle(g);c.gear=gear;c.throttle=gas;c.speed=v;c.longSpeed=v;c.rigid=new Car.Body(c);
 c.rigid.v=[side,0,v];c.rigid.y+=lift;
 for(const w of c.wheels){w.shaft=shaft}
 c.steer=angle;
 for(let i=0;i<ticks;i++)c.step(h,{throttle:gas,auto:false,pilot:true,wheelAngle:angle,...flags},road,g,boost);
 return c
}
const newCore=bind(process.argv[2]),oldCore=bind(process.argv[3]||process.argv[2]);
const state=c=>[c.s,c.x,c.speed,c.yaw,c.yawRate,...c.rigid.v,c.driveN,c.grounded,c.slip,c.gear,c.ax,c.ay,...c.wheels.flatMap(w=>[w.load,w.slip,w.kappa,w.spin])];
const compare=(args)=>{
 const arc=single(newCore,args),ref=single(oldCore,{...args,boost:false});
 assert.deepEqual(state(arc),state(ref),JSON.stringify(args));return arc;
};
for(const surf of [0,1,2,3,4,5]){
 for(const gear of [1,2,3]){
  let last=-Infinity;
  const decel=[];
  for(const gas of [0,.25,.5,.75,1]){
   const args={surf,gear,gas,side:2};
   const a=single(newCore,args),r=single(oldCore,{...args,boost:false});
   const x=(2-a.rigid.v[0])/h;
   assert.equal(a.grounded,4);
   assert(x>last,JSON.stringify({surf,gear,gas,x,last}));
   if(gas>0)assert(x>(2-r.rigid.v[0])/h);
   assert.equal(a.driveN,r.driveN);
   last=x;decel.push(x.toFixed(2));
  }
  if(gear===2)console.log(newCore.roads[surf],decel.join(' '),'m/s²');
 }
 for(const mode of [{boost:false},{solo:true}])compare({surf,ticks:42,angle:.06,gas:.73,...mode});
 const args={surf,angle:.073,side:1};
 for(const mode of [{lift:1.25},{shaft:0},{gear:0},{gear:-1,v:-5},{flags:{clutch:true}},{flags:{handbrake:true}},{flags:{brake:.2}},{gas:0}])compare({...args,...mode});
 const launch=single(newCore,{surf,v:0,gear:1,ticks:90});
 const ref=single(oldCore,{boost:false,surf,v:0,gear:1,ticks:90});
 assert(launch.speed>0&&launch.speed>=ref.speed-.001);console.log('launch',surf,launch.speed.toFixed(3),ref.speed.toFixed(3));
}
for(let surf=0;surf<6;surf++){
 const levels=[];
 for(let kit=0;kit<6;kit++){
  const a=single(newCore,{surf,kit,gear:2,gas:1,side:2});
  levels.push((2-a.rigid.v[0])/h);
 }
 assert.equal(Math.max(...levels),levels[surf],'kit advantage was lost on '+newCore.roads[surf]);
}
console.log('PASS throttle sweep, unpowered contacts, launches, 36 kit matchups, solo and controlled replays');
