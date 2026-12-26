const assert=require("node:assert/strict"),fs=require('fs')
const read=fs.readFileSync(process.argv[2],'utf-8')
const worker=read.includes('<!doctype html>')?JSON.parse(read.match(/^const workerJS=(.*);$/m)[1]):read
const {shore,seaCycle}=new Function('self',worker+';return {shore,seaCycle}')(undefined)
for (const level of [-.12,0,.12]){
 const w=shore({oblique:0,cove:true,first:0,power:0,level})
 for (let n=0;n<200;n++)w.step()
 let edge=-Infinity,maxq=0
 for(let k=1;k<289;k++){
  const i=20*w.stride+k
  maxq=Math.max(maxq,Math.abs(w.q[i]))
  if(w.h[i]>.001)edge=-4.8+(k-1)*.04
 }
 console.log('Still level / edge / peak discharge',level,edge.toFixed(3),maxq)
 assert(maxq<1e-8);assert(Math.abs(edge-level/.125)<.09)
}
const opt={level:0,current:0},tide=seaCycle(opt)
tide.configure({speed:600,extent:.12})
for(let j=0;j<4;j++){
  for(let k=0;k<3726;k++)tide.step(.005)
  console.log('Quarter ',j+1,tide.sample().map(x=>x.toFixed(4)))
  assert(Math.abs(opt.level-[-.12,0,.12,0][j])<1e-7)
  if(j===1)assert(opt.current>.95)
  if(j===3)assert(opt.current<-.95)
}
tide.configure({extent:0})
for(let i=0;i<2200;i++)tide.step(.005)
assert.equal(Math.abs(opt.level)+Math.abs(opt.current),0)
console.log('PASS static tide, full cycle, direction and zero amplitude')
