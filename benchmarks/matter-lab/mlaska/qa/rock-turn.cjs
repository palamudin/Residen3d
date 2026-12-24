// Run node qa/rock-turn.cjs. Isolate an impulse in a straight 12 cm flume.
// The control has identical boundary flux and no submerged obstacles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const local=path.join(__dirname,'..','solver.js')
const source=fs.readFileSync(local,'utf8')
const {shore,outcrops,NX,NZ,DX,GATE}=Function(source+'\nreturn {shore,outcrops,NX,NZ,DX,GATE}')()
assert.equal(outcrops.length,5)
for(const direction of [1,-1]){
 function setup(cove){
  const w=shore({cove,slope:0,oblique:0,brake:0,friction:0,permeability:0,first:0,power:0})
  w.h.fill(.12)
  w.q.fill(.12*direction)
  return w
 }
 const a=setup(true),b=setup(false),initial=a.volume()
 a.step();b.step()
 assert.equal(a.budget().nsub,1)
 assert.deepEqual(a.h,b.h) // First impulse changes only momentum.
 assert(b.s.every(v=>v===0))
 let cells=0,kinetic=0,loss=0,peak=0
 for(const [x,z,r] of outcrops){
  const center=z+.008*x*x
  let left=0,right=0
  for(let j=0;j<NZ;j++){
   const side=(j-NZ/2)*.60-x
   if(Math.abs(side)>.30+1.4*r)continue
   for(let k=0;k<NX;k++){
    const du=GATE+k*DX-center,i=j*a.stride+k+1
    if(Math.abs(du)>1.6*r||a.s[i]===0)continue
    assert(du*direction<0,'only the upstream side is loaded')
    assert(side*a.s[i]>0,'lateral impulse must point away from the centre')
    assert(a.q[i]*direction>=0&&Math.abs(a.q[i])<Math.abs(b.q[i]))
    const before=.5*b.q[i]**2/b.h[i],after=.5*(a.q[i]**2+a.s[i]**2)/a.h[i]
    assert(after<before,'rock interaction added kinetic energy')
    cells++;kinetic+=before;loss+=before-after
    const v=a.s[i]/a.h[i]
    left=Math.min(left,v);right=Math.max(right,v);peak=Math.max(peak,Math.abs(v))
   }
  }
  assert(left<-.001&&right>.001,'missing a current branch at x='+x)
 }
 assert.equal(cells,a.s.filter(v=>v!==0).length)
 // Let the redirected discharges enter subsequent conservative face fluxes.
 for(let n=0;n<9;n++){a.step();b.step()}
 assert(a.h.some((h,i)=>Math.abs(h-b.h[i])>1e-6))
 const budget=a.budget(),residual=a.volume()-initial-budget.net
 assert.equal(budget.clamped,0)
 assert(Math.abs(residual)<1e-10&&Math.abs(a.volume()-b.volume())<1e-10)
 console.log('PASS',direction>0?'uprush':'return', {rocks:outcrops.length,cells,
  peakLateralMS:peak,firstImpulseLossFraction:loss/kinetic,residualM3:residual})
}
