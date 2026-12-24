// node qa/curl.cjs. Check mesh scheduling on a flat pool, the first
// curling wave, its return, and the following breaker. SI metres.
const assert=require('node:assert/strict'),fs=require('node:fs')
const source=name=>fs.readFileSync(__dirname+'/../'+name,'utf8')
const engine=source('engine.js')
const grid=new Function(engine.slice(engine.indexOf('function shoreGrid('),engine.indexOf('async function boot('))+';return shoreGrid()')()
const {w,PROFILE,NZ,snapshot,advanceTo,sites}=new Function(source('solver.js')+';return {w,PROFILE,NZ,snapshot,advanceTo,sites}')()
w.opt.first=w.opt.power=.91
const surf=new Float32Array(PROFILE*(NZ+1)*8)
const frames=[]
function record(t){
 const panels=grid.fit(surf,sites)
 const {columns,rows,knots,cuts}=grid
 assert.equal(panels,knots[0]*knots[1])
 assert.equal(knots[2],0);assert.equal(knots[2052],0)
 for(const [start,length,tile,n,end] of [[2,columns,16,knots[0],2048],[2052,rows,8,knots[1],54*24]]){
   for(let i=1;i<=length;i++)assert(knots[start+i]>knots[start+i-1])
   for(let i=length;i<=n*tile;i++)assert.equal(knots[start+i],end)
 }
 const rec={tick:t,columns,rows,panels,intervals:columns*rows,refined:cuts.filter(n=>n>1).length}
 const old=[],chart=[],sub=[],mid=[]
 const limit=(a,b)=>.5*(Math.sign(a)+Math.sign(b))*Math.min(.5*Math.abs(a+b),1.5*Math.min(Math.abs(a),Math.abs(b)))
 const point=(k,f,idx,i)=>{
    const a=surf[k+idx-8],b=surf[k+idx],q=b-a
    const l=limit(i===1?0:a-surf[k+idx-16],q)
    const r=limit(q,i===512?0:surf[k+idx+8]-b)
    return a+q*f+f*(1-f)*((1-f)*(l-q)+f*(q-r))
 }
 for(let j=0;j<NZ;j++)for(let i=1;i<=512;i++){
   const k=8*(j*PROFILE+i),dy=surf[k+1]-surf[k-7],dz=surf[k+2]-surf[k-6]
   const length=Math.hypot(dy,dz),arc=surf[k]-surf[k-8]
   assert(Math.abs(length-arc)<=.115*Math.abs(dz)+.000003)
   if(length<.0001||surf[k+4]<.0019||Math.abs(dy)<.9*length||(surf[k+5]&255)+(surf[k+5]>>8)<31)continue
   old.push(length/Math.max(1e-10,Math.abs(dz)));chart.push(length/arc)
   const n=cuts[i-1]
   let y=surf[k-7],z=surf[k-6]
   for(let l=1;l<=n;l++){
     const u=point(k,l/n,1,i),v=point(k,l/n,2,i)
     sub.push(Math.hypot(u-y,v-z)*n/arc)
     mid.push(Math.hypot(u-y,v-z))
     y=u;z=v
   }
 }
 function percentile(v){
   v.sort((a,b)=>a-b)
   return [.1,.5,.9].map(q=>+v[Math.floor(q*v.length)].toFixed(5))
 }
 if(old.length)rec.upright={segments:old.length,horizontalProjection:percentile(old),arcAtKnots:percentile(chart),reconstructed:percentile(sub),step_m:percentile(mid)}
 if(t===682||t===1658){
   assert(old.length>0&&rec.refined>0&&rows>160)
   assert(rec.upright.reconstructed[2]<1.5)
 }
 frames.push(rec)
}
for(let i=0;i<surf.length;i+=8){surf[i+2]=(i/8%513)*.02;surf[i+4]=.12}
record(0)
assert.equal(frames[0].refined,0)
for(let t of [550,672,682,692,750,790,840,1080,1220,1310,1658]){
 advanceTo(t);snapshot(surf);record(t)
}
console.log(JSON.stringify({wave:.91,percentiles:[10,50,90],frames},null,2))
