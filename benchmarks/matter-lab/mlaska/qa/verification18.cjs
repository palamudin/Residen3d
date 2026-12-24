// node qa/verification18.cjs [demo-directory] [inlet strength] [seconds]
// Profile-space diagnostic, before vertex chop, spray geometry and pixel shading.
// No touchdown clocks, fold phase or onset flags enter the event detector.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.argv[2]||path.join(__dirname,'..')
const gain=Number(process.argv[3]||.91),seconds=Number(process.argv[4]||15)
const code=fs.readFileSync(path.join(root,'solver.js'),'utf8')
const {w,advanceTo,snapshot,NX,NZ,PROFILE,DX,GATE}=Function(code+';return {w,advanceTo,snapshot,NX,NZ,PROFILE,DX,GATE}')()
w.opt.first=w.opt.power=gain
const p=new Float32Array((NZ+1)*PROFILE*8)
const tracks=Array.from({length:NZ},()=>({events:[],samples:[],up:false}))
const gauge=Math.round((-2.5-GATE)/DX)
assert(gauge>=0&&gauge<NX)
for(let tick=5;tick<=seconds*200;tick+=5){
 advanceTo(tick);snapshot(p)
 for(let j=0;j<NZ;j++){
  // A rising, shoreward-moving column well before overturn defines a passage.
  const tr=tracks[j],a=w.stride*j+1+gauge
  const up=w.h[a]+w.bed[a]>.055&&w.q[a]>.16*w.h[a]
  if(up&&!tr.up&&(!tr.events.length||tick-tr.events.at(-1)>400))tr.events.push(tick)
  tr.up=up
  // Use the displaced y, not the undisplaced depth grid, to measure the crest.
  // Omit exposed gravel, thin wet sheet and the inlet blend from the search.
  let crest=-Infinity,u=0,high=-Infinity,gas=0,wetY=-Infinity
  for(let k=j*PROFILE*8;k<(j+1)*PROFILE*8;k+=8){
   const y=p[k+1],x=p[k+2],h=p[k+4]
   if(x< -3.84||x>.60||h<.0055)continue
   if(h>.045&&y>crest){crest=y;u=x}
   // Only projected *active* work supported by gas or wet stock.
   // A draining lattice and scattered bubbles alone are legitimate residue.
   const stock=Math.max(p[k+3],(p[k+5]&255)/255)
   if(h>.045&&(p[k+5]&255)>63)wetY=Math.max(wetY,y)
   if(p[k+7]>.02&&stock>.05&&y>high){high=y;gas=stock}
  }
  assert(Number.isFinite(crest))
  tr.samples.push({tick,crest,u,high,gas,wetY})
 }
}
const round=x=>Math.round(x*1000)/1000
const results=[]
for(let j=0;j<NZ;j++){
 const {samples,events}=tracks[j]
 for(const [wave,tick] of events.entries()){
  if(tick+260>seconds*200)continue
  const s=samples.filter(a=>a.tick>=tick&&a.tick<=tick+440)
  const hit=s.find(a=>a.gas>0)
  if(!hit){results.push({wave,j,missing:true});continue}
  // The following 600 ms include the main face even if a small lip arrived
  // first. Compare only to the wet shoulder, never a thin film high on land.
  const peak=s.filter(a=>a.tick<=hit.tick+120).reduce((a,b)=>b.crest>a.crest?b:a)
  const rise=peak.crest-hit.crest
  const gap=hit.crest-hit.high
  results.push({wave,j,t:hit.tick/200,crest:round(hit.crest),u:round(hit.u),
    highestAir:round(hit.high),stock:round(hit.gas),peak:round(peak.crest),
    leadMs:5*(peak.tick-hit.tick),rise:round(rise),gap:round(gap),
    wetBefore:s.some(f=>f.tick<hit.tick&&f.crest>.125&&f.wetY>f.crest-.03),
    early:peak.tick>hit.tick&&rise>.05,painted:hit.crest>.10&&gap<=.03})
 }
}
function stats(rows){
 const a=rows.filter(r=>!r.missing)
 return {passages:rows.length,missing:rows.length-a.length,
  wetBefore:a.filter(r=>r.wetBefore).length,stillRising5cm:a.filter(r=>r.early).length,instantTop3cm:a.filter(r=>r.painted).length,
  maxRise:Math.max(0,...a.filter(r=>r.leadMs>0).map(r=>r.rise)),
  maxLeadMs:Math.max(0,...a.map(r=>r.leadMs))}
}
const waves=[...new Set(results.map(r=>r.wave))].map(w=>stats(results.filter(r=>r.wave===w)))
const worst=results.filter(r=>!r.missing&&r.leadMs>0).sort((a,b)=>b.rise-a.rise)[0]
const painted=results.find(r=>r.painted)
console.log(JSON.stringify({gain,seconds,waves,total:stats(results),worst,painted},null,2))
assert(results.length>0,'No incident swells reached the gauge')

if(!process.argv[2]){
 const r=stats(results)
 assert.equal(r.passages,3*NZ)
 assert.equal(r.missing,0)
 assert.equal(r.instantTop3cm,0)
 assert.equal(r.stillRising5cm,0)
 assert.equal(r.wetBefore,0)
}
