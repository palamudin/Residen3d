'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib');
const h=fs.readFileSync(process.argv[2],'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const camera=h.slice(h.indexOf('const crashViews='),h.indexOf('function wakeScissor('));
const asset=z.gunzipSync(Buffer.from(h.match(/"car":\s*"([^"]+)"/)[1],'base64'));
const setup=h.slice(h.indexOf('let driveCarBytes;'),h.indexOf('// Build each aggregate plane'));
const {Car,road,rig,mesh,loosePose,skins,releasedShape,skinList}=new Function('asset','globalThis',setup+'driveCarBytes=restoreBody(asset);'+sim+'\n'+camera+'\nreturn {Car:globalThis.Car,road,rig,mesh:createBodyMesh(false),loosePose,skins,releasedShape,skinList}')(asset,{});
const dt=1/120,car=new Car(),update=()=>{
 const pose=rig(car,{poseOnly:true},false,0);
 mesh.update(car,pose);
 return pose
};
const map=skinList(mesh.data,mesh.source),corners=Array.from({length:10},(_,i)=>[...map].filter(v=>(v>>>24)===i).map(v=>v&0xffffff));
const dist=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]));
const vertex=j=>Array.from(mesh.vertices.subarray(10*j,10*j+3));
const triage=()=>{
 car.reset(688);car.settle(false);car.step(dt,{},road,false);
};
triage();
for(let i=0;i<10;i++){
 assert(corners[i].length>100);
 const shape=releasedShape(car,i);assert(shape.points.length>20);assert(shape.h.every(x=>x>0));
 assert(dist(shape.pivot,skins[i][0])<.36);
}
car.dent([-.74,-.16,1.91],1200,[1,0,0]);car.step(dt,{},road,false);
assert.equal(car.partMask|car.hubMask,0);
triage();
car.dent([-.72,-.06,1.96],184000,[.58,.08,-.81]);car.step(dt,{},road,false);update();
// The left fender comes off first. The right fasteners still retain
// the full-width panels until a second hit overloads those mounts.
assert.equal(car.partMask,1<<8);assert.equal(car.hubMask,1);
assert.equal(car.seams[10],1);assert(car.seams[11]<.6);
assert.equal(car.seams[14],1);assert(car.seams[15]<.5);
car.dent([.6,-.09,2.18],150000,[-.3,0,-.95]);car.step(dt,{},road,false);update();
assert.equal(car.partMask&5,5);
assert.equal(car.seams[11],1);assert.equal(car.seams[15],1);
const a=corners[0][0],b=corners[0].find(j=>dist(vertex(j),vertex(a))>.6);
assert(b!=null);const len=dist(vertex(a),vertex(b)),at=vertex(a);
for(let k=0;k<35;k++){car.step(dt,{},road,false);update()}
assert(dist(at,vertex(a))>.1);
const before=vertex(a);
update();assert.deepEqual(before,vertex(a));
car.dent([.80,.1,1.75],198000,[-.6,.0,-.8]);car.step(dt,{},road,false);update();
assert(Math.abs(dist(vertex(a),vertex(b))-len)<1e-5,'subsequent hit stretched separated bumper');
assert(mesh.vertices.every(Number.isFinite));
triage();update();
assert(!car.hubMask&&!car.partMask&&!car.fragments);
assert.deepEqual(mesh.vertices,mesh.base);
road.resetObstacles();car.reset(10782.3);car.speed=46;car.gear=5;car.x=-1.2;
car.course=car.yaw=-65*Math.PI/180;car.settle(false);
for(let k=0;k<58;k++)car.step(dt,{},road,false);
const pose=update();
console.log('Elk Park',car.hitKind,'frame set',car.structure.maxFrame.toFixed(3),'m, parts mask',car.partMask,'wheel mask',car.hubMask);
assert.equal(car.hubMask,3);assert.equal(car.partMask,1);
for(const i of [0,10,11]){
 const q=loosePose(car,i);
 const s=dist(q.center,pose.center);
 assert(s>.5&&s<5);console.log('group',i,'distance from COM',s.toFixed(3),'m');
 for(const v of [q.right,q.up,q.forward])assert(Math.abs(Math.hypot(...v)-1)<1e-5);
}
for(let n=0;n<360;n++)car.step(dt,{},road,false);
for(const p of car.fragments.filter(Boolean))assert([...p.p,...p.v,...p.spin].every(Number.isFinite));
console.log('PASS. Ten authored groups, scrape, corner strike, secondary hit, fixed released geometry, repair, opposing fasteners, real rail impact and three free bodies.');
