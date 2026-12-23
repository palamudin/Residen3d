// Run with node glass-test.cjs. Use the game model, skin and fracture atlas
// directly. The same tests work on hosts without a graphics adapter.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=n=>fs.readFileSync(path.join(__dirname,'source',n+'.js'),'utf8');
const mods=['route','dem','table','world','car','frame','structure','skin','physics'];
const {Car,Structure,clearRuts,glassAtlas,createBodyMesh}=new Function(mods.map(src).join('\n;\n')+
 ';return {Car,Structure,clearRuts,glassAtlas,createBodyMesh}')();
clearRuts();
const {refresh,slot,texel}=glassAtlas;
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const stone=(u,v,power)=>{const c=new Structure();c.stone(u,v,power);return c};
function checkGraph(g){
 assert(g.segments.length>0);
 for(const edge of g.segments){
  assert(edge.every(Number.isFinite));
  for(let i=0;i<4;i++)assert(edge[i]>=-1e-8&&edge[i]<=1+1e-8,'Tip left its pane');
  assert(edge[5]>edge[4]&&edge[4]>=0&&edge[5]<=g.end);
  assert(edge[6]>0&&edge[7]>0);
 }
}
// Snapshot by value. The shared atlas is mutated in place on subsequent
// renders. Comparing its references would mask erasure and reset bugs.
function snap(c,time){
 c.time=time;
 const field=refresh(c);
 assert(field&&field.pixels.length===2048**2);
 return field.pixels.slice()
}
function coverage(image,previous){
 let n=0;
 for(let i=0;i<image.length;i++){
  if(previous&&previous[i]>image[i])assert.fail('Earlier crack erased at '+i);
  if(image[i])n++;
 }
 return n
}
const blank=new Structure();
assert.equal(refresh(blank),null);
blank.hit(.79,.63,2.19,[0,0,-1],1000,'post');blank.flush();
assert.equal(refresh(blank),null,'Light bumper tap should leave windows intact');
const first=stone(.32,.48,.025),heavy=stone(.32,.48,.75);
const graph=first.fractures[7];
checkGraph(graph);checkGraph(heavy.fractures[7]);
assert(first.fractures.slice(0,7).every(v=>!v));
assert(first.delta.every(x=>!x)&&!first.work);
assert(heavy.fractures[7].segments.length>graph.segments.length);
const reach=g=>Math.max(...g.segments.map(([, ,u,v])=>Math.hypot(u-.32,v-.48)));
assert(reach(graph)<.26&&reach(heavy.fractures[7])>.4);
assert.deepEqual(graph.segments,stone(.32,.48,.025).fractures[7].segments);
const untouched=snap(first,0),early=snap(first,.009),complete=snap(first,1);
const count=coverage(complete,early);
assert.equal(coverage(untouched),0);
assert(coverage(early)>0&&coverage(early)<count);
assert.deepEqual(snap(first,.009),early,'Time regression should replay the same tips');
assert.deepEqual(snap(first,1),complete);
const settled=refresh(first).serial;
first.time=6;assert.equal(refresh(first).serial,settled,'Stopped tips should not trigger uploads');
const original=graph.segments.map(edge=>edge.slice());
first.stone(.79,.65,.35);
assert.equal(graph.origins.length,2);
near(graph.origins[1].u,.79);near(graph.origins[1].v,.65);
assert.deepEqual(graph.segments.slice(0,original.length),original);
assert(coverage(snap(first,7),complete)>count,'Second strike must add to the first');
assert.deepEqual(snap(first,1),complete,'Future strikes must stay hidden on rewind');
// A fresh car can first become visible after its crack finished. In that
// case a clock shared with the previous car must not skip the entire hit.
const before=snap(first,12);
const c=new Car();c.reset(5000);c.structure.stone(.32,.48,.025);
assert.deepEqual(snap(c.structure,1),complete);
assert.equal(refresh(new Structure()),null);
assert.deepEqual(snap(first,12),before,'Comparing pristine glass changed the damage');
c.reset(5000);assert.equal(refresh(c.structure),null);
assert.equal(c.structure.time,0);
assert(c.structure.glass.every(x=>x===0));
// Mirror the actual aimed collision against two walls on a straight test
// lane. The solver decides the strike location, contact impulse and strain.
const lane=Object.assign(()=>({width:5.02,bank:0,grade:0,heading:0,curvature:0}),{lengthMeters:20000});
let posed;
for(const side of [-1,1]){
 const car=new Car();car.reset(5000);car.x=side*2.5;car.speed=36;car.gear=3;
 car.course=car.yaw=side*38*Math.PI/180;car.settle(false);
 let ticks=0;
 while(ticks<120&&!car.structure.fractures[7]){car.step(1/120,{},lane,false);ticks++}
 posed=car.structure;
 near(posed.time,ticks/120);
 assert(posed.work>0&&posed.glass[7]>0);
 const g=posed.fractures[7];checkGraph(g);
 const {u,v}=g.origins[0];
 assert(side*(u-.5)>.12&&v>.5,'Lower corner should fracture on the struck side');
 console.log(side<0?'Left':'Right','impact origin',u.toFixed(3),v.toFixed(3))
}
// Check that the same undistorted UVs reach the CPU skin and GPU rows
// through deformation, including all eight panes and slot boundaries.
const mesh=createBodyMesh(),{base,vertices,source,data}=mesh;
const rows=new Float32Array(data.buffer,data.byteOffset,data.length);
const counts=Array(8).fill(0),test=new Structure();
test.glass.fill(.35);test.version++;mesh.update({structure:test});
for(let i=0;i<source.length;i++){
 const j=source[i],p=data[16*j+3]-90;
 if(p<0||p>7)continue;
 counts[p]++;
 const k=i*10,[u,v]=texel(p,base[k],base[k+1],base[k+2]),[x,y,w,h]=slot(p);
 assert(u*2048>x+1&&u*2048<x+w-1&&v*2048>y+1&&v*2048<y+h-1);
 near(rows[16*j+6],u);near(rows[16*j+7],v);
 near(vertices[k+7],u);near(vertices[k+8],v);
}
assert(counts.every(n=>n>0));
mesh.update({structure:posed});
let moved=0;
for(let i=0;i<source.length;i++){
 if(data[16*source[i]+3]!==97)continue;
 const k=10*i,[u,v]=texel(7,base[k],base[k+1],base[k+2]);
 near(vertices[k+7],u);near(vertices[k+8],v);
 if(Math.abs(vertices[k+2]-base[k+2])>.001)moved++;
}
assert(moved>0,'Real impact must move the sampled windscreen');
test.glass.fill(1);test.version++;mesh.update({structure:test});
for(let i=0;i<source.length;i++){
 const p=data[16*source[i]+3]-90;
 if(p<0||p>7)continue;
 const y=vertices[10*i+1];
 assert(p===7?y>1:y===0,'Only the laminated windscreen stays in place')
}
mesh.update({structure:new Structure()});assert.deepEqual(vertices,base);
// Stress the pane boundaries and verify that all illuminated samples stay
// inside the packed atlas slot, even with rays running off the edge.
const edge=stone(-1,2,1);
checkGraph(edge.fractures[7]);
const [u0,v0,w,h]=slot(7),image=snap(edge,1);
assert(coverage(image)>0);
for(let i=0;i<image.length;i++)if(image[i]){
 const x=i%2048,y=i>>11;
 assert(x>=u0&&x<u0+w&&y>=v0&&y<v0+h,'Atlas leak')
}
console.log('Glass propagation, locality, accumulation, clock replay, repair, clipping and',counts.reduce((a,b)=>a+b),'pane vertices passed.');
