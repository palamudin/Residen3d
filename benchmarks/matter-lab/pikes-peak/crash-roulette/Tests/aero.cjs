// Exercise both geometry paths using the embedded mesh and the production morph code.
// The command recorder checks index selection without claiming graphics timings.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const h=fs.readFileSync(process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const setup=h.slice(h.indexOf('let driveCarBytes;'),h.indexOf('// Build each aggregate plane'));
const asset=require('node:zlib').gunzipSync(Buffer.from(h.match(/"car":\s*"([^"]+)"/)[1],'base64'));
const {createBodyMesh,Structure,createGpuBody,skinList}=new Function('asset','globalThis','GPUBufferUsage',setup+'driveCarBytes=restoreBody(asset);'+sim+';return {createBodyMesh,Structure,createGpuBody,skinList}')(asset,{},{INDEX:1,VERTEX:2,STORAGE:4});
const counts=[];
function validate(gpu){
 const m=createBodyMesh(gpu),{base,aero,indices,source,data}=m;
 assert.equal(aero.length,7);
 assert.equal((indices.length+aero[6].length)/3,gpu?179170:149300);
 if(gpu)assert.equal((m.detail.length+aero[6].length)/3,262050);
 assert(base.every(Number.isFinite));
 const panels=skinList(data,source);
 const loose=new Map(Array.from(panels,x=>[x&0xffffff,x>>>24]));
 // Each kit has its own trunk silhouette, aero and running gear.
 let rows=[];
 for(let k=0;k<7;k++){
  const a=aero[k],row={k,tris:a.length/3,wing:0,flaps:0,nose:0,hoops:0,tail:0};
  assert(a.length>0&&a.length%3===0);
  if(gpu)counts.push(a.length);
  for(const i of a){
   assert(i>=0&&i<source.length);
   const j=source[i];assert(j>0&&j<m.samples);
   const part=data[j*16+3];
   const [x,y,z]=base.subarray(i*10,i*10+3);
   if(part===334&&y>1.144&&z< -1.94){
    assert.equal(loose.get(i),3);row.wing++;
   }
   if([341,362].includes(part)&&y<.4&&base[i*10+6]>.99&&base[i*10+7]>.28&&base[i*10+7]<.29){
    assert.equal(loose.get(i),part===341?0:1);row.hoops++;
   }
   if([380,381,356,357].includes(part)&&y<.12)row.flaps++;
   if(part===341&&z>2.31&&Math.abs(x)<.2&&y<.2)row.nose++;
   if(part===363&&y<.25&&base[i*10+9]===14)row.tail++;
  }
  assert.equal(row.wing>0,k!==3);
  assert.equal(row.hoops>0,k===3);
  assert.equal(row.flaps>0,[1,4].includes(k));
  assert.equal(row.nose>0,[0,2,6].includes(k));
  assert.equal(row.tail>0,k===2);
  rows.push(row);
 }
 console.log(gpu?'WebGPU':'Lite','ranges with stock last. Triangles',rows.map(r=>r.tris).join(', '));
 const structure=new Structure(),car={structure};
 structure.hit(0,.45,2.23,[0,0,-1],164000,'block');
 structure.hit(0,.6,-2.26,[0,0,1],188000,'block');
 m.update(car);
 assert(m.vertices.every(Number.isFinite));
 // Every hidden kit must already be deformed when a pickup reveals it.
 for(const rrKit of [0,3,1,2,4,5,0]){
  car.rrKit=rrKit;assert.equal(m.update(car),false);
  let front=0,back=0;
  for(const i of aero[rrKit]){
   const part=data[source[i]*16+3],z=base[10*i+2],dz=m.vertices[10*i+2]-z;
   if(part===341&&z>2&&dz<-.04)front++;
   if((part===362||part===334)&&z< -2&&dz>.04)back++
  }
  assert(front>20&&back>20,'deformation missing in kit '+rrKit);
 }
 m.update({structure:new Structure()});
 assert.deepEqual(m.vertices,base)
}
async function run(){
 validate(true);validate(false);
 const api={
  createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),
  createComputePipelineAsync:async()=>({})
 };
 const body=await createGpuBody(api,(size,usage,data)=>({size,usage,data}));
 let bound,last,total;
 const pass={setIndexBuffer:b=>bound=b,setVertexBuffer(){},drawIndexed:n=>{last=n;total+=n;assert(n*4<=bound.size)}};
 for(const rrKit of [0,1,4,5,2,3,1,-1,undefined]){
  const car={rrKit};body.update(null,null,car);const k=rrKit>=0?rrKit:6;
  total=0;assert.equal(body.draw(pass,0),2);assert.equal(last,counts[k]);
  const normal=total;
  total=0;body.draw(pass,0,true,true);assert.equal(total-normal,3*(262050-179170));
  assert.equal(body.draw(pass,1),1);
  for(const shadow of [true,false]){
   total=0;assert.equal(body.rival(pass,{car},shadow),2);assert.equal(last,counts[k]);assert.equal(total,normal);
   assert.equal(body.rival(pass,{car,shell:true},shadow),3);assert.equal(last,counts[k]);
  }
 }
 console.log('PASS. Stock range counts, all kits, attached trim, lights, fronts, flaps, recovery hoops, damage, swaps, reset, peers and shadow commands.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
