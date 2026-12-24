// Accelerated long-duration bedload check. Repeat a short stretch of the
// actual 40 Hz hydraulic fields, never the pebble positions. The final
// residue of a partial period is excluded from hourly comparisons.
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=fs.readFileSync(__dirname+'/../solver.js','utf8')
const {shore,gravel}=Function(source+'\nreturn {shore,gravel}')()
const intensity=+(process.argv[2]||1.39975)
const liquid=shore({first:intensity,power:intensity,gap:4.65,cove:true,train:true,permeability:.026})
const fields=[]
for(let i=0;i<200*28;i++){
 liquid.step()
 if(liquid.tick>200*8&&liquid.tick%5===0){
  const {h,q,s}=liquid
  fields.push({h:h.slice(),q:q.slice(),s:s.slice()})
 }
}
const w={...liquid,...fields[0]},mobile=gravel(w,{every:127}),a=mobile.out
const count=a.length/8
const original=a.slice(),u=(a,i)=>a[i+2]+.008*a[i]**2
const result=[]
for(let hour=0;hour<=4;hour++){
 if(hour)for(let cycle=0;cycle<180;cycle++)for(const state of fields){
   w.h=state.h;w.q=state.q;w.s=state.s
   mobile.update()
 }
 const b=[0,0,0],ab=[0,0,0],n=[0,0,0]
 let edge=0,exported=0
 for(let i=0;i<a.length;i+=8){
   const d=2*a[i+3],k=d<.021?0:d<.038?1:2
   assert(a[i+7]===original[i+7]&&a[i+3]===original[i+3]&&Number.isFinite(a[i+1]))
   const z=u(a,i),dz=z-u(original,i)
   assert(z> -4.8&&z<2.2&&Math.abs(a[i])<11)
   n[k]++;b[k]+=dz;ab[k]+=Math.abs(dz)
   if(z< -2)exported++
   if(Math.abs(z)<1.5)edge++
 }
 const mm=b=>b.map((v,i)=>Math.round(1000*v/n[i]))
 result.push({hour,edge,exported,signedMm:mm(b),absoluteMm:mm(ab)})
}
console.log(JSON.stringify({intensity,count,hydraulicSequenceSeconds:fields.length/40,result,water:liquid.budget()}))
assert(result[4].edge>=result[0].edge*.60)
assert(result[4].absoluteMm[2]<10)
if(intensity>1.3)assert(result[4].absoluteMm[0]>result[4].absoluteMm[2]*5)
