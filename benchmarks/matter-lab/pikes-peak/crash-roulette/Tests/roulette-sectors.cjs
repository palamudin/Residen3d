// Isolated 120 Hz timing checks. Supply an HTML path to test its shipped code.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../Source/mp/roulette-sectors.js'),'utf8');
if(process.argv[2])A(fs.readFileSync(process.argv[2],'utf8').includes(source.trim()),'Timing helper absent or stale');
const timing=new Function(source+';return rrSectors;')();
function create(){
 const drivers=[1,2,3].map(id=>({id,c:{s:688,speed:30,x:id*2-4},until:0,rank:id}));
 const r={time:0,round:1,finish:1950,drivers};
 const q=timing(r);q.reset();
 function cross(id,k,t,overshoot=.5){
  for(const d of drivers)d.before=d.c.s;
  const d=drivers[id-1],line=q.lines[k];
  d.c.s=line+overshoot*.25;d.before=d.c.s-.25;
  r.time=t;q.tick();q.show(t)
 }
 return {r,q,drivers,cross}
}
const {r,q,cross,drivers}=create();
cross(1,0,2);cross(2,0,3);cross(3,0,4);
A(Math.abs(drivers[0].gates[0]-(2-1/240))<1e-6);
cross(1,1,20);A.equal(q.latest.time,18);A.equal(q.latest.gap,0);
cross(2,1,20.25);A.equal(q.latest.id,2);A.equal(q.latest.sector,1);A.equal(q.latest.gap,.75);
cross(3,1,21.25);A.equal(q.latest.id,2); // millisecond tie
cross(2,1,28);A.equal(drivers[1].splits[0],17.25);
cross(3,2,36);cross(2,2,37);cross(1,2,38);
A.equal(q.latest.id,3);A.equal(q.latest.time,14.75);
cross(1,3,51);cross(3,3,52);cross(2,3,53);
A.deepEqual(q.best.map(b=>b.id),[2,3,1]);A.equal(q.latest.time,13);
A.deepEqual(drivers[0].splits,[18,18,13]);
A(Math.abs(q.latest.age-2-1/240)<1e-5);
// Dropped snapshots and a late arrival. Winner and previous record
// margins must be recoverable solely from this one small table.
const peer=create(),payload=new Float32Array(14);q.write(payload,2);
peer.r.time=r.time;peer.q.read(payload,2);peer.q.show(r.time);
A.deepEqual(peer.q.best,q.best);A.deepEqual(peer.q.latest,q.latest);
A.deepEqual(peer.drivers.map(d=>d.splits),drivers.map(d=>d.splits));
peer.r.round++;peer.r.time=-3;peer.q.read(new Float32Array(14),2);
A.equal(peer.q.latest,null);A(peer.drivers.every(d=>d.splits.length===0));
peer.r.time=2;peer.q.read(new Float32Array([2,1,1.5,50,4,5,6,7,NaN,Infinity,0,0]),0);
A.equal(peer.q.latest,null);A.deepEqual(peer.drivers[0].gates,[2]);
r.round++;q.reset();A(!q.battle&&!q.latest);
drivers[0].c.off=true;cross(1,0,1);A.equal(drivers[0].gates.length,0);
drivers[0].c.off=false;drivers[0].until=4;cross(1,0,2);A.equal(drivers[0].gates.length,0);
drivers[0].until=0;cross(1,0,5,.9);cross(1,1,20,.1);
A.equal(q.latest.time,15.007);
// Two cars overlap in screen space before committing to a pass.
drivers[0].c.s=1120;drivers[1].c.s=1115;drivers[2].done=true;q.show(21);
A.equal(q.battle.id,2);A(!q.battle.pass);
drivers[1].c.s=1120.2;q.show(21.2);A(!q.battle.pass);
drivers[1].c.s=1121.2;q.show(21.4);A(q.battle.pass);A.equal(q.battle.id,2);A.equal(q.battle.other,1);
drivers[1].c.s=1145;q.show(21.6);A(!q.battle);
console.log('PASS rolling splits, sub-tick timing, tie retention, record margins, recovery, late join, heat reset and pass detection');
