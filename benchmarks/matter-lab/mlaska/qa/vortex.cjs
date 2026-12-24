// node qa/vortex.cjs [path-to-demo]
// A prescribed finite-core vortex with both senses of rotation. Compare
// true differential turning in the carrier to a rigid-body control.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.argv.slice(2).find(a=>a!=='--verify')||path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
const {w,DT,DX,DZ,GATE,NX,NZ,makeRafts}=new Function(read('solver.js')+';return {w,DT,DX,DZ,GATE,NX,NZ,makeRafts}')()
const z0=.48,speed=2,ticks=120
function run(sign,core){
 const vec=()=>new Float64Array(w.h.length)
 const q=vec(),s=vec(),h=vec().fill(.08),foam={wet:vec(),drained:vec(),source:vec()}
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
   const k=j*w.stride+i+1,x=.60*(j-NZ*.5),z=GATE+i*DX-.008*x*x-z0
   const spin=sign*speed/(core?1+(x*x+z*z)/(core*core):1)
   const u=-spin*z,v=spin*x
   q[k]=h[k]*(v+.016*x*u);s[k]=h[k]*u*DZ/.60
   if(Math.abs(x)<.9&&Math.abs(z)<.7)foam.drained[k]=.03
 }
 const sim=makeRafts({h,s,q,foam,stride:w.stride},false)
 assert(sim.seed(0,z0))
 const slot=(sim.records.findIndex((v,i)=>i%12===3&&v>0)-3)/12
 assert(slot>=0)
 const m=sim.records.subarray(12*slot,12*slot+12),seed=m[8]
 const twist=()=>sim.sheet?.[8*slot+4]??null
 const [a,b,c,d]=m.slice(4,8)
 for(let k=0;k<ticks;k++)sim.step()
 // Polar rotation of F=M(t)^-1 M(0), cancelling the common determinant.
 // Use the full frame as a finite core can be sheared by grid sampling.
 const [A,B,C,D]=m.slice(4,8)
 const angle=Math.atan2(A*c-C*a+B*d-D*b,D*a-B*c-C*b+A*d)
 const result={sign,coreRadius_m:core,centreTurn_rad:angle,curl:m[11],differentialTwist:twist()}
 q.fill(0);s.fill(0)
 for(let k=0;k<ticks;k++)sim.step()
 assert.equal(seed,m[8]);assert(m[3]>.95)
 result.heldTwist=twist()
 return result
}
const solid=[1,-1].map(sign=>run(sign,null)),vortex=[1,-1].map(sign=>run(sign,.15))
const checks={
 rotates:solid.every(p=>Math.abs(p.centreTurn_rad-speed*ticks*DT*p.sign)<.08),
 rigidUntwisted:solid.every(p=>p.differentialTwist!==null&&Math.abs(p.differentialTwist)<.01),
 signedDifferential:vortex.every(p=>p.sign*p.differentialTwist>.06),
 symmetric:Math.abs(vortex[0].differentialTwist+vortex[1].differentialTwist)<.015,
 retained:vortex.every(p=>p.sign*p.heldTwist>.9*Math.abs(p.differentialTwist))
}
console.log(JSON.stringify({centreSpin_rad_s:speed,duration_s:ticks*DT,hold_s:ticks*DT,solid,vortex,checks},null,2))
if(process.argv.includes('--verify'))for(const [name,ok] of Object.entries(checks))assert(ok,name)
