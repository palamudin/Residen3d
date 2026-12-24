// Stress the 16-entry budget with a high inlet, double air and long-lived
// foam. Check that clipped candidates don't change the three best weights
// used by the shader over a subgrid spanning every saturated bin.
const fs=require('node:fs'),assert=require('node:assert/strict')
const worker={}
let frame
worker.postMessage=m=>frame=m
const {rafts}=new Function("self",fs.readFileSync(__dirname+"/../solver.js","utf8")+";return {rafts}")(worker)
let maxMissingFraction=0
let peakBlocks=0,spilled=0,peak=0,clipped=0,fullBins=0,tested=0,missed=0,missedThird=0,peakOverlap=0
const wave=1.55,entrainment=2,halfLife=6
worker.onmessage({data:{wave,entrainment,halfLife,tick:550}})
for(let tick=552;tick<=3200;tick+=2){
 worker.onmessage({data:{buffer:frame.buffer}})
 worker.onmessage({data:{tick}})
 const stats=frame.rafts
 peak=Math.max(peak,stats.active);peakBlocks=Math.max(peakBlocks,stats.blocks);spilled+=stats.overflow;clipped+=stats.pruned
 if(!stats.overflow)continue
 const m=rafts.records
 const bin=new Uint16Array(frame.buffer,frame.buffer.byteLength-32768-rafts.byteLength,rafts.binBytes/2)
 for(let i=0;i<96*56;i++){
  const o=i*16
  if(!bin[o+15])continue
  const x=i%96*.25-12,z=Math.floor(i/96)*.25-7
  const candidates=[]
  for(let j=0;j<m.length;j+=12){
    if(m[j+3]<=0)continue
    const dx=Math.max(0,x-m[j],m[j]-x-.25),dz=Math.max(0,z-m[j+1],m[j+1]-z-.25)
    if(dx*dx+dz*dz<m[j+2]*m[j+2])candidates.push(j)
  }
  peakOverlap=Math.max(peakOverlap,candidates.length)
  if(candidates.length<17)continue
  fullBins++
  const candidatesInTile=new Set(bin.subarray(o,o+16))
  if(bin[o+15]>=32768){
    const extra=new Uint16Array(frame.buffer,frame.buffer.byteLength-32768-8192+32*(bin[o+15]-32768),16)
    for(const id of extra)candidatesInTile.add(id)
  }
  for(let v=0;v<=8;v++)for(let u=0;u<=8;u++){
    let a=0,b=0,c=0,out=0,total=0,lost=0
    for(const j of candidates){
       const w=m[j+3]*(1-((x+u/32-m[j])**2+(z+v/32-m[j+1])**2)/m[j+2]**2)
       if(w<=0)continue
       total+=w**6
       if(!candidatesInTile.has(1+j/12)){out=Math.max(out,w);lost+=w**6}
       else if(w>a){c=b;b=a;a=w}
       else if(w>b){c=b;b=w}
       else if(w>c)c=w
    }
    if(total>0)maxMissingFraction=Math.max(maxMissingFraction,lost/total)
    missed+=+(out>b)
    missedThird+=+(out>c)
    tested++
  }
 }
}
console.log(JSON.stringify({wave,entrainment,halfLife,peak,peakBlocks,spilled,clipped,fullBins,peakOverlap,tested,missed,missedThird,maxMissingFraction},null,2))
assert.ok(peak<3072)
assert.ok(tested>0&&peakBlocks>0&&clipped===0)
assert.equal(missed,0)
assert.equal(missedThird,0)
