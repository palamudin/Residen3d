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
 const blocks=knots[0]
 assert.equal(blocks,Math.ceil(columns/16))
 assert.equal(panels,knots[1])
 assert(2052+panels<=knots.length)
 assert.equal(knots[2],0)
 for(let i=1;i<=columns;i++)assert(knots[2+i]>knots[1+i])
 for(let i=columns;i<=blocks*16;i++)assert.equal(knots[2+i],2048)
 // Decode every panel as the vertex shader does. Left and right edge
 // vertices, minus consecutive duplicates, must match the adjoining tile.
 let cursor=2052,transitions=0,finestRows=0,hitPanels=0
 for(let g=0;g<27;g++){
   let prev=null,finest=6
   for(let block=0;block<blocks;block++){
     let y=g*48,left=[],right=[]
     const pitch=(knots[cursor]>>18)&7
     assert([1,2,6].includes(pitch))
     finest=Math.min(finest,pitch)
     while(y<(g+1)*48){
       const word=knots[cursor++],a=(word>>21)&7,b=word>>24
       assert.equal(word&127,block)
       assert.equal((word>>7)&2047,y)
       assert.equal((word>>18)&7,pitch)
       if(pitch===1)hitPanels++
       if(a>pitch||b>pitch)transitions++
       assert(a%pitch===0&&b%pitch===0)
       for(let v=y;v<=y+8*pitch;v+=pitch){
         const lo=Math.floor((v+(a>>1))/a)*a,hi=Math.floor((v+(b>>1))/b)*b
         if(lo!==left.at(-1))left.push(lo)
         if(hi!==right.at(-1))right.push(hi)
       }
       y+=8*pitch
     }
     assert.equal(y,(g+1)*48)
     assert.equal(left[0],g*48);assert.equal(right.at(-1),y)
     if(prev)assert.deepEqual(left,prev)
     prev=right
   }
   finestRows+=48/finest
 }
 assert.equal(rows,finestRows)
 assert.equal(cursor,2052+panels)
 const rec={tick:t,columns,rows,panels,submittedTriangles:256*panels,hitPanels,transitions,refined:cuts.filter(n=>n>1).length}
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
   if(length<.0001||surf[k+4]<.0019||Math.abs(dy)<.9*length)continue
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
 // Include the clean vertical approach at 682. Full-density
 // impact panels start later, when the lip actually comes down.
 if(t===682)assert(old.length>0&&rec.refined>0&&rows>160)
 if(t===714||t===1658){
   assert(old.length>0&&rec.refined>0&&rows>160&&hitPanels>0)
   assert(rec.upright.reconstructed[2]<1.5)
 }
 frames.push(rec)
}
for(let i=0;i<surf.length;i+=8){surf[i+2]=(i/8%513)*.02;surf[i+4]=.12}
record(0)
assert.equal(frames[0].refined,0)
assert.equal(frames[0].submittedTriangles,221184)
assert.equal(frames[0].hitPanels,0)
// A moving 8 mm toe must refine even without a gas signal. Restrict
// the dense ribbon to the strike rather than refining the entire bay.
const at=8*(20*513+250)
surf[at+4]=.008;surf[at+6]=1.2
record(-1)
const toe=frames.pop()
assert(toe.hitPanels>0&&toe.transitions>0)
assert(toe.submittedTriangles<1.2*frames[0].submittedTriangles)
assert.equal(grid.cuts[249],4)
assert.equal(grid.cuts[250],4)
for(let t of [550,672,682,692,714,750,790,840,1080,1220,1310,1658]){
 advanceTo(t);snapshot(surf);record(t)
}
console.log(JSON.stringify({wave:.91,percentiles:[10,50,90],frames},null,2))
