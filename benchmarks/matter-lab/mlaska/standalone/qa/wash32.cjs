'use strict'
// Exact worker forcing sweep and explicit translating thin-sheet fixture.
const fs=require('node:fs'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const text=fs.readFileSync(process.argv[2]||'Camp-Mlaska-32.html','utf8')
const take=n=>JSON.parse(text.match(new RegExp('^const '+n+'=(.*);$','m'))[1])
const start=text.indexOf('function shorePacking('),end=text.indexOf('// Keep the solver clock',start)
const bake=new Function(text.slice(start,end)+';return shorePacking')()
let model
const world={postMessage(x){model=x}}
new Function('self',take('worldJS'))(world)
world.onmessage({data:Uint8Array.from(zlib.gunzipSync(Buffer.from(take('assets').bed,'base64'))).buffer})
const packing=bake(model.packing)
const code=take('workerJS')
const unpack=()=>new Function(code+';return {w,roll,shore,DX,DZ,DT,NX,NZ,GATE,makeFroth};')()
const rows=[]
for(const amplitude of [.25,.45,.58,.72,.91,1.42]){
 const {w,roll,NZ,NX,DX,GATE,DT}=unpack()
 w.opt.first=w.opt.power=amplitude
 w.foam.setShingle(packing)
 let peak=0,withoutAnyLip=0,previous=0,noLipPeak=0,hadLipTicks=0;const slices=[]
 for(let tick=1;tick<=1600;tick++){
   w.step()
   if(!(tick&1))roll.step()
   w.foam.breakWave(tick,roll)
   const born=w.foam.births().shingle
   const liters=born-previous;previous=born
   if(w.foam.onset.some(x=>x>=0))hadLipTicks++
   else{withoutAnyLip+=liters;noLipPeak=Math.max(noLipPeak,liters)}
   peak=Math.max(peak,liters)
   if(tick%100===0){
     let wet=0,film=0,birth=0
     for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
       const u=GATE+k*DX,i=j*w.stride+1+k,h=w.h[i]
       if(u< -1.6||u>2.3||h<.003)continue
       wet++
       if(w.foam.shingleBirth[i]>.1)birth++
       if(h*(w.foam.wet[i]+w.foam.drained[i])>.00035)film++
     }
     slices.push({time:tick*DT,wet,film,birth})
   }
 }
 rows.push({amplitude,peak,births:w.foam.births(),withoutAnyLip,noLipPeak,hadLipTicks,
   peakActiveBirthFraction:Math.max(...slices.map(r=>r.birth/Math.max(1,r.wet))),
   peakFilmFraction:Math.max(...slices.map(r=>r.film/Math.max(1,r.wet))),slices})
}
console.log('Natural fixed forcing',JSON.stringify(rows,null,2))
// A finite clear water sheet flows through real reconstructed packing.
// Initialize the live shore state; no breaker geometry or timer is injected.
// The actual solver is advanced (including pressure, infiltration and
// momentum loss), and its post-step fields alone control the births.
function sheet(speed){
 const {shore,DX,DZ,DT,NX,NZ,GATE}=unpack()
 const w=shore({cove:true,postImpact:true,train:false,foam:true,first:0,power:0,permeability:.012})
 w.foam.setShingle(packing)
 const lanes=Array.from({length:NZ},()=>({t1:-1,t0:-1,contact0:-1,contact1:-1,last:0}))
 const now=new Float32Array(8*NZ)
 for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
   const i=j*w.stride+k+1,u=GATE+k*DX
   if(u>=-.66&&u<=.49){
     const bump=Math.min(1,(u+.66)*12,(.49-u)*12)
     const h=Math.max(w.h[i],.017*bump)
     w.h[i]=h;w.q[i]=speed*h*bump
   }
 }
 for(let tick=1;tick<=100;tick++){
   w.step();w.foam.breakWave(tick,{lanes,now})
 }
 assert(w.foam.onset.every(x=>x<0))
 let patches=0,retreat=0
 for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
   const i=j*w.stride+k+1
   if(w.foam.shingleBirth[i]>.03)patches++
   if(w.q[i]<0&&w.foam.wet[i]>.01)retreat++
 }
 return {births:w.foam.births(),patches,retreat}
}
const gently=sheet(.14),strong=sheet(1.02),back=sheet(-.78)
console.log('Non-overturning initial sheet',JSON.stringify({gently,strong,back},null,2))
assert(strong.births.shingle>.025)
assert(strong.births.shingle>3*gently.births.shingle)
assert(strong.patches>30&&strong.patches>3*gently.patches)
assert(back.births.shingle<.07*strong.births.shingle)
