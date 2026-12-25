// No signalling broker or GPU. Use the real room, cars, protocol and tile stores.
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const file=f=>fs.readFileSync(path.resolve(__dirname,'../Source/mp',f),'utf8');
const html=fs.readFileSync(process.argv[2]||path.resolve(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const wire=html.slice(html.indexOf('const peakWire=(()=>{'),html.indexOf('// One independent instance per room.'));
const game=html.slice(html.indexOf('const rrStandard=race;'),html.indexOf(' function stop(){',html.indexOf('const rrStandard=race;')));
const factory=new Function('globalThis','peakLink','Date','watch',sim+';'+wire+';'+
 html.slice(html.indexOf('const rrCast=['),html.indexOf('const rrStandard=race;'))+`
 const Car=globalThis.Car,car=new Car(),$=()=>({}),renderer={dust:{clear(){}}},motionView={clear(){}};
 function applyRoad(g){gravel=g;car.settle(g)}
 let gravel=false,race=null,lastMeter=0,freeDrive=false;
 `+game+`
 function key(){}function stop(){}function open(){}function paintHUD(){}function draw(){}function show(){}
 function rrDirector(){return {}}
 return {boot(view){
  watch=view;tiles=peakTiles();r.drivers=rrCast.map((p,i)=>({id:i+1,c:i?new Car():car,bot:i||view?i:-1}));
  remember();grid();net=rrLink(r,'rally',view,tiles);return r
 },newRound(){r.round++;grid()},read(){return rdata[1038*4096+40]},write(){rdata[1038*4096+40]=170;markRange(8304,8311)},car}
 })();
 return {race:rr.boot(watch),...rr}
`);
// Optional end-to-end run with the shipped discovery and transport, isolated
// to local BroadcastChannels. No broker, STUN, or network access required.
if(process.env.LOCAL_RACE){
 const transport=html.slice(html.indexOf('function peakLink(room,hooks={}'),html.indexOf('function peakMesh(room,options={}'));
 const link=new Function('globalThis',transport+';return peakLink')({PEAK_LINK:{broker:''}});
 const a=factory({},link,Date,false),b=factory({},link,Date,false),v=factory({},link,Date,true);
 const all=[a,b,v],wait=()=>new Promise(done=>setTimeout(done,10));
 async function local(){
  try{
   for(let i=0;i<500;i++){
    for(const c of all)c.race.step({throttle:1,auto:true});
    await wait();
    if(!b.race.net.host&&!v.race.net.host&&b.race.local?.id===2&&v.race.drivers[1].bot===-1)break
   }
   A(a.race.net.host&&!b.race.net.host&&!v.race.net.host);A.equal(b.race.local.c,b.car);
   A.equal(v.race.drivers[1].bot,-1);
   a.race.drivers[1].held=5;a.race.switchTo(2);
   for(let i=0;i<15;i++){for(const c of all)c.race.step({throttle:.6,auto:true});await wait()}
   A.equal(b.race.local.held,5);A.equal(v.race.surface,2);A.equal(a.race.drivers[1].remote.throttle,.6);
   console.log(all.map(c=>c.race.net.status))
  }finally{for(const c of all)c.race.net.close()}
 }
 local().catch(e=>{console.error(e);process.exitCode=1});
 return
}
const messages=[],clients=new Map(),frames=new Map();
let wall=1700000000000,drop=false,packets=0,largest=0;
function enter(code,watch=false){
 const key=code.toString(16).padStart(12,'0');
 let hooks;
 const ctx=factory({},(room,h)=>{
  A.equal(room,'crash-roulette:rally');hooks=h;
  return {key,send(to,m){
   largest=Math.max(largest,m.length);packets++;
   A(m.length<=65536);if(drop)return false;
   if(m[0]===83)frames.set(to,m.length);
   messages.push([key,to,m]);return true
  },close(){
   clients.delete(key);
   for(const other of clients.values())other.hooks.down(key)
  }}
 },{now:()=>wall++},watch);
 const c={...ctx,key,hooks,net:ctx.race.net,input:{throttle:1,auto:true}};
 for(const [id,p] of clients){p.hooks.up(key);hooks.up(id)}
 clients.set(key,c);return c
}
function flush(){
 while(messages.length){
  const [id,to,m]=messages.shift();clients.get(to)?.hooks.receive(id,m)
 }
}
function step(n){
 while(n--){
  flush();
  for(const c of clients.values())c.race.step(c.input)
 }
 flush()
}
const a=enter(11);
const ghosts=Array.from({length:6},(_,i)=>'deadbeef000'+i);
for(const id of ghosts){a.hooks.up(id);a.hooks.receive(id,JSON.stringify(['rr',wall++,false]))}
const b=enter(5);step(5);A.equal(b.race.local,null);A.match(b.net.status,/Grid full/);
A.equal(frames.get(b.key)-frames.get(ghosts[0]),7*16,'Legacy peers receive the original pose frame');
for(const id of ghosts)a.hooks.down(id);
const v=enter(2,true);
step(12);
A(a.net.host&&!b.net.host&&!v.net.host);
A.equal(a.race.local.id,1);A.equal(b.race.local.id,2);A.equal(b.race.local.c,b.car);
A.equal(v.race.local,null);A.equal(a.race.drivers[1].bot,-1);A.equal(v.race.drivers[1].bot,-1);
const damaged=a.race.drivers[1].c;
damaged.structure.delta[37]=.121;damaged.structure.hubs[4]=.041;
damaged.structure.stone(.6,.55,.51);damaged.hubMask=4;damaged.partMask=2;
step(13);
A.equal(b.car.partMask,2);A.equal(b.car.hubMask,4);
A(Math.abs(b.car.structure.delta[37]-.121)<.008);
A(Math.abs(b.car.structure.hubs[4]-.041)<.001);
A(b.car.structure.fractures[7].segments.length>10);
damaged.structure=new damaged.structure.constructor();damaged.hubMask=damaged.partMask=0;
step(14);
A.equal(b.car.structure.version,0);A.equal(b.car.structure.delta[37],0);A.equal(b.car.hubMask,0);
step(438);
A(a.race.time>0);A(b.car.speed>1);A(Math.abs(b.car.s-a.race.drivers[1].c.s)<1);
// Known binary fractions exercise the timing trailer independently of AI pace.
a.race.drivers[0].gates=[.125,.5];a.race.drivers[1].gates=[.25,.5];a.race.sectors.rebuild();step(8);
A.equal(b.race.sectors.latest?.id,2);A.equal(v.race.sectors.latest?.time,.25);
A.equal(v.race.sectors.latest?.gap,.125);
b.input.steer=.5;step(4);
A.equal(a.race.drivers[1].remote.steer,.5);
b.input.steer=0;b.input.shift=1;step(2);b.input.shift=0;step(3);A.equal(a.race.drivers[1].remote.shift,0);
const d=a.race.drivers[1];
d.held=1;step(6);A.equal(b.race.local.held,1);
b.race.local.use=true;step(9);A.equal(a.race.warning,1);A.equal(v.race.warning,1);A(!b.race.local.use);
step(190);A.equal(a.race.surface,1);A.equal(b.race.surface,1);A.equal(v.race.surface,1);
a.write();step(60);A.equal(b.read(),170);
a.race.equip(d,4);a.race.items[2].active=false;a.race.items[2].wake=99;step(6);
A.equal(b.race.local.kit,4);A.equal(b.race.items[2].active,false);A.equal(v.race.drivers[1].c.tyreChoice,d.c.tyreChoice);
const s=d.c.s;b.race.local.recover=true;step(8);A(d.c.s<s-10);A.equal(b.race.local.recover,false);
drop=true;step(50);const froze=b.car.s;
A.equal(d.remote.throttle,0);step(5);A.equal(b.car.s,froze);
drop=false;step(8);A.equal(d.remote.throttle,1);
a.race.first=1.2;a.race.again=50;a.race.author=3;step(7);
A.equal(b.race.again,50);A.equal(b.race.author,3);
a.newRound();step(10);A.equal(v.race.sectors.latest,null);A.equal(v.race.round,2);A.equal(b.race.round,2);A.equal(v.race.surface,0);
a.race.switchTo(1);a.write();step(18);A.equal(b.read(),170);
a.net.close();step(15);
A(b.net.host);A.equal(b.race.local.c,b.car);A.equal(b.race.local.id,1);A.equal(v.race.local,null);
A.equal(v.read(),170);
b.net.close();step(8);
A(v.net.host);A.equal(v.race.local,null);A(v.race.drivers.every(d=>d.bot===d.id-1));
v.net.close();A.equal(clients.size,0);
const observer=enter(20,true);const player=enter(21);step(12);
A(observer.race.net.host);A.equal(observer.race.local,null);
A.equal(player.race.local.id,1);A.equal(observer.race.drivers[0].bot,-1);
player.net.close();observer.net.close();A.equal(clients.size,0);
console.log({packets,largest});
