// Run node qa/collision.cjs. Use node qa/collision.cjs ../mlaska10 --baseline
// to reproduce the missing level-water impact before the 11 changes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const baseline=process.argv.includes('--baseline')
const root=process.argv.slice(2).find(a=>a!=='--baseline')||path.join(__dirname,'..')
const {shore,DX,GATE,DT}=new Function(fs.readFileSync(path.join(root,'solver.js'),'utf8')+';return {shore,DX,GATE,DT}')()
const make=entrainment=>shore({first:0,power:0,train:false,foam:true,oblique:0,entrainment})
const amount=(f,i)=>f.fine[i]+f.coarse[i]+f.wet[i]+f.drained[i]
const airLitres=f=>Object.values(f.litres()).reduce((a,b)=>a+b,0)
const controls=[]
// Inspect the first 10 ms reaction before advection or any rise in h.
// A positive air-capture setting permits gas generation. With air off,
// momentum and wave shape still produce a collision signal.
for(const [name,left,right,delta,entrainment=1] of [
 ['still',0,0,0],['moving together',1.3,1.3,0],['diverging',-1.3,1.3,0],
 ['head-on',1.3,-1.3,0],['small step',1.3,-1.3,.003],['large step',1.3,-1.3,.08],
 ['head-on, air off',1.3,-1.3,0,0],['large step, air off',1.3,-1.3,.08,0]
]){
 const pool=make(entrainment),l=pool.stride*20+27,foam=pool.foam
 assert.equal(typeof foam.advanceEdge==='function',!baseline,'Use --baseline only with the 10 solver')
 for(let n=-15;n<15;n++){
   const i=l+n
   pool.bed[i]=-.12
   pool.h[i]=.12+(n<0?delta:0)
   pool.q[i]=pool.h[i]*(n<0?left:right)
 }
 foam.fields(2)
 const impact=left>0&&right<0&&(!baseline||delta>.014)
 for(const i of [l-1,l]){
   const label=name+' at '+i
   if(impact)assert(foam.source[i]>.5,label)
   else assert.equal(foam.source[i],0,label)
   if(impact&&entrainment){
    assert(foam.wet[i]>.001&&foam.fine[i]+foam.coarse[i]>.001,label)
    assert(amount(foam,i)<=Math.min(.31,.016/pool.h[i])+1e-6,label)
   }else assert.equal(amount(foam,i),0,label)
 }
 for(const i of [l-5,l+5])assert.equal(amount(foam,i),0,'Unexpected distant air')
 if(!entrainment)assert.equal(airLitres(foam),0)
 controls.push({name,left,right,delta,entrainment,source:foam.source[l],wet:foam.wet[l],air:foam.fine[l]+foam.coarse[l]})
}
const toes=[]
// One 5 ms edge reaction with a 7 mm leading cell followed by dry land.
// Compare identical height fields with still, returning and advancing flow.
if(!baseline)for(const [name,velocity,depths=[.035,.021,.007],entrainment=1] of [
 ['still',[0,0,0]],['withdrawal',[-1.5,-1.8,-1.95]],['dry',[1.5,1.8,1.95],[0,0,0]],
 ['disconnected puddle',[1.5,0,0],[.035,0,.007]],['advance',[1.5,1.8,1.95]],
 ['advance, air off',[1.5,1.8,1.95],undefined,0]
]){
 const pool=make(entrainment),i=pool.stride*20+123,f=pool.foam
 pool.h.fill(0);pool.q.fill(0)
 depths.forEach((depth,k)=>{pool.h[i+k]=depth;pool.q[i+k]=depth*velocity[k]})
 const h=pool.h.slice(),q=pool.q.slice()
 f.advanceEdge()
 assert.deepEqual(pool.h,h);assert.deepEqual(pool.q,q)
 const [u,speed,strength,donor]=f.toe.subarray(80,84)
 if(name.startsWith('advance')){
  assert(strength>.95&&Math.abs(speed-1.95)<1e-5)
  assert.equal(donor,i)
  assert(Math.abs(u-(GATE+(124+1-.0019/.007)*DX))<1e-6)
 }else assert.equal(strength,0,name)
 if(name==='advance'){
  assert(f.wet[i+2]>.03)
  assert(f.fine[i+2]>0&&f.coarse[i+2]>0)
  assert(f.wet[i+2]>f.wet[i+1]&&f.wet[i+1]>f.wet[i])
 }else assert.equal(airLitres(f),0,name)
 let dryStocks=0
 for(let j=0;j<h.length;j++)if(h[j]<=.0001&&amount(f,j)!==0)dryStocks++
 assert.equal(dryStocks,0,name)
 toes.push({name,strength,wetAtTip:f.wet[i+2],gasLitres:airLitres(f),dryStocks})
}
console.log(JSON.stringify({baseline,reaction_s:2*DT,controls,edge_s:DT,toes},null,2))
