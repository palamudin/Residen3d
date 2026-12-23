// Real course fixtures on a straight lane to isolate material response.
// Run with node obstacle-impact-test.cjs.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['route','dem','table','world','frame','structure','physics']
 .map(k=>fs.readFileSync(__dirname+'/source/'+k+'.js','utf8')).join('\n');
const {Car,road,roadside}=new Function(code+';return {Car,road,roadside}')();
const dt=1/120;
function find(kind,side=1){
 const rows=roadside[side===1?1:0].nodes;
 return rows.find(n=>n?.[kind]&&
  (kind!=='rail'||!n.rail.start&&!n.rail.finish)&&
  (kind!=='post'||!n.rail&&n.post.radius===.074)&&
  (kind!=='rock'||n.rock.mass<340))[kind]
}
function laneFor(ob){
 return Object.assign(s=>({p:[0,0,-s],right:[1,0,0],d:[0,0,-1],grade:0,bank:0,width:5,curvature:0}),
  {lengthMeters:20000,obstacles:()=>[ob],yieldObstacle:road.yieldObstacle,
   stepObstacles:road.stepObstacles,obstacleX:road.obstacleX})
}
function strike(kind,speed,offset=0,side=1,direction=1){
 road.resetObstacles();
 const ob=find(kind,side),mid=(ob.s0+ob.s1)*.5;
 const strength=ob.strength,x=ob.x,flat=laneFor(ob);
 const c=new Car();
 c.reset(mid-(kind==='rail'?offset:3.7*direction),direction);c.speed=speed;c.gear=3;
 if(kind==='rail'){c.x=1.65*side;c.yaw=c.course=side*Math.PI/2}
 else c.x=x-side*offset;
 for(let i=0;i<120&&!c.chassisJ;i++)c.step(dt,{},flat,false);
 assert(c.rigid.v.every(Number.isFinite)&&c.rigid.L.every(Number.isFinite));
 return {c,ob,flat,strength,x,mid}
}
const tap=strike('post',2.25);
assert(tap.c.chassisJ>0&&tap.ob.strength<tap.strength&&!tap.ob.broken);
for(const dir of [1,-1])for(const side of [1,-1]){
 const {ob,c,flat}=strike('post',35,0,side,dir);
 assert(ob.broken&&ob.strength===0&&c.hitKind==='post');
 assert(c.speed>33&&!c.crashing&&c.damage>0);
 const work=c.chassisJ;
 for(let i=0;i<24;i++)c.step(dt,{},flat,false);
 assert.equal(c.chassisJ,work,'a fallen marker must not hit again');
}
assert.equal(strike('post',35,1.06).c.chassisJ,0);
const graze=strike('post',35,.985),post=strike('post',35);
assert(graze.c.speed>33&&graze.c.chassisJ<post.c.chassisJ);
const end=strike('end',35);
assert(end.ob.broken&&end.c.chassisJ>post.c.chassisJ&&end.c.speed<post.c.speed);
const dent=strike('rail',8);
assert(dent.ob.strength<dent.strength&&!dent.ob.broken);
assert(Math.abs(dent.ob.x-dent.x)>.1&&Math.abs(dent.c.speed)<2);
const next=roadside[1].nodes[dent.ob.s1/2].rail;
assert.equal(road.obstacleX(next,next.s0),road.obstacleX(dent.ob,dent.ob.s1));
const breach=strike('rail',35);
assert(breach.ob.broken&&breach.c.speed>20&&breach.c.damage>0);
for(let tick=0;tick<20;tick++)breach.c.step(dt,{},breach.flat,false);
assert(breach.c.x>7,'breached rail must let a car cross');
const loads=[];
for(const kind of ['rock','block']){
 const {c,ob,mid}=strike(kind,35);
 assert(c.hitKind===kind&&ob.vs>0&&c.speed>0);
 const momentum=1300*c.rigid.v[2]+ob.mass*ob.vs;
 assert(Math.abs(momentum-1300*35)<450,'impact must transfer momentum');
 const speed2=ob.vx**2+ob.vy**2+ob.vs**2;
 assert(1300*c.speed**2+ob.mass*speed2<1300*35**2);
 loads.push([ob.mass,ob.vs,c.chassisJ]);
 // A wrecked car no longer drives, yet detached objects must settle.
 c.wrecked=true;
 for(let i=0;i<2400;i++)c.step(dt,{},road,false);
 const s=.5*(ob.s0+ob.s1);
 assert(s>mid+4&&ob.vs===0&&ob.vx===0);
 // An 8 m broad-phase bin has a 5 m margin on both sides. After a short
 // roll, both old and new stations may still share a bin. Verify the
 // exact occupied set, including the stale edge and newly entered bins.
 assert(road.obstacles(s,ob.x).includes(ob));
 const inventory=roadside[ob.x<0?0:1];
 const lo=inventory.bin(ob.s0-5-ob.radius),hi=inventory.bin(ob.s1+5+ob.radius);
 inventory.bins.forEach((items,i)=>assert.equal(items.filter(v=>v===ob).length,+(i>=lo&&i<=hi)));
 road.resetObstacles();
 assert.equal((ob.s0+ob.s1)*.5,mid);
 assert(road.obstacles(mid,ob.x).includes(ob));
}
assert(loads[0][0]<loads[1][0]&&loads[0][1]>loads[1][1]&&loads[0][2]<loads[1][2]);
console.log('Breakaway markers, terminal, rail yield and breach, stone roll, block slide, momentum and reset passed.');
