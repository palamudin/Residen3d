// Exercise the actual curved lattice and camera ranges without allocating
// the rest of the scene. No browser, device or npm install is required.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
const source=read('scene.js')
const grid=Function(read('sea-grid.js')+'\nreturn makeSeaGrid')()
const fixture=Function(`
 const {min,max,floor,abs,hypot}=Math
 const smooth=(a,b,x)=>{let t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const bend=x=>.008*x*x,shoreDist=(x,z)=>x*.3-z,terrain=(x,z,d)=>.1*x-.25*d
 const mix=(a,b,t)=>a+(b-a)*t
 let water=[],wi=[]
 ${source.slice(source.indexOf('function grid('),source.indexOf('// The base grid'))}
 ${source.match(/grid\(axis\(-1750.*/)?.[0]||''}
 ${read('pages.js').split(' // Orthographic packing-height')[0]}
 return model
 }
 return pageTriangles({sea:Float32Array.from(water),wi:Uint32Array.from(wi),shoreIndices:0,reefStart:0,mesh:[],indices:new Uint32Array()})
`)
const {sea,wi,partition}=fixture(),bay=partition.bay
assert(wi.length>1e6)
const m=grid(sea,wi,bay),base=sea.length/4
const all=[{start:0,n:wi.length}]
function issued(ranges=all){
 const result=[]
 m.draw({drawIndexed(n,count,first){
   assert(count===1&&first%3===0&&n%3===0&&first+n<=m.indexCount)
   result.push(m.indices.subarray(first,first+n))
 }},ranges)
 return result
}
function topology(v,parts,limit){
 // Cancel opposite oriented edges. The only edges left must be the
 // original outer contour and the opening the shore solver owns.
 const edges=new Map(),stride=2**22
 let area=0,faces=0
 function edge(a,b){
   if(!edges.delete(b*stride+a)){
     const id=a*stride+b
     assert(!edges.has(id),'overlapping face')
     edges.set(id,1)
   }
 }
 for(const part of parts)for(let i=0;i<part.length;i+=3){
   const a=part[i],b=part[i+1],c=part[i+2]
   assert(Math.max(a,b,c)<limit)
   const x=v[4*a],z=v[4*a+2]
   const twice=(v[4*b+2]-z)*(v[4*c]-x)-(v[4*b]-x)*(v[4*c+2]-z)
   assert(twice>0,'flipped or degenerate triangle')
   area+=twice*.5;faces++
   edge(a,b);edge(b,c);edge(c,a)
 }
 return {edges,area,faces}
}
function pitch(eye,parts){
 const v=m.vertices
 const samples=[[],[],[]]
 for(const part of parts)for(let i=0;i<part.length;i+=3){
   for(let k=0;k<3;k++){
     const a=part[i+k]*4,b=part[i+(k+1)%3]*4
     const dx=v[a]-v[b],dz=v[a+2]-v[b+2]
     if(Math.abs(dx)>1e-5&&Math.abs(dz)>1e-5)continue
     const r=Math.hypot(v[a]-eye[0],v[a+2]-eye[2],eye[1])
     const band=r<3.5?0:r>=7.5&&r<=8.5?1:r>=14&&r<=15?2:-1
     if(band>=0)samples[band].push(Math.hypot(dx,dz))
   }
 }
 const medians=samples.map(a=>a.sort((a,b)=>a-b)[a.length>>1])
 for(const [i,target] of [.045,.08,.15].entries()){
   assert(Math.abs(medians[i]-target)<target*.20,'unexpected patch pitch')
 }
 console.log('Median axis spacing (cm)',medians.map(n=>(n*100).toFixed(2)))
}
const baseline=topology(sea,[wi],base)
for(const eye of [[4.2,.48,-18.4],[1,.4,0],[-38,1,-110],[120,1,-140],[-180,1,-208],[10,58,-30]]){
 assert(m.fit(...eye))
 assert.equal(m.fit(...eye),false)
 const parts=issued()
 const test=topology(m.vertices,parts,m.vertexCount)
 if(eye[0]===4.2)pitch(eye,parts)
 assert.deepEqual(test.edges,baseline.edges)
 assert(Math.abs(test.area-baseline.area)<1e-5)
 assert.equal(test.faces-baseline.faces,2*(m.vertexCount-base))
 assert.deepEqual(sea,m.vertices.subarray(0,sea.length))
 assert.deepEqual(wi,m.indices.subarray(0,wi.length))
 const pages=issued(bay),length=parts=>parts.reduce((n,x)=>n+x.length,0)
 assert.equal(length(pages),length(parts))
 const odd=bay.filter((_,i)=>i%2),even=bay.filter((_,i)=>!(i%2))
 assert.equal(length(issued(odd))+length(issued(even)),length(parts))
 if(eye[1]>21)assert.equal(m.vertexCount,base)
 else assert(m.vertexCount>base)
 console.log(eye,'extra vertices',m.vertexCount-base,'draws',parts.length)
}
assert(m.fit(-15,1,98))
assert.equal(m.vertexCount,base,'dry cells should not consume the water budget')
console.log('PASS  orientable shared mesh, original coast/shore cutout and immutable base buffers')

// Exercise the actual worker source and transferable-buffer protocol in
// Node. Deliver replies under test control to reproduce a slow CPU and cuts.
async function threadTest(){
 const {Worker}=require('node:worker_threads')
 const {once}=require('node:events')
 const stream=Function(read('sea-grid.js')+'\nreturn makeSeaGridStream')()
 const jobs=[]
 let thread,adapter,reply,uploadCount=0,latest
 function spawn(source){
   thread=new Worker(`const {parentPort}=require("node:worker_threads")
     const self={postMessage:(p,b)=>parentPort.postMessage(p,b)}
     parentPort.on("message",data=>self.onmessage({data}))
     `+source,{eval:true})
   adapter={
     postMessage(msg,buffers){
       if(msg.eye){
         assert(!reply,'worker should receive only one mesh job at once')
         jobs.push(msg.eye)
         reply=once(thread,'message',{signal:AbortSignal.timeout(5000)})
       }
       thread.postMessage(msg,buffers)
       if(buffers)for(const b of buffers)assert.equal(b.byteLength,0)
     },
     terminate:()=>thread.terminate()
   }
   return adapter
 }
 async function deliver(){
   assert(reply,'expected pending worker mesh')
   const [data]=await reply
   reply=null
   adapter.onmessage({data})
 }
 function upload(dv,di){
   latest=[dv.slice(),di.slice()]
   uploadCount++
 }
 const s=stream(sea,wi,bay,upload,spawn)
 const camera=x=>[x,.48,-18.4]
 function verify(pos){
   m.fit(...pos)
   assert.equal(s.vertexCount,m.vertexCount)
   assert.equal(s.indexCount,m.indexCount)
   assert.equal(s.refinedCells,m.refinedCells)
   assert.deepEqual(latest[0],m.vertices.subarray(sea.length,m.vertexCount*4))
   assert.deepEqual(latest[1],m.indices.subarray(wi.length,m.indexCount))
   for(const ranges of [all,bay.filter((_,i)=>i%3!==1)]){
     const calls=g=>{
       const draws=[]
       g.draw({drawIndexed:(...args)=>draws.push(args)},ranges)
       return draws
     }
     assert.deepEqual(calls(s),calls(m))
   }
 }
 try{
   assert(s.threaded)
   assert(s.fit(...camera(4)))
   verify(camera(4))
   assert(!s.fit(...camera(4.2)))
   assert.equal(jobs.length,1)
   await deliver()
   assert.equal(uploadCount,1,'lookahead must not publish before crossing')
   assert(s.fit(...camera(4.55)))
   verify(camera(4.55))
   assert(!s.fit(...camera(5.2)))
   assert(!s.fit(...camera(4.2)))
   assert.equal(jobs.length,2)
   await deliver()
   assert.equal(jobs.length,3)
   assert.deepEqual(jobs.map(p=>p[0]),[5,6,4])
   assert.equal(uploadCount,2,'outdated prediction must not publish')
   verify(camera(4.55))
   await deliver()
   assert(s.fit(...camera(4.2)))
   verify(camera(4.2))
   assert(!s.fit(...camera(3.75)))
   const cut=[-38,1,-110]
   assert(s.fit(...cut))
   await deliver()
   assert(!s.fit(...cut))
   verify(cut)
   const stalled=[-37,1,-110]
   for(let i=0;i<3;i++)assert(!s.fit(...stalled))
   assert(s.fit(...stalled))
   verify(stalled)
   await deliver()
   assert(!s.fit(...stalled))
   verify(stalled)
   assert.equal(uploadCount,5)
   assert.deepEqual(s.vertices.subarray(0,sea.length),sea)
   assert.deepEqual(s.indices.subarray(0,wi.length),wi)
   console.log('PASS  worker bytes and draw calls, prediction, coalescing, cuts, stale results and stalled worker')
 }finally{s.dispose()}
 const fallback=stream(sea,wi,bay,upload,()=>{throw Error('no worker')})
 assert(!fallback.threaded)
 assert(fallback.fit(...camera(4)))
 assert(fallback.fit(...camera(5)))
 assert(!fallback.fit(...camera(5)))
}
threadTest().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1})
