// R12. The production hull and contact solver in a repeatable road fixture.
// Distance in metres along the road, speed in m/s, energy in joules.
'use strict';
const fs=require('node:fs'), A=require('node:assert/strict'), z=require('node:zlib'),path=require('node:path');
const game=process.argv[2]??=path.resolve(__dirname,'../Pikes-Peak-Residen3d.html');
const h=fs.readFileSync(game,'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const {Car,road,ends,nodes}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,ends:roadsideAnchors.filter(o=>o?.kind==="end"),nodes:roadsideAt}')({});
const worker=z.gunzipSync(Buffer.from(h.match(/"terrainSource":"([^"]+)"/)[1],'base64')).toString();
const segment=(a,b)=>{const i=worker.indexOf(a),j=worker.indexOf(b,i);A(i>=0&&j>i);return worker.slice(i,j)};
const mesh=new Function(worker.slice(0,worker.indexOf('road.obstacleX='))+
 segment(' let attachment=0;',' // A common rim')+segment(' function box(a,id',' function storeMesh')+
 segment(' function terminal(',' // Associate low growth')+`
 return roadsideAnchors.filter(o=>o?.kind==='end').map(o=>{
  const p=road(o.s0),bits=[],idx=[];attachment=o.id;
  terminal(bits,idx,p,o,p.d,p.right);
  return {id:o.id,ribbon:o.ribbon.map(r=>r.id),bits,idx}
 })
`)();
A.equal(mesh.length,ends.length);
mesh.forEach(({id,ribbon,bits,idx},i)=>{
 A.equal(ends[i].id,id);A.deepEqual(ends[i].ribbon.map(r=>r.id),ribbon);
 A(bits.every(Number.isFinite)&&idx.every(n=>n>=0&&n<bits.length/10));
 const ids=new Set(bits.filter((v,j)=>j%10===9).map(v=>Math.floor(v/64)));
 for(const k of [id,...ribbon])A(ids.has(k))
});
console.log('Worker geometry and motion anchors matched at all',ends.length,'heads');
const pristine=road.damageTransforms.slice();
const target=k=>ends.find(o=>o.startS===k&&o.side===-1);
const run=(k,speed,offset=0)=>{
 road.resetObstacles();A.deepEqual(road.damageTransforms,pristine);
 const e=target(k),d=e.drive,c=new Car();
 A.equal(e.s0,k);A.equal(e.stroke,0);A.equal(e.bins.length,new Set(e.bins).size);
 for(const b of e.bins)A.equal(b.filter(o=>o===e).length,1);
 c.reset(k-3.5*d,d);c.x=e.x-e.side*offset;c.speed=c.longSpeed=speed;c.gear=3;c.settle(false);
 let last=0,frames=0;
 for(let j=0;j<125;j++){
  c.step(1/120,{},road,false);
  A(e.stroke>=last&&Number.isFinite(c.speed));
  if(e.stroke>last)frames++;
  last=e.stroke;
  A(road.obstacles(e.s0,e.x).includes(e));
 }
 A(road.damageTransforms.every(Number.isFinite));
 if(e.stroke>=3){
  A(frames>7);A(e.ribbon.some(j=>Math.abs(j.x)>6.3&&j.drop>.25));
  const rail=nodes(d>0?k:k-2,-1).rail;
  A(rail.broken);A.equal(rail.a.s0,rail.b.s0);
  A.equal(Math.abs(rail.eaten),2)
 }
 const info={station:k,speed,offset,frames,stroke:+last.toFixed(2),chassis:Math.round(c.chassisJ),damage:+c.damage.toFixed(3),exit:+Math.abs(c.speed).toFixed(2)};
 console.log(info);return info
};
const slow=run(358,5),med=run(358,18),fast=run(358,100/3.6),faster=run(358,35),other=run(1684,100/3.6);
for(const v of [fast,other])A(v.stroke>6&&v.stroke<13&&v.exit<1&&v.damage>.25&&v.chassis>35000);
A(slow.damage<.1&&slow.stroke<med.stroke&&med.stroke<fast.stroke&&faster.stroke>fast.stroke);
A(slow.damage<med.damage&&med.damage<fast.damage&&fast.damage<faster.damage);
const graze=run(358,28,.80),miss=run(358,28,1.21);
A(graze.chassis>0&&graze.damage<fast.damage&&graze.exit>16);
A.equal(miss.chassis,0);A.equal(miss.stroke,0);
road.resetObstacles();A.deepEqual(road.damageTransforms,pristine);
const head=target(358);
road.yieldObstacle(head,358,-1,0,0,0,0,7.25);
A.equal(head.s0,350.75);A.equal(road.strokes.get(head.id),7.25);
road.yieldObstacle(head,358,-1,0,0,0,0,2);A.equal(head.s0,350.75);
road.resetObstacles();A.equal(road.strokes.size,0);
console.log('PASS. Short and long strokes, bidirectional, glancing, clearance, monotone replay and reset.');
// Reuse the existing local packet transport and boot fixtures, with the
// assembled race link so the optional timing and contact patches are present.
const fixture=fs.readFileSync(path.join(__dirname,'roulette-link.cjs'),'utf8').split('const a=enter(11);')[0]
 .replace("file('roulette-link.js')","html.slice(html.indexOf('function rrLink('),html.indexOf('const rrStandard=race;'))")
 .replace('return {race:rr.boot(watch),...rr}',"return {race:rr.boot(watch),...rr,road,head:roadsideAt(1684,-1).end}");
new Function('require','__dirname',fixture+`
 const driver=enter(11),viewer=enter(6,true);
 step(8);
 A(driver.net.host&&!viewer.net.host);
 driver.road.yieldObstacle(driver.head,1684,-1,0,0,0,0,5.25);step(9);
 A.equal(viewer.head.stroke,5.25);
 const late=enter(12,true);step(12);A.equal(late.head.stroke,5.25);
 driver.newRound();step(12);
 A.equal(viewer.head.stroke,0);A.equal(late.head.stroke,0);
 driver.net.close();viewer.net.close();late.net.close();
 console.log('PASS. Roulette viewer, late joiner and next heat.');
`)(require,__dirname)
