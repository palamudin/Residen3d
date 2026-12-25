// A battle down the order, an improving sector and competing cues during a manual take.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const sim=source.slice(source.lastIndexOf('const ROUTE_NOTE ='),source.indexOf('// The demo only commands pedals'));
const camera=source.slice(source.indexOf('const crashViews='),source.indexOf('function wakeScissor('));
const director=fs.readFileSync(path.join(__dirname,'../Source/mp/roulette-director.js'),'utf8');
assert(source.includes(director.trim()),'check the shipped director');
const sandbox={innerWidth:1920,innerHeight:1080};
const {Car,rrDirector}=new Function('globalThis',sim+'\n'+camera+'\nlet gravel=false;\n'+director+'\nreturn {Car:globalThis.Car,rrDirector}')(sandbox);
for(const hz of [60,120,480]){
 const drivers=[1,2,3,4].map((id,i)=>{
  const c=new Car();c.reset([785,735,698,694][i]);c.settle(false);c.rigid=new Car.Body(c);c.speed=22;
  return {id,c,rank:id};
 });
 const race={time:0,round:1,drivers,sectors:{}};
 const dir=rrDirector(race);
 let frame=0;
 function to(t){
  for(;frame<=Math.round(t*hz);frame++){
   race.time=frame/hz;
   for(const d of drivers)d.c.s+=d.c.speed/hz;
   const b=race.sectors.latest;if(b)b.age=race.time-b.at;
   dir.update(1/hz);
  }
 }
 to(2);assert.equal(dir.driver.id,1);
 race.sectors.battle={id:4,other:3,distance:4,pass:false};
 to(3.4);assert.equal(dir.driver.id,4);assert.equal(dir.reason,'Battle');
 race.sectors.latest={at:3.4,id:2,sector:2,gap:.322};
 to(4.1);assert.equal(dir.driver.id,4,'let the shot play');
 to(5.1);assert.equal(dir.driver.id,2);assert.equal(dir.reason,'Fastest S2');
 dir.select(8);dir.zoom(-120);const angle=dir.camera.drone.fov;
 race.event={time:5.5,id:1,kind:'finish'};
 race.sectors.latest={at:6,id:3,sector:3,gap:.65};
 to(10);assert.equal(dir.index,8);assert.equal(dir.driver.id,2);assert.equal(dir.camera.drone.fov,angle);
 dir.auto();assert.equal(dir.driver.id,4);assert(dir.autoMode);
 dir.select(8);assert.equal(dir.camera.drone.fov,angle);
 console.log('PASS',hz,'Hz. Followed P4 battle, held the shot, cut to P2 fastest S2, respected the pinned wheel lens, resumed the battle.');
}
