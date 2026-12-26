'use strict'
const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(process.argv[2]||'Camp-Mlaska-34.html','utf8')
const source=JSON.parse(html.match(/^const workerJS=(.*);$/m)[1])
const {makeFroth,NX,NZ,DX,DT,GATE,w}=new Function(
 'self',source+';return {makeFroth,NX,NZ,DX,DT,GATE,w}'
)({postMessage(){}})
const stride=NX+2, vec=()=>new Float64Array(stride*NZ)
const lanes=Array.from({length:NZ},()=>({t1:-1,contact0:-1,contact1:-1,last:0}))
const roll={now:new Float32Array(8*NZ),lanes}
const opt={...w.opt,entrainment:1,shingleFoam:false}
const h=vec(),q=vec(),f=makeFroth(h,vec(),q,stride,opt,vec())
const testRows=[{lane:16,edge:0},{lane:17,edge:.14},{lane:18,edge:.26}]
for(const {lane,edge} of testRows){
  const a=lane*stride+1
  for(let i=0;i<NX;i++)if(GATE+i*DX<=edge){h[a+i]=.02;q[a+i]=.02;f.wet[a+i]=.025}
  f.toe.set([edge,1,.9,a],4*lane)
}
opt.entrainment=0
for(let tick=1;tick<=12;tick++)f.breakWave(tick,roll)
assert(f.freshWet.every(v=>v===0),'old wet stock plus contact is not a new optical cap')
assert.equal(f.births().toe,0)
opt.entrainment=1
for(let tick=13;tick<=60;tick++)f.breakWave(tick,roll)
assert(f.births().toe>0)
const outlines=[]
for(const {lane,edge} of testRows){
 const a=lane*stride+1
 let peak=0,sum=0,moment=0
 for(let i=0;i<NX;i++){
  const id=a+i,v=f.freshWet[id],x=GATE+i*DX
  assert(v<=f.wet[id]+1e-7)
  if(v>0){
   assert(h[id]>0&&x<=edge+1e-9&&x>=edge-.15)
   sum+=v;moment+=v*x
  }
  if(v>f.freshWet[a+peak])peak=i
 }
 assert(sum>0)
 outlines.push({edge,peak:GATE+peak*DX,centroid:moment/sum})
}
for(let i=1;i<outlines.length;i++)assert(outlines[i].centroid>outlines[i-1].centroid+.07)
const a=testRows[1].lane*stride+1
const i=a+Array.from(f.freshWet.slice(a,a+NX)).findIndex(x=>x>0)
const before=f.freshWet[i],pre=f.freshWet[i-1]
assert.equal(pre,0)
opt.entrainment=0
f.reset()
f.advect(i,i-1,i,.01)
f.integrate(i,h[i],DT);f.integrate(i-1,h[i-1],DT)
assert(f.freshWet[i]<before&&f.freshWet[i-1]>0,'fresh stock follows liquid flux, not contact shift')
const birth=f.births().toe
const start=f.freshWet.reduce((a,b)=>a+b,0)
for(let j=61;j<181;j+=2){f.breakWave(j,roll);f.fields(j)}
assert.equal(f.births().toe,birth)
const end=f.freshWet.reduce((a,b)=>a+b,0)
assert(end<start*.17&&f.wet.some(v=>v>0),'new cap fades into ordinary film, without deleting it')
console.log(JSON.stringify({outlines,toeLitres:birth,after600ms:end/start},null,2))
