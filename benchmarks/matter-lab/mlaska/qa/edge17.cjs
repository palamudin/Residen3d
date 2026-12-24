// node qa/edge17.cjs [inlet] [--report]. Read the worker's physical
// publications before any shader or optical film reconstruction.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.join(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const inlet=Number(process.argv.slice(2).find(a=>!a.startsWith('--'))||.91)
const report=process.argv.includes('--report')
const code=read('solver.js')
const {w,roll,advanceTo,snapshot,NZ,NX,PROFILE,mobile,rafts,silt}=Function(code+'\nreturn {w,roll,advanceTo,snapshot,NZ,NX,PROFILE,mobile,rafts,silt}')()
w.opt.first=w.opt.power=inlet
const p=new Float32Array((NZ+1)*PROFILE*8)
const row=PROFILE*8
const history=Array.from({length:NZ},()=>({hit:-1,previous:-5,missing:0,sawWet:false,firstBack:-1}))
const pre={samples:0,airL:0,wet:0,gas:0,film:0}
function stats(){return {samples:0,empty:0,within4cm:0,strongestDrop:0,longestEmptyMs:0}}
const precursor=stats(),impact=stats(),runup=stats(),returning={samples:0,withFilm:0,firstQuarter:0,earlyFilm:0}
let first=-1,cycles=0
const round=x=>+x.toFixed(4)
const worst=[]
for(let tick=400;tick<=2920;tick+=5){
 advanceTo(tick);snapshot(p)
 for(let j=0;j<NZ;j++){
  const h=history[j],l=roll.lanes[j]
  const hit=Math.max(l.contact0,l.contact1)
  if(hit>h.hit){
   h.hit=hit
   h.missing=0;h.sawWet=false;h.firstBack=-1;h.main=l.contact1>=0
   if(first<0||hit<first)first=hit
   cycles++
  }
 }
 if(first<0){
  pre.samples++
  for(let k=0;k<NZ*row;k+=8){
   pre.gas=Math.max(pre.gas,p[k+3])
   pre.wet=Math.max(pre.wet,p[k+5]&255)
   pre.film=Math.max(pre.film,p[k+5]>>8)
  }
  pre.airL=Math.max(pre.airL,Object.values(w.foam.litres()).reduce((a,b)=>a+b,0))
  continue
 }
 for(let j=0;j<NZ;j++){
  const h=history[j],age=w.t-h.hit
  if(h.hit<0||age>3.6)continue
  // Select wet fronts from geometry and velocity, never from foam,
  // projected strike records or the nominal dry crossing. In a fold the
  // foremost wet sample can have a lower index than its receiving face.
  let front=-Infinity,last=-1
  const start=row*j,stop=start+row
  for(let k=start;k<stop;k+=8){
   if(p[k+4]<.0055)continue
   if(p[k+2]>front){front=p[k+2];last=k}
  }
  assert(last>=0&&Number.isFinite(front))
  let nearest=Infinity,wake=0
  for(let k=start;k<stop;k+=8){
   const dx=front-p[k+2]
   if(dx<0||dx>.18||p[k+4]<.0055)continue
   if((p[k+5]&255)>20)nearest=Math.min(nearest,dx)
   wake=Math.max(wake,(p[k+5]>>8)/255)
  }
  // Require advancing geometry and an independent incoming supply.
  // The presentation speed in p[k+6] can contain a synthetic lip boost.
  const lo=j*w.stride+1
  let leading=lo+NX-1
  while(leading>lo&&w.h[leading]<.006)leading--
  let speed=0
  for(let k=Math.max(lo,leading-3);k<=leading;k++)speed=Math.max(speed,w.q[k]/Math.max(.006,w.h[k]))
  const old=h.previous
  h.previous=front
  const wet=(p[last+5]&255)/255,gas=p[last+3]
  const empty=wet<.04&&gas<.04
  // A sheet left from an earlier rush can still sit above the new bore.
  // An outgoing leading sample belongs to that sheet, not to the break.
  // Do not require fresh froth on that water.
  if(age>=.025-1e-6&&age<1.45&&speed>.7&&front>old+.002&&p[last+6]>.05){
   const s=!h.main?precursor:age<.50?impact:runup
   s.samples++
   if(nearest<=.040001)s.within4cm++
   if(empty){
    s.empty++
    h.missing+=25
    s.longestEmptyMs=Math.max(s.longestEmptyMs,h.missing)
    const event={lane:j,time:round(w.t),age:round(age),durationMs:h.missing,front:round(front),speed:round(speed),wet:round(wet),gas:round(gas)}
    if(h.main&&(!worst[j]||worst[j].durationMs<h.missing))worst[j]=event
   }else h.missing=0
   if(h.sawWet)s.strongestDrop=Math.max(s.strongestDrop,round(h.wet-wet))
   h.wet=wet;h.sawWet=true
  }else{
   h.missing=0;h.sawWet=false
   if(age>1.45&&old>front+.002&&speed<.2){
    returning.samples++
    if(wake>.04)returning.withFilm++
    if(h.firstBack<0)h.firstBack=w.t
    if(w.t-h.firstBack<.25){
     returning.firstQuarter++
     if(wake>.04)returning.earlyFilm++
    }
   }
  }
 }
}
const gaps=worst.filter(Boolean).sort((a,b)=>b.durationMs-a.durationMs).slice(0,4)
console.log(JSON.stringify({inlet,first,cycles,pre,precursor,impact,runup,returning,gaps},null,2))
if(report)process.exit(0)
assert(first>0&&cycles>=NZ*2&&pre.samples>10)
assert.equal(pre.gas+pre.wet+pre.film+pre.airL,0,'Air or foam present before first crash')
assert(impact.samples>500&&runup.samples>500)
for(const s of [impact,runup,precursor]){
 assert.equal(s.empty,0,'An advancing post-impact edge lost gas and wet stock')
 assert.equal(s.within4cm,s.samples,'Wet stock lagged behind an advancing edge')
}
assert(returning.firstQuarter>100&&returning.earlyFilm>.90*returning.firstQuarter)
// An upper packet may already contain the touchdown while a frame is
// still just before it. Test both site types at all five packet offsets.
const looseBytes=mobile.out.byteLength,raftBytes=rafts.byteLength
const sample=Function(read('pacing.js')+'\nreturn makeShoreSampler')()(p.byteLength,looseBytes,raftBytes)
for(const second of [0,1])for(let offset=1;offset<=5;offset++){
 const packet=tick=>({tick,buffer:new ArrayBuffer(p.byteLength+NZ*NX+looseBytes+raftBytes+silt.out.byteLength),
  sites:new Float32Array(24*NZ),onset:new Int32Array(2*NZ).fill(-1),surge:0,stones:0})
 const a=packet(400),b=packet(405),lane=15,k=lane*row,m=lane*24+(second?18:12)
 const q=new Float32Array(b.buffer)
 q[k+1]=1;q[k+3]=1;q[k+5]=65535;q[k+7]=1
 b.sites[m+3]=1;b.onset[2*lane+second]=400+offset
 for(const delta of [-.01,0,.01]){
  const tick=400+offset+delta
  if(tick>b.tick)continue
  const result=sample(a,b,tick),f=new Float32Array(result.buffer)
  assert(Math.abs(f[k+1]-(tick-400)/5)<1e-6,'Surface paused at onset')
  for(const value of [f[k+3],f[k+5],f[k+7],result.sites[m+3]]){
   if(delta<0)assert.equal(value,0,'A future impact leaked into an earlier frame')
   else assert(value>0,'Missing onset at the exact impact tick')
  }
 }
}
