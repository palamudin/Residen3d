// Run the actual game and both network contact paths without WebGPU or discovery.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.argv[2]??=path.join(__dirname,'../Pikes-Peak-Residen3d.html');
const html=fs.readFileSync(process.argv[2],'utf8');
// Reuse the existing isolated transport and scene extraction. This script
// purposefully tests the packed code, including damage encoding and timing.
const setup=fs.readFileSync(path.join(__dirname,'mesh-test.cjs'),'utf8').split('const a=join(1),b=join(2),c=join(3);')[0];
function peerTests(){
 const a=join(1),b=join(2),pair=[a,b];
 function place(p,s,v,x,yaw){
  p.place(s,x,v);
  p.car.yaw=p.car.course=yaw;p.car.direction=Math.cos(yaw)<0?-1:1;
  p.car.rigid=new p.car.rigid.constructor(p.car)
 }
 function exercise(head,delay,clearance=0){
  place(a,676,head?23:24,-clearance,0);place(b,692,head?23:2,clearance,head?Math.PI:0);
  flush(5);const pending=[],impacts=[0,0];
  for(let i=0;i<154;i++){
   clock+=1000/120;
   for(let j=0;j<2;j++){
    const p=pair[j],before=p.car.chassisJ;
    p.client.step({steer:0,brake:0,throttle:0,auto:true,shift:0});
    if(p.car.chassisJ>before+1000&&p.car.hitKind==='car')impacts[j]++;
    p.client.show(clock,1/120)
   }
   pending.push(...queue.splice(0).map(item=>[i+delay,item]));
   while(pending.length&&pending[0][0]<=i)queue.push(pending.shift()[1]);
   send()
  }
  flush(8);
  if(clearance){
   A.deepEqual(impacts,[0,0]);A(pair.every(p=>!p.car.damage));A(a.car.s>b.car.s)
  }else{
   A.deepEqual(impacts,[1,1]);
   A(pair.every(p=>p.car.damage>.2&&p.rivals.length===1&&p.rivals[0].structure.version>0));
   A(b.car.s>a.car.s);A(Math.abs(a.car.speed)<(head?5:16));
   if(!head)A(b.car.speed>6)
  }
  console.log('Free drive',clearance?'near miss':head?'face to face':'rear impact',delay,'ticks delay',impacts,'damage',pair.map(p=>+p.car.damage.toFixed(3)))
 }
 for(const latency of [0,4,9]){
  exercise(true,latency);exercise(false,latency)
 }
 exercise(true,0,1.4);
}
new Function('require','__dirname',setup+'\n('+peerTests.toString()+')();')(require,__dirname);

if(!process.env.LOCAL_RACE){
const runtime=fs.readFileSync(path.join(__dirname,'roulette-link.cjs'),'utf8').split('const a=enter(11);')[0]
 .replace("const game=file('roulette.js').split(' function stop(){')[0];","const game=html.slice(html.indexOf('const rrStandard=race;'),html.indexOf(' function stop(){',html.indexOf('const rrStandard=race;')));")
 .replace("file('roulette-link.js')","html.slice(html.indexOf('function rrLink(r,room,watch,tiles)'),html.indexOf('const rrStandard=race;'))");
new Function('require','__dirname',runtime+ `
const a=enter(1),b=enter(2),cam=enter(3,true);step(12);
A(a.net.host);A.equal(b.race.local.id,2);A(!cam.race.local);
const r=a.race;r.tick=120;r.time=1;
for(const [d,s,v] of [[r.drivers[0],733,23],[r.drivers[1],738,2]]){
 const c=d.c;c.reset(s,1);c.netId=d.id;c.x=c.yaw=c.course=0;c.speed=v;c.settle(false);c.rigid=new c.constructor.Body(c)
}
step(16);
for(const world of [r,b.race,cam.race]){
 const [x,y]=world.drivers;console.log(world.time,x.c.damage,y.c.damage,x.c.structure.version,y.c.structure.version,x.c.s,y.c.s);
 A(x.c.damage>.2&&y.c.damage>.2);A(x.c.structure.version>0&&y.c.structure.version>0);A(y.c.s>x.c.s);
 A.equal(x.grudge,2);A.equal(y.grudge,1)
}
console.log('Crash Roulette host, driver and spectator all received crushed cars and impact identities');
`)(require,__dirname);
}

const harness=fs.readFileSync(path.join(__dirname,'smoke.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
async function testRace(){
 const instrument=js.replace(' function frame(now){','globalThis.impacts={rr,Car,road}; function frame(now){');
 await (0,eval)(instrument);await clean();if(failures.length)throw failures[0];
 const {rr,Car,road}=globalThis.impacts;
 nodes.rrEntry.click();nodes.rrRoom.value='';nodes.rrRace.click();
 const [a,b]=rr.drivers;
 function place(d,s,v){
  const c=d.c;
  c.reset(s,1);c.x=0;c.netId=d.id;c.yaw=c.course=0;c.speed=v;
  c.settle(false);c.rigid=new Car.Body(c);
 }
 const idle={auto:true,steer:0,throttle:0,brake:0,shift:0};
 rr.tick=1200;rr.time=10;
 place(a,1948,29);place(b,1952.61,4);b.done=true;b.result=9.8;
 for(let i=0;i<4;i++)rr.step(idle);
 assert.equal(b.result,9.8);assert.equal(a.c.hitKind,'car');assert.equal(b.c.hitKind,'car');
 assert(a.c.chassisJ>10000&&b.c.chassisJ>10000);
 assert(b.c.speed>a.c.speed);assert.equal(a.grudge,b.id);assert.equal(b.grudge,a.id);
 assert.equal(a.hitTime,b.hitTime);
 console.log('Roulette player and finishing bot both crushed. Locked finish time preserved.',a.c.chassisJ,b.c.chassisJ);
 place(a,1080,24);place(b,1083,2);
 const snapshot=()=>[a,b].map(d=>[d.c.speed,d.c.chassisJ,...d.c.rigid.v,...d.c.rigid.L]);
 const prior=snapshot();
 Car.pair([a.c,b.c],1205,()=>{throw Error('Display cannot emit hits')},road,true);
 assert.deepEqual(snapshot(),prior);assert(b.c.s-a.c.s>4);
 console.log('Spectator overlap cleared without applying a duplicate impulse or damage');
}
eval(harness+'\n('+testRace.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
