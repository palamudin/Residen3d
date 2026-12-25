// Gates for the real 120 Hz car and contacts in the release, with no GPU.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const bots=fs.readFileSync(path.join(__dirname,'../Source/mp/roulette-bots.js'),'utf8');
const {Car,road,coating,rrCast,rrBot}=new Function('globalThis',src+';const Car=globalThis.Car;'+bots+';return {Car,road,coating,rrCast,rrBot}')({});
const dt=1/120;
const kits=[[0,0,4,2],[2,2,1,3],[1,1,3,1],[8,8,6,3],[7,7,2,3],[6,6,0,1]];
const pit=[{s:1048,end:1116,x:2.45},{s:1755,end:1812,x:2.45}];
function race(base=false){
 coating.set(0);
 return {drivers:[],start:688,finish:1950,items:[],time:0,base,cover:0,lockUntil:0,warning:-1,pit,
   reset(d){assert.fail('Unexpected recovery at '+d.c.s)}}
}
function spawn(r,bot,s=688,x=0){
 const c=new Car(),kit=rrCast[bot].kit,id=r.drivers.length+1;
 c.netId=id;c.reset(s);c.x=x;
 [c.tyreChoice,c.suspensionChoice,c.engine,c.box]=kits[kit];c.settle(r.base);
 const d={bot,c,id,kit,held:-1,done:false};r.drivers.push(d);return d;
}
function sprint(base){
 const r=race(base),results=[];
 spawn(r,0,688,-1.55);spawn(r,1,688,1.55);
 const listen=Object.assign(s=>road(s),road,{stepObstacles:null});
 for(let tick=0;tick<120*100;tick++){
  r.time=tick*dt;
  const moving=[];
  for(const d of r.drivers){
   if(d.done)continue;
   const c=d.c,input=rrBot(d,r,dt);
   assert.ok(Number.isFinite(input.wheelAngle+input.throttle+input.brake));
   c.step(dt,input,listen,base);
   assert.ok(Math.abs(c.x)<4.56);
   if(c.s>=r.finish){d.done=true;results.push(d.bot);continue}
   moving.push(c)
  }
  if(!moving.length)break;
  Car.pair(moving,tick,()=>{});road.stepObstacles?.(dt);coating.tick(dt)
 }
 return results
}
assert.equal(rrCast.length,7);
assert.equal(new Set(rrCast.map(x=>x.color)).size,7);
assert.deepEqual(sprint(false),[1,0],'Theo gets the jump on a dry road');
assert.deepEqual(sprint(true),[0,1],'Vesna takes the gravel stage');
for(const i of [3,5]){
 const r=race(),d=spawn(r,i,1038);
 d.c.damage=.18;rrBot(d,r,dt);
 assert.equal(Boolean(d.ai.pit),i===5,'Bo stops for minor damage, Rafe stays out');
}
{
 const r=race(),d=spawn(r,0,936);
 d.held=1;r.lockUntil=.5;rrBot(d,r,dt);
 r.time=.35;rrBot(d,r,dt);assert.ok(!d.use);
 r.time=.6;rrBot(d,r,dt);assert.equal(d.use,true);
}
{
 const r=race(),d=spawn(r,1,891);
 d.c.speed=31;const dry=rrBot(d,r,dt);
 r.warning=5;const ice=rrBot(d,r,dt);
 assert.ok(ice.brake>dry.brake,'Brake on warning while tarmac still has grip');
}
{
 const r=race(),d=spawn(r,3,840);
 let rescue=0;r.reset=()=>rescue++;
 rrBot(d,r,dt);r.time=4.5;rrBot(d,r,dt);
 assert.equal(rescue,1,'A stuck car requests recovery');
}
{
 const r=race(),d=spawn(r,3,886),b=spawn(r,2,891,.3);
 d.c.speed=b.c.speed=18;rrBot(d,r,dt);
 assert.ok(Math.abs(d.ai.target-b.c.x)>2,'Rafe looks for passing space');
 d.grudge=b.id;d.hitTime=0;r.time=.1;rrBot(d,r,dt);
 assert.ok(Math.abs(d.ai.target-b.c.x)<1,'A recent hit makes him aim for the car');
 r.time=8;d.c.s+=2;rrBot(d,r,dt);
 assert.ok(Math.abs(d.ai.target-b.c.x)>2,'He lets go of old grudges');
}
console.log('Crash Roulette bots passed dry and gravel sprints, repairs, timing, warnings, rivalry and recovery.');
