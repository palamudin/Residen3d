// From the demo directory: node qa/strain.cjs [other-demo-path] [wave] [--verify]
// Compare persistent film coordinates to prescribed flows and material
// tracers in the real swash. This test does not exercise optical shading.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const args=process.argv.slice(2).filter(a=>a!=='--verify')
const root=args[0]||path.resolve(__dirname,'..'),wave=Number(args[1]||.91)
assert(Number.isFinite(wave)&&wave>0)
const code=fs.readFileSync(path.join(root,'solver.js'),'utf8')
const {w,rafts,advanceTo,makeRafts,DT,DZ,GATE,DX,NX,NZ}=new Function(code+'\nreturn {w,rafts,advanceTo,makeRafts,DT,DZ,GATE,DX,NX,NZ}')()
w.opt.first=w.opt.power=wave
const round=v=>+v.toFixed(6),identity=[1,0,0,1]
const det=([a,b,c,d])=>a*d-b*c
function inverse([a,b,c,d]){
 const D=a*d-b*c
 assert(D>0&&Number.isFinite(D),'Folded or invalid material transform')
 return [d/D,-b/D,-c/D,a/D]
}
const mul=([a,b,c,d],[e,f,g,h])=>[a*e+b*g,a*f+b*h,c*e+d*g,c*f+d*h]
const error=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))/Math.hypot(...b)
function stretch(M){
 const sum=M.reduce((s,k)=>s+k*k,0)
 return Math.sqrt(.5*(sum+Math.sqrt(Math.max(0,sum*sum-4*det(M)**2))))
}
function summary(a){
 a.sort((p,q)=>p-q)
 return [.1,.5,.9].map(p=>a.length?round(a[Math.floor((a.length-1)*p)]):null)
}
// For a material label M(t) (p(t)-centre(t)) = M(0) (p(0)-centre(0)),
// the forward deformation is F=M(t)^-1 M(0). Initial orientations differ.
// Against a known F, compare the stored inverse to M(0) F^-1 directly.
const duration=120*DT,z0=.5
function affine([xx,xz,zx,zz],target,u=0,v=0){
 const field=()=>new Float64Array(w.h.length)
 const state={stride:w.stride,h:field().fill(.08),q:field(),s:field(),foam:{drained:field(),wet:field()}}
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
   const k=j*w.stride+i+1,x=(j-NZ*.5)*.60,z=GATE+i*DX-.008*x*x-z0
   const vx=xx*x+xz*z+u,vz=zx*x+zz*z+v
   // Invert the beach curvature and lateral metric used by makeRafts.
   state.s[k]=state.h[k]*vx*DZ/.60
   state.q[k]=state.h[k]*(vz+.016*x*vx)
   if(Math.abs(x)<.9&&Math.abs(z)<.7)state.foam.drained[k]=.014
 }
 const sim=makeRafts(state,false)
 assert(sim.seed(0,z0))
 const o=sim.records.findIndex((v,i)=>i%12===3&&v>0)-3
 assert(o>=0)
 const m=sim.records.subarray(o,o+12),seed=m[8],M=m.slice(4,8)
 function span(){
   for(let n=0;n<120;n++)sim.step()
   assert.equal(seed,m[8])
   assert(m[3]>.95)
   const A=m.slice(4,8),F=mul(inverse(A),M)
   return {matrix:F.map(round),area:round(det(F)),stretch:round(stretch(F)),
     inverseRelativeError:round(error(A,mul(M,inverse(target)))),
     centreError_m:round(Math.hypot(m[0]-u*duration,m[1]-z0-v*duration))}
 }
 const underFlow=span()
 state.q.fill(0);state.s.fill(0)
 const afterHold=span()
 return {target:{matrix:target.map(round),area:round(det(target)),stretch:round(stretch(target))},underFlow,afterHold}
}
const a=Math.exp(.85*duration),e=Math.exp(.8*duration),c=Math.cos(duration),s=Math.sin(duration)
const synthetic={
 translation:affine([0,0,0,0],identity,.19,.53),
 rotation:affine([0,-1,1,0],[c,-s,s,c]),
 simpleShear:affine([0,1.35,0,0],[1,1.35*duration,0,1]),
 pureShear:affine([.8,0,0,-.8],[e,0,0,1/e]),
 expansion:affine([.85,0,0,.85],[a,0,0,a]),
 extension:affine([0,0,0,1.1],[1,0,0,Math.exp(1.1*duration)])
}
// Four independent fluid tracers around each live centre. Interpolate
// discharge and depth separately and step with explicit midpoint at 200 Hz.
// Use raw liquid flux as the reference. The test region excludes the five
// anchor rocks and their near wakes. Any sub-grid stirring in the film is
// still measured as a deviation from the resolved liquid flow.
function velocity(x,z){
 const col=(z+.008*x*x-GATE)/DX,lane=x/.60+NZ*.5
 if(col<0||col>=NX-1||lane<0||lane>=NZ-1)return
 const i=Math.floor(col),j=Math.floor(lane),p=j*w.stride+i+1,b=p+w.stride
 const f=col-i,g=lane-j
 const blend=A=>(1-g)*((1-f)*A[p]+f*A[p+1])+g*((1-f)*A[b]+f*A[b+1])
 const h=blend(w.h)
 if(h<=.005)return
 const vx=blend(w.s)*.60/(DZ*h)
 return [vx,blend(w.q)/h-.016*x*vx]
}
const D=.025,ticks=48,data=[]
function sample(t){
 advanceTo(t)
 const m=rafts.records,particles=[]
 for(let i=0;i<m.length;i+=12){
   if(m[i+3]<.95)continue
   const x=m[i],z=m[i+1],u=z+.008*x*x
   if(Math.abs(x)>8.5||u<.1||u>3.5)continue
   particles.push({i,x,z,seed:m[i+8],mat:m.slice(i+4,i+8),active:true,P:[[x+D,z],[x-D,z],[x,z+D],[x,z-D]]})
 }
 for(let tick=t+1;tick<=t+ticks;tick++){
   advanceTo(tick)
   for(const c of particles){
     const i=c.i
     if(!c.active||m[i+3]<.95||m[i+8]!==c.seed){c.active=false;continue}
     for(const p of c.P){
       const [x,z]=p,V=velocity(x,z)
       if(!V||z+.008*x*x<.05){c.active=false;break}
       const U=velocity(x+V[0]*DT*.5,z+V[1]*DT*.5)
       if(!U){c.active=false;break}
       p[0]+=DT*U[0];p[1]+=DT*U[1]
     }
   }
 }
 for(const {i,x,z,active,mat,P:[r,l,f,b]} of particles){
   if(!active)continue
   const water=[r[0]-l[0],f[0]-b[0],r[1]-l[1],f[1]-b[1]].map(v=>v/(2*D))
   if(!(det(water)>0))continue
   const film=mul(inverse(m.slice(i+4,i+8)),mat)
   const shoreSpeed=(m[i+1]-z+.008*(m[i]**2-x*x))/(ticks*DT)
   const shear=([a,b,c,d])=>Math.abs(a*b+c*d)/Math.max(1e-8,Math.hypot(a,c)*Math.hypot(b,d))
   data.push({shoreSpeed,waterArea:det(water),filmArea:det(film),
     waterStretch:stretch(water),filmStretch:stretch(film),
     waterShearCos: shear(water),filmShearCos:shear(film),
     relativeError:error(film,water),rigidError:error(identity,water),
     absLogAreaError:Math.abs(Math.log(det(film)/det(water)))})
 }
}
for(let t=750;t<=1600;t+=50)sample(t)
assert(data.length>0)
const describe=A=>Object.fromEntries([['count',A.length],...Object.keys(data[0]).map(k=>[k,summary(A.map(o=>o[k]))])])
const swash={wave,ticks:[750,1600,50],timeSpan_s:ticks*DT,tracerDistance_m:D,percentiles:[10,50,90],
 all:describe(data),advance:describe(data.filter(a=>a.shoreSpeed>.12)),
 retreat:describe(data.filter(a=>a.shoreSpeed<-.12)),highStretch:describe(data.filter(a=>a.waterStretch>1.2))}
const checks={
 translates:synthetic.translation.underFlow.centreError_m<.001&&synthetic.translation.underFlow.inverseRelativeError<.003,
 rotates:synthetic.rotation.underFlow.inverseRelativeError<.04,
 expands:synthetic.expansion.underFlow.area>1.35,
 extends:synthetic.extension.underFlow.stretch>1.5,
 shears:synthetic.simpleShear.underFlow.inverseRelativeError<.1,
 retains:synthetic.pureShear.afterHold.stretch>1+.75*(synthetic.pureShear.underFlow.stretch-1),
 swash:swash.advance.count>0&&swash.retreat.count>0}
console.log(JSON.stringify({duration_s:duration,hold_s:duration,synthetic,swash,checks},null,2))
if(process.argv.includes('--verify'))for(const [name,ok] of Object.entries(checks))assert(ok,name)
