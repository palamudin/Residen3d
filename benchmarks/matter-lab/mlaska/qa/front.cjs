// Restore assets first. Run node qa/front.cjs . .91 or use 1.39975 for squall.
// For the old player run node qa/front.cjs ../mlaska10 .91 --baseline.
// The snapshots include the displaced roller, before vertex chop and shading.
// Read the wet and gas signals at mapped vertices, independently of raft bins.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const args=process.argv.slice(2).filter(a=>a!=='--baseline')
const baseline=process.argv.includes('--baseline')
const root=args[0]||path.join(__dirname,'..'),wave=Number(args[1]??.91)
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
const {w,advanceTo,snapshot,PROFILE,NX,NZ,GATE,DX,roll}=new Function(read('solver.js')+';return {w,advanceTo,snapshot,PROFILE,NX,NZ,GATE,DX,roll}')()
assert.equal(typeof w.foam.advanceEdge==='function',!baseline,'Use --baseline only with the 10 solver')
assert.ok(Number.isFinite(wave)&&wave>0)
const terrain=new Function('relief',read('pines.js')+'\n'+read('scene.js')+';return terrain')(new Int16Array(new Uint8Array(fs.readFileSync(path.join(root,'assets/bed'))).buffer))
w.opt.first=w.opt.power=wave
const packet=new Float32Array(PROFILE*(NZ+1)*8)
const stat=v=>{
 const a=v.slice().sort((a,b)=>a-b)
 const p=f=>a.length?Math.round(a[Math.floor((a.length-1)*f)]*1000)/1000:null
 return {median:p(.5),p95:p(.95),max:p(1)}
}
const bands=[.005,.0025].map(cutoff=>({cutoff,plunge:[],runup:[]}))
let dryCells=0,dryStocks=0,activeToes=0,unsupportedToes=0
function checkLiquid(){
 for(let j=0;j<NZ;j++){
  const {wet,drained,fine,coarse,toe}=w.foam
  const first=j*w.stride+1
  for(let i=first;i<first+NX;i++){
   const total=wet[i]+drained[i]+fine[i]+coarse[i]
   if(!Number.isFinite(total)||total<0||total>.31001)throw Error('Invalid air fraction')
   if(w.h[i]<=.0001){dryCells++;if(total!==0)dryStocks++}
  }
  if(toe&&toe[4*j+2]>.001){
   activeToes++
   const i=toe[4*j+3]|0
   // Verify that the detected toe has a connected wet supply and
   // positive discharge. A gap can strand water above an advancing tongue.
   if(i<first||i+2>=first+NX||w.h[i]<=.0001||w.h[i+1]<=.0001||
      w.h[i+2]<.0019||w.q[i]+w.q[i+1]+w.q[i+2]<=0)unsupportedToes++
  }
 }
}
function swash(){
 for(let j=6;j<=34;j++){
  const lane=roll.lanes[j],age=w.t-lane.contact1
  if(lane.contact1<0||age<0||age>1.55)continue
  // Independent selection from height and shoreward momentum, never foam.
  const start=j*w.stride+1
  let k=NX-1
  while(k>0&&w.h[start+k]<.006)k--
  let incoming=0
  for(let n=Math.max(0,k-3);n<=k;n++)incoming=Math.max(incoming,w.q[start+n]/Math.max(.006,w.h[start+n]))
  if(incoming<.65)continue
  const physical=GATE+DX*k
  const rows=bands.map(()=>({edge:-Infinity,source:-Infinity,gas:-Infinity,wet:-Infinity}))
  const first=j*PROFILE*8
  for(let n=first;n<first+8*PROFILE;n+=8){
   const u=packet[n+2],h=packet[n+4]
   if(h<.0025||u<physical-.9)continue
   const x=packet[n],z=u-.008*x*x
   if(packet[n+1]-terrain(x,z)<.002)continue
   const source=packet[n+7],wet=(packet[n+5]&255)/255,gas=packet[n+3]
   for(let b=0;b<bands.length;b++){
    if(h<bands[b].cutoff)continue
    const r=rows[b]
    r.edge=Math.max(r.edge,u)
    if(source>.08)r.source=Math.max(r.source,u)
    if(gas>.08)r.gas=Math.max(r.gas,u)
    if(wet>.08)r.wet=Math.max(r.wet,u)
   }
  }
  const key=age<.5?'plunge':'runup'
  for(let b=0;b<bands.length;b++){
   const {edge,gas,wet,source}=rows[b]
   if(Number.isFinite(edge))bands[b][key].push({edge,physical,gas:edge-gas,wet:edge-wet,source:edge-source})
  }
 }
}
for(let tick=620;tick<=1200;tick+=5){
 advanceTo(tick);snapshot(packet)
 assert(packet.every(Number.isFinite),'Non-finite worker packet')
 checkLiquid();swash()
}
assert(dryCells>0)
assert.equal(dryStocks,0,'Dry solver columns retained liquid-carried air')
if(!baseline){
 assert(activeToes>100)
 assert.equal(unsupportedToes,0,'Disconnected or non-advancing toe')
}
function summarize(band){
 const output={}
 for(const key of ['plunge','runup']){
  const samples=band[key]
  assert(samples.length>100)
  const info={count:samples.length,edgeMinusPhysical_m:stat(samples.map(s=>s.edge-s.physical))}
  for(const kind of ['gas','wet','source']){
   const events=samples.map(s=>s[kind])
   const found=events.filter(Number.isFinite)
   const close=events.filter(n=>n<=DX+.00001).length
   const gaps=stat(found)
   info[kind]={within4cm:close,missing:events.length-found.length,detectedGap_m:gaps}
   if(key==='plunge'&&baseline&&wave>=.9){
    assert(gaps.median>.20&&close<.20*samples.length,'Baseline did not reproduce the old gap')
   }else if(!baseline){
    const target=key==='runup'&&kind==='source'?.85:.94
    assert(close>=target*samples.length,band.cutoff+' m '+key+' '+kind+' coverage '+close+'/'+samples.length)
    assert(gaps.p95<=DX,band.cutoff+' m '+key+' '+kind+' gap p95 '+gaps.p95)
   }
  }
  output[key]=info
 }
 return output
}
console.log(JSON.stringify({
 wave,baseline,signalThreshold:.08,terrainClearance_m:.002,
 controls:{dryCells,dryStocks,activeToes:baseline?null:activeToes,unsupportedToes:baseline?null:unsupportedToes},
 cutoff_m:bands[0].cutoff,summary:summarize(bands[0]),
 thinCutoff_m:bands[1].cutoff,thin:summarize(bands[1])
},null,2))
