// Run with node qa/press.cjs from the release directory.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {grounds,groundCore,groundApply,groundSample,groundCam,groundCamera}=
 new Function(fs.readFileSync('src/terrain.js','utf8')+';return {grounds,groundCore,groundApply,groundSample,groundCam,groundCamera}')();
const sim=groundCore(fs.readFileSync('src/ground.wasm'));
function run(id,count){
 sim.reset(id,218,grounds[id][1][10],0);
 const path=groundSample(3);
 for(let j=0;j<count;j++){groundApply(sim,path,120);sim.w.relax(18)}
 groundCamera(sim,groundCam(),800,480,id,120);
 sim.w.refresh(1);
 let max=0,min=0;
 for(let i=0;i<sim.field.length;i+=8){
  min=Math.min(min,sim.field[i+7]*5);max=Math.max(max,sim.field[i+7]*5);
  assert(sim.field[i]>0&&sim.field[i]<=112)
 }
 const m=sim.stats;
 assert(Math.abs(m[2])<.05&&Math.abs(m[3])<.05);
 assert(Math.abs(m[6]+min)<.001&&Math.abs(m[7]-max)<.001);
 return [m[6],m[7],m[22]]
}
console.log('material,rut_mm,ridge_mm,pore_closure_L');
for(let id=0;id<grounds.length;id++){
 const a=run(id,1);
 const record=sim.field.slice();
 const two=run(id,2);
 assert(two[2]>=a[2]-.001);
 const before=run(id,0);assert(before.every(n=>Math.abs(n)<1e-5));
 assert.deepEqual(run(id,1),a);assert.deepEqual(sim.field,record);
 if(id===7)assert(a.every(n=>n===0));
 console.log([grounds[id][0],...a.map(x=>x.toFixed(4))].join(','))
}
