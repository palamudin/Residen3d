// node qa/rafts.cjs. Run real worker code against controlled currents and
// the live wave train. The renderer only receives a read-only snapshot.
const assert=require('node:assert/strict'),fs=require('node:fs')
const create=new Function('self',fs.readFileSync(__dirname+'/../solver.js','utf8')+
 '\nreturn {makeRafts,w,rafts,advanceTo,DT,GATE,DX,NX,NZ}')
let packet
const worker={postMessage(p,transfer){assert.equal(p.buffer,transfer[0]);packet=p}}
const {makeRafts,w,rafts,advanceTo,DT,GATE,DX,NX,NZ}=create(worker)
const binsBytes=96*56*16*2,recordsBytes=3072*12*4
const offset=513*41*32+288*40+14336*32
const close=(a,b,eps=.0002)=>assert.ok(Math.abs(a-b)<eps,a+' versus '+b)
function synthetic(){
 const field=()=>new Float64Array(w.h.length)
 const state={stride:w.stride,h:field().fill(.08),q:field(),s:field(),foam:{wet:field(),drained:field()}}
 state.foam.wet.fill(.018,15*w.stride,23*w.stride)
 return state
}
// Return a live view, independent of the allocator's free-list order.
function tracer(r,x,z){
 assert.ok(r.seed(x,z))
 const m=r.records
 for(let i=0;i<m.length;i+=12)if(m[i]===Math.fround(x)&&m[i+1]===Math.fround(z)&&m[i+3]>0)
   return m.subarray(i,i+12)
 assert.fail('missing seed')
}
function run(r,t){for(let k=0;k<t;k++)r.step()}
// Flat flow with a known solution in the bent shore coordinates. Compare
// two publication schedules across the old 0.885 second phase boundary.
const field=synthetic(),a=makeRafts(field,false),b=makeRafts(field,false)
const x0=-1.5,z0=-2,m=tracer(a,x0,z0),seed=m[8],mat=m.slice(4,8)
tracer(b,x0,z0)
const buf=new ArrayBuffer(a.byteLength),other=new ArrayBuffer(b.byteLength)
for(let t=1;t<=330;t++){
 const sign=t<=100?0:t<=215?1:-1
 field.q.fill(.08*.53*sign);field.s.fill(.08*.125*sign)
 a.step();b.step()
 if(t%3===0)a.pack(buf)
 const dt=Math.max(0,Math.min(t-100,330-t))*DT,x=x0+.2*dt
 close(m[0],x);close(m[1],z0+.53*dt+.008*(x0*x0-x*x))
 close(m[9],t*DT);assert.equal(m[8],seed)
 if(!sign)for(let j=0;j<4;j++)close(m[j+4],mat[j],.000001)
}
assert.deepEqual(a.pack(buf),b.pack(other))
assert.deepEqual(new Uint8Array(buf),new Uint8Array(other))
field.foam.wet.fill(0)
run(a,15);assert.ok(m[3]>.1&&m[3]<.9)
run(a,30);assert.equal(a.active,0);assert.equal(a.seed(x0,z0),false)
field.foam.drained.fill(.018,15*w.stride,23*w.stride)
assert.ok(tracer(a,x0,z0)[8]!==seed)
field.h.fill(0);a.step();assert.equal(a.active,0)

// In both directions a lee tracer must move upstream. Two flank tracers
// split, narrow, acquire opposite spin, and stay outside the rock cap.
const rock=[]
for(const sign of [-1,1]){
 const f=synthetic(),r=makeRafts(f),z=-1.184
 f.q.fill(sign*.68*.08)
 assert.equal(r.seed(-1,z),false)
 const right=tracer(r,-.84,z-.48*sign),left=tracer(r,-1.16,z-.48*sign)
 const lee=tracer(r,-1,z+.42*sign),radius=right[2]
 for(let t=1;t<=200;t++){
   r.step()
   if(t===10)assert.ok((lee[1]-z)*sign<.41)
   if(t===125)assert.ok(right[0]-left[0]>.52&&right[2]<radius*.92)
   for(const p of [left,right]){
    assert.ok(Math.hypot(p[0]+1,p[1]-z)>.195)
    assert.ok(p[3]>0);close(p[9],t*DT)
   }
 }
 assert.ok(right[11]*left[11]<-.04)
 const {splits}=r.pack(buf)
 assert.ok(splits>0)
 rock.push({sign,splits,leftSpin:left[11],rightSpin:right[11]})
}

// Check packed IDs and matrix limits on breaking, retreating, and
// re-entering water. Reusing dirty buffers must clear trailing IDs.
const frames=[]
for(const tick of [550,834,850,1200,1600,1900]){
 advanceTo(tick)
 if(packet)worker.onmessage({data:{buffer:packet.buffer}})
 worker.onmessage({data:{tick}})
 const {buffer,rafts:stats}=packet
 assert.equal(buffer.byteLength,offset+binsBytes+recordsBytes+3072*8*4+8192+32768)
 const ids=new Uint16Array(buffer,offset,binsBytes/2)
 const m=new Float32Array(buffer,offset+binsBytes,recordsBytes/4)
 assert.deepEqual(m,rafts.records)
 assert.deepEqual(new Float32Array(buffer,offset+binsBytes+recordsBytes,3072*8),rafts.sheet)
 assert.equal(stats.births-stats.retired,stats.active)
 assert.equal(stats.overflow,0)
 const used=new Set(),seeds=new Set()
 let maxBin=0,oldest=0
 for(let i=0;i<ids.length;i+=16){
  let j=0
  const x=(i/16%96)*.25-12,z=Math.floor(i/16/96)*.25-7
  for(;j<16&&ids[i+j];j++){
   const id=ids[i+j],o=(id-1)*12
   assert.ok(m[o+3]>0&&m[o+3]<=1)
   const dx=Math.max(0,x-m[o],m[o]-x-.25),dz=Math.max(0,z-m[o+1],m[o+1]-z-.25)
   assert.ok(dx*dx+dz*dz<m[o+2]**2)
   if(used.has(id))continue
   used.add(id)
   const [r,,a,b,c,d,seed,age,convergence,curl]=m.subarray(o+2,o+12)
   assert.ok(r>.16&&r<.50&&age>=0)
   const det=a*d-b*c,rot=Math.hypot(a+d,c-b)/2,dev=Math.hypot(a-d,c+b)/2
   assert.ok(det>=.27999&&det<=3.60001)
   assert.ok(rot-dev>=.27999&&rot+dev<=3.75001&&(rot+dev)/(rot-dev)<7.563)
   const S=rafts.sheet.subarray(8*(id-1),8*id)
   assert.ok(S.every(Number.isFinite)&&Math.abs(S[4])<=1.281&&S.slice(5).every(x=>x>=0&&x<=1))
   assert.ok(Math.max(Math.abs(convergence),Math.abs(curl))<=1)
   assert.ok(seed>=0&&seed<1&&!seeds.has(seed));seeds.add(seed)
   oldest=Math.max(oldest,age)
  }
  maxBin=Math.max(maxBin,j)
  for(;j<16;j++)assert.equal(ids[i+j],0)
 }
 assert.equal(used.size,stats.active);assert.equal(stats.maxBin,maxBin)
 let film=0,covered=0
 for(let j=2;j<NZ-2;j++)for(let k=0;k<NX;k++){
  const p=j*w.stride+k+1
  if(w.h[p]*(w.foam.wet[p]+w.foam.drained[p])<.00030)continue
  film++
  const x=(j-NZ/2)*.60,z=GATE+k*DX-.008*x*x
  const i=(Math.floor((z+7)*4)*96+Math.floor((x+12)*4))*16
  for(let n=i;n<i+16&&ids[n];n++){
   const o=(ids[n]-1)*12
   if((m[o]-x)**2+(m[o+1]-z)**2<m[o+2]**2){covered++;break}
  }
 }
 assert.ok(film>0&&covered/film>.97)
 const frame={tick,...stats,oldest,coverage:covered/film}
 if(tick===834){
  // Regression: the falling edge of one retiring carrier used to carve
  // a dark wedge into the illuminated water beside the fifth anchor.
  let area=0,weak=0
  for(let j=0;j<80;j++)for(let k=0;k<80;k++){
   const dx=(j-39.5)*.008,dz=(k-39.5)*.008
   if(dx*dx+dz*dz<.174**2)continue
   const x=5.7+dx,z=-1.21+dz
   const i=(Math.floor((z+7)*4)*96+Math.floor((x+12)*4))*16
   let support=0
   for(let n=i;n<i+16&&ids[n];n++){
    const o=(ids[n]-1)*12
    support=Math.max(support,m[o+3]*(1-((m[o]-x)**2+(m[o+1]-z)**2)/m[o+2]**2))
   }
   if(support<.21)weak++
   area++
  }
  frame.weakAtFifthRock=weak/area
  assert.ok(frame.weakAtFifthRock<.01)
 }
 frames.push(frame)
}
assert.ok(frames.at(-1).oldest>3)
console.log(JSON.stringify({rock,frames,publicationIndependent:true},null,2))
