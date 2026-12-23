// Standalone regressions against shipped cage, rebound and re-skinning.
// No source archives, external packages or browser are needed.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=n=>fs.readFileSync(path.join(__dirname,'source',n+'.js'),'utf8');
const srcs=['route','dem','table','world','memory','car','frame','structure','trim','skin','physics'];
const {Car,Structure,rig,buildCar,createBodyMesh,road}=new Function(srcs.map(src).join('\n;\n')+
  ';return {Car,Structure,rig:VIREK_RIG,buildCar,createBodyMesh,road}')();
const flat=Object.assign(()=>({grade:0,bank:0,heading:0,width:5.02,curvature:0,rut:()=>0}),{lengthMeters:20000});
const post=Object.assign(()=>flat(),{lengthMeters:20000,obstacles:()=>[
 {kind:'post',s0:5000,s1:5000,x:5.15,radius:.074,bottom:-.32,top:.955}
]});
function maxShift(cage,pattern){
 let m=0;
 rig.id.forEach((id,i)=>{
  if(pattern.test(rig.groups[id]))m=Math.max(m,Math.hypot(...cage.delta.subarray(i*3,i*3+3)))
 });
 return m
}
function approach(speed,angle,x,scene=flat,yaw=angle){
 const c=new Car();
 c.reset(scene===post?4999.7:5000);c.x=x;c.speed=speed;c.gear=speed>20?3:1;
 c.yaw=yaw*Math.PI/180;c.course=angle*Math.PI/180;c.settle(false);
 for(let i=0;i<120&&!c.structure.version;i++)c.step(1/120,{},scene,false);
 assert.ok(c.structure.version>0);
 assert.equal(maxShift(c.structure,/^core$/),0);
 return c
}
const skim=approach(25,6,3.93).structure;
assert.ok(maxShift(skim,/bumper/)<.035&&maxShift(skim,/^roof/)<.001);
const side=approach(9,90,3.98,post,0).structure;
assert.ok(maxShift(side,/^door_R$/)>.09&&maxShift(side,/^door_L$/)<.02);
assert.ok(maxShift(side,/^door_beam_R/)>maxShift(side,/^door_beam_L/)+.07);
const front=approach(25,90,1.9);
assert.ok(maxShift(front.structure,/^front_rail/)>maxShift(approach(8,90,1.9).structure,/^front_rail/)+.15);
assert.ok(maxShift(front.structure,/^rear_rail/)<.003);
assert.ok(front.rigid.hull[0][2]<1.98);
const before=front.structure.delta.slice();
front.settle(true);front.settle(false);
assert.equal(front.structure.flush(),false);
assert.deepEqual(front.structure.delta,before);
const roof=new Structure();roof.hit(.55,1.48,.22,[0,-1,0],34000,'floor');roof.flush();
assert.ok(maxShift(roof,/roof_rail/)>maxShift(roof,/front_rail/)+.04);
const parts=new Set();
buildCar((a,b,c,col,m,w,id)=>{
 parts.add(id);if(w)return;
 for(const v of [a,b,c]){
  const weights=v.skin;
  let sum=0;
  for(let i=0;i<weights.length;i+=2){
   assert.ok(weights[i]<rig.id.length&&weights[i+1]>0);
   sum+=weights[i+1]
  }
  assert.ok(Math.abs(sum-1)<.00001)
 }
});
for(let i=0;i<102;i++)assert.ok(parts.has(i));
for(let i=329;i<394;i++)assert.ok(parts.has(i));
const mesh=createBodyMesh();
assert.ok(mesh.indices.every(i=>i<mesh.base.length/10));
assert.ok(mesh.frameCount<mesh.cabinCount&&mesh.cabinCount<mesh.indices.length);
assert.ok(mesh.update(front));assert.ok(!mesh.update(front));
assert.ok(mesh.vertices.every(Number.isFinite));
assert.ok(mesh.vertices.some((v,i)=>Math.abs(v-mesh.base[i])>.12));
const example=new Car();example.reset(10782.3);example.speed=31;example.gear=4;
example.x=-1.2;example.course=example.yaw=-65*Math.PI/180;example.settle(false);
for(let i=0;i<80;i++)example.step(1/120,{},road,false);
assert.ok(example.structure.maxFrame>.2&&example.structure.maxFrame>example.structure.maxCabin);
assert.ok(mesh.update(example));
example.reset();assert.ok(mesh.update(example));assert.deepEqual(mesh.vertices,mesh.base);
console.log('Passed structure, mount, layer and repair checks for',parts.size,'parts and',mesh.indices.length/3,'triangles');
