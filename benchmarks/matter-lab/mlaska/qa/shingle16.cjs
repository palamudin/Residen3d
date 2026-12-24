// Run node qa/shingle16.cjs. Replays the worker's 40 Hz grain step
// against isolated current pulses, then the through-going liquid solve.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const file=path.join(__dirname,'..','solver.js')
const source=fs.readFileSync(file,'utf8')
const {gravel,shore}=Function(source+'\nreturn {gravel,shore}')()
const w=shore({oblique:0})
const flow=(speed,depth=.095,lateral=0)=>{
 w.h.fill(depth);w.q.fill(depth*speed);w.s.fill(depth*lateral)
}
const cross=(a,j)=>a[j+2]+.008*a[j]**2
function inspect(a){
 let lo=Infinity,hi=-Infinity
 for(let j=0;j<a.length;j+=8){
  const u=cross(a,j)
  lo=Math.min(lo,u);hi=Math.max(hi,u)
  assert(Math.abs(a[j])<11&&u> -4.8&&u<2.2)
  assert(Number.isFinite(a[j+1])&&Number.isFinite(a[j+6]))
 }
 return [lo,hi]
}
function stats(a,b){
 const sums=[0,0,0],spin=[0,0,0],n=[0,0,0]
 for(let j=0;j<a.length;j+=8){
  const d=2*a[j+3],k=d<.021?0:d<.038?1:2
  sums[k]+=cross(b,j)-cross(a,j)
  spin[k]+=Math.abs(b[j+6]-a[j+6])
  n[k]++
  for(const f of [3,4,5,7])assert.equal(a[j+f],b[j+f])
 }
 return {mm:sums.map((q,k)=>1000*q/n[k]),spin:spin.map((q,k)=>q/n[k])}
}
flow(0)
const full=gravel(w),subset=gravel(w,{every:127}),zero=full.out.slice()
assert.equal(full.out.length,28672*8)
assert.throws(()=>gravel(w,{every:0}))
inspect(full.out)
function advance(n){
 for(let i=0;i<n;i++){full.update();subset.update()}
 for(let i=0;i<subset.out.length;i+=8)
  for(let f=0;f<8;f++)assert.equal(subset.out[i+f],full.out[i*127+f])
}
advance(5)
assert.deepEqual(full.out,zero)
flow(1.65,.09,.32)
advance(10)
const forward=full.out.slice(),push=stats(zero,forward)
assert(push.mm[0]>2*push.mm[1]&&push.mm[1]>3*push.mm[2])
assert(push.mm[0]>50&&push.mm[2]<8&&push.spin[0]>push.spin[1]&&push.spin[1]>push.spin[2])
assert(full.read().active>2000)
flow(0,0)
const before=full.out.slice()
advance(1)
assert(cross(full.out,8)>cross(before,8))
advance(15)
assert.equal(full.read().active,0)
assert(full.read().deposited>1000)
const dropped=full.out.slice()
advance(25)
assert.deepEqual(full.out,dropped)
flow(-1.72,.11,-.21)
advance(15)
const back=stats(dropped,full.out)
assert(back.mm[0]<-60&&back.mm[2]>-14)
inspect(full.out)
console.log('PASS  still water, size selectivity, momentum, dry deposition, reversal, exact subset', {push,back})
const live=shore({train:true,first:.91,power:.91,gap:4.65,cove:true,permeability:.026,foam:true}),beach=gravel(live,{every:127})
let peak=0,step=0,turn=0
const prev=beach.out.slice()
for(let tick=1;tick<=1800;tick++){
 live.step()
 if(tick%5)continue
 beach.update()
 const a=beach.out
 inspect(a)
 for(let j=0;j<a.length;j+=8){
  step=Math.max(step,Math.hypot(a[j]-prev[j],a[j+2]-prev[j+2]))
  turn=Math.max(turn,Math.abs(a[j+6]-prev[j+6]))
 }
 peak=Math.max(peak,beach.read().active)
 prev.set(a)
}
assert(step>.001&&step<.035&&turn<Math.PI&&peak>12)
console.log('PASS  9 s live swash, bounded motion and interpolation', {peak,step,turn})
