// node roadside-test.cjs [--mesh]. The optional mesh check builds the full
// mountain once and verifies the attachment ids on the actual GPU vertices.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'source',name+'.js'),'utf8');
const code=['route','dem','table','world'].map(src).join('\n');
const {road,roadside,roadsideAt,roadsideAnchors,worldData,at}=new Function('terrainWorker',code+
 ';return {road,roadside,roadsideAt,roadsideAnchors,worldData,at}')(true);
const obs=[...new Set(roadside.flatMap(r=>r.bins.flat()))];
const counts={};
for(const o of obs){
 counts[o.kind]=(counts[o.kind]||0)+1;
 assert.ok(road.obstacles((o.s0+o.s1)*.5,o.x).includes(o));
}
for(const k of ['post','end','rail','block','rock'])assert.ok(counts[k]>0,k);
const dt=1/120,advance=n=>{for(let i=0;i<n;i++)road.stepObstacles(dt)};
const transform=o=>road.damageTransforms.slice(o.id*12,o.id*12+12);
const identity=road.damageTransforms.slice(0,12);
assert.equal(road.damageTransforms.length,12*roadsideAnchors.length);
advance(24);assert.equal(road.damageDirty.size,0);

// The last span in one mesh and the first in the next share a deformable
// joint, including on a glancing hit which does not fail the steel.
const beam=obs.find(o=>o.kind==='rail'&&!o.finish&&!o.start&&(o.s1+24)%96===0);
const neighbour=roadsideAt(beam.s1,beam.side).rail;
assert.equal(beam.b,neighbour.a);
const initial=beam.strength,x=beam.b.x;
road.yieldObstacle(beam,beam.s1,beam.side,14500,beam.side*200,0,0);
assert.equal(beam.strength,initial-14500);
assert.equal(beam.broken,false);assert.notEqual(beam.b.x,x);
assert.equal(road.obstacleX(beam,beam.s1),road.obstacleX(neighbour,beam.s1));
assert.ok(road.damageDirty.has(beam.b.id));
assert.notDeepEqual(transform(beam.b),identity);
road.yieldObstacle(beam,beam.s1,beam.side,1e6,beam.side*200,0,0);
assert.ok(beam.broken&&beam.top<.1);assert.equal(neighbour.broken,false);
road.resetObstacles();
assert.equal(beam.strength,initial);assert.equal(beam.b.x,x);
assert.deepEqual(transform(beam.b),identity);

// A light pole fails progressively, rotates in the direction of impact,
// then sleeps. Reset while it is falling must also cancel its movement.
const pole=obs.find(o=>o.kind==='post'&&o.radius===.074),strength=pole.strength;
road.yieldObstacle(pole,pole.s0,pole.side,200,0,50,0);
assert.equal(pole.strength,strength-200);
assert.ok(!pole.broken);
road.yieldObstacle(pole,pole.s0,pole.side,strength,0,50,0);
assert.ok(pole.broken);
advance(6);
const mid=transform(pole);
assert.ok(mid[5]>0&&mid[5]<1);
const forward=road(pole.s0).d;
assert.ok(mid[1]*forward[0]+mid[9]*forward[2]>0);
advance(180);assert.ok(Math.abs(transform(pole)[5])<1e-4);
road.damageDirty.clear();advance(5);assert.equal(road.damageDirty.size,0);
road.resetObstacles();
road.yieldObstacle(pole,pole.s0,pole.side,strength,0,50,0);
road.resetObstacles();advance(10);
assert.deepEqual(transform(pole),identity);
assert.ok(!pole.broken);

// Equal impulse, unequal mass. The stone rolls into the driving corridor
// and is present in both query lists, then returns to its own side only.
const stone=obs.find(o=>o.kind==='rock'&&o.radius<.31);
const block=obs.find(o=>o.kind==='block'),origin=[stone.s0,stone.x],height=(stone.bottom+stone.top)/2;
for(const o of [stone,block])road.yieldObstacle(o,o.s0,o.side,0,-o.side*2400,0,0);
assert.ok(Math.abs(stone.vx)>Math.abs(block.vx));
advance(36);
assert.ok(road.looseOnRoad);
for(const side of [-1,1])assert.equal(road.obstacles(stone.s0,side).filter(o=>o===stone).length,1);
const matrix=transform(stone),pt=at(road(origin[0]),origin[1],height);
const pos=at(road(stone.s0),stone.x,(stone.bottom+stone.top)/2);
for(let j=0;j<3;j++){
 const i=j*4;
 const v=matrix[i]*pt[0]+matrix[i+1]*pt[1]+matrix[i+2]*pt[2]+matrix[i+3];
 assert.ok(Math.abs(pos[j]-v)<.003)
}
advance(480);assert.equal(stone.vx,0);
road.resetObstacles();
assert.equal(road.looseOnRoad,false);
assert.deepEqual([stone.s0,stone.x],origin);
assert.equal(road.obstacles(stone.s0,-stone.side).includes(stone),false);
assert.deepEqual(transform(stone),identity);
console.log('Roadside inventory, shared joints, failure, motion, reindex and reset passed',counts);

if(process.argv.includes('--mesh')){
 const ids=new Set();
 for(const m of worldData().meshes){
  for(let i=9;i<m.buf.length;i+=10)ids.add(Math.floor(m.buf[i]/64))
 }
 assert.equal(ids.size,roadsideAnchors.length);
 for(let i=0;i<roadsideAnchors.length;i++)assert.ok(ids.has(i),'Missing mesh attachment '+i);
 console.log(ids.size-1,'roadside anchors represented in terrain mesh')
}
