// Deterministic presentation schedules. No GPU, adapter or display is assumed.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {makeFrameClock,frameAudit}=Function(fs.readFileSync(path.join(__dirname,'..','frame.js'),'utf8')+
  '\nreturn {makeFrameClock,frameAudit}')()
const stat=(a,q)=>a.slice().sort((a,b)=>a-b)[Math.ceil(a.length*q)-1]
const view=t=>{const p=new Float32Array(68);p[19]=p[51]=t;return p}
function setup(){
 const jobs=[],returned=[]
 const c=makeFrameClock(n=>jobs.push(n),p=>returned.push(p.tick))
 const flush=()=>{
   while(jobs.length){
     assert.equal(jobs.length,1)
     c.push({tick:jobs.shift()})
   }
 }
 c.fill();flush()
 assert.equal(c.ready,true)
 return {c,flush,returned}
}
for(const fps of [60,120,144,240]){
 for(const rate of [1,.5,.2]){
   const {c,flush,returned}=setup(),audit=frameAudit(),n=20*fps
   const steps=rate*200/fps
   for(let j=0;j<n;j++){
     const t=c.advance(steps)/200
     assert(c.lower.tick<=c.tick&&c.upper.tick>=c.tick)
     const dive=j>=fps&&j<2*fps
     audit.record(view(t),dive?null:view(t),dive,t,c.solved,steps)
     flush()
   }
   const report=audit.report(stat)
   assert(Math.abs(c.tick-550-4000*rate)<1e-6)
   assert.equal(report.draws,n)
   assert.equal(report.mirrorDraws,n-fps)
   for(const key of ['heldAnimationFrames','solverLimitedFrames','unpairedOrStale','maxUniformSkewMs'])assert.equal(report[key],0,key)
   assert(returned.every((tick,i)=>tick===550+5*i))
 }
}
const {c,flush}=setup(),audit=frameAudit()
for(let j=0;j<30;j++){
 const t=c.advance(2)/200
 assert(c.tick<=c.solved)
 audit.record(view(t),view(t),false,t,c.solved,2)
}
assert.equal(audit.report(stat).heldAnimationFrames,0,'no repeated poses over a 300 ms stall')
assert(audit.report(stat).solverLimitedFrames>0)
assert(c.tick<c.solved)
const before=c.tick
flush()
assert.equal(c.advance(0),before,'worker arrival must not move a paused picture')
const recovered=c.advance(1)
assert(recovered>before&&recovered<=before+1,'no catch-up leap')
assert.throws(()=>c.selectTick(c.solved+1))
for(let j=0;j<120;j++){flush();c.advance(1)}
const prior=c.tick
assert(Math.abs(c.advance(1)-prior-1)<1e-5)
audit.record(view(7),view(7),false,7,1400,1)
audit.record(view(7),view(7),false,7,1400,1)
assert.equal(audit.report(stat).heldAnimationFrames,1)
audit.record(view(7),view(6.75),false,7,1400,1)
audit.record(view(7),null,false,7,1400,1)
assert.equal(audit.report(stat).unpairedOrStale,2)
assert.equal(audit.report(stat).maxUniformSkewMs,250)
console.log('PASS  12 schedules, 60–240 Hz, 3 playback speeds, dives, pauses, starvation, recovery, stale/missing mirror detection')
