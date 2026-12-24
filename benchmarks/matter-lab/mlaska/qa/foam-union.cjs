// node qa/foam-union.cjs. Check the worker's current support topology
// independently of the renderer and the 16 entries per GPU tile.
const fs=require('node:fs'),assert=require('node:assert/strict')
let packet
const worker={postMessage(frame){packet=frame}}
const code=fs.readFileSync(__dirname+'/../solver.js','utf8')
const {makeRafts,rafts,w,advanceTo,GATE,DX,NX}=new Function('self',code+
 '\nreturn {makeRafts,rafts,w,advanceTo,GATE,DX,NX}')(worker)
const buf=new ArrayBuffer(rafts.byteLength)
assert.equal(buf.byteLength,96*56*16*2+3072*20*4+8192)
function fixture(count){
 const field=(x=0)=>new Float64Array(w.h.length).fill(x)
 const water={stride:w.stride,h:field(.08),q:field(),s:field(),foam:{wet:field(.018),drained:field()}}
 const r=makeRafts(water,false),ids=[]
 for(let i=0;i<count;i++)assert.ok(r.seed(i-10,0))
 for(let i=0;i<r.records.length;i+=12)if(r.records[i+3]>0)ids.push(i/12)
 const points=ids.map(i=>r.records.subarray(i*12,i*12+12))
 return {water,r,ids,points}
}
// Reference connected components by breadth-first search, testing all
// remaining discs without a grid. Compare the partition, not root names.
function verify(r,stats){
 const m=r.records,remaining=new Set(),roots=new Set()
 for(let id=0;id<m.length/12;id++){
  if(m[id*12+3]>0)remaining.add(id)
  else assert.equal(r.component(id),-1)
 }
 assert.equal(remaining.size,stats.active)
 let largest=0
 while(remaining.size){
  const first=remaining.keys().next().value,queue=[first],root=r.component(first)
  assert.ok(root>=0&&!roots.has(root))
  roots.add(root);remaining.delete(first)
  for(const id of queue){
   assert.equal(r.component(id),root)
   const a=id*12
   for(const other of remaining){
    const b=other*12
    if(Math.hypot(m[a]-m[b],m[a+1]-m[b+1])<m[a+2]+m[b+2]){
     remaining.delete(other);queue.push(other)
    }
   }
  }
  largest=Math.max(largest,queue.length)
 }
 assert.equal(stats.components,roots.size)
 assert.equal(stats.largestComponent,largest)
}
function check(r,components,largestComponent){
 const before=r.records.slice(),stats=r.pack(buf)
 assert.deepEqual(r.records,before)
 assert.deepEqual(new Float32Array(buf,r.binBytes,before.length),before)
 assert.deepEqual(new Float32Array(buf,r.binBytes+before.byteLength,r.sheet.length),r.sheet)
 assert.equal(stats.components,components)
 assert.equal(stats.largestComponent,largestComponent)
 verify(r,stats)
 return stats
}

// A real pair crosses contact twice under reversed column velocities.
// Three ticks precede the first automatic replenishment, isolating motion.
const {r,water,points:[a,b]}=fixture(2)
const seeds=[a[8],b[8]],d=(a[2]+b[2]+.002)/2
a.set([0,-d]);b.set([0,d])
const currents=[check(r,2,1).components]
for(const sign of [-1,1,-1]){
 for(let lane=0;lane<water.h.length;lane+=water.stride)
  for(let j=0;j<NX;j++)water.q[lane+j+1]=sign*.08*.8*Math.sign(GATE+DX*j)
 r.step()
 currents.push(check(r,sign===1?2:1,sign===1?1:2).components)
 assert.deepEqual([a[8],b[8]],seeds)
}
water.h.fill(0);r.step()
currents.push(check(r,0,0).components)

// Exact tangency is zero area. A connected chain has no single disc that
// could replace it without losing its outline. A displaced bridge opens
// a gap and then reconnects without altering its internal coordinates.
const chain=fixture(5),nodes=chain.points
for(let i=0;i<5;i++)nodes[i].set([.625*(i-2),0,.3125])
const bridges=[check(chain.r,5,1).components]
for(const p of nodes)p[2]=.35
bridges.push(check(chain.r,1,5).components)
const joined=buf.slice()
nodes[2][1]=.65
bridges.push(check(chain.r,3,2).components)
nodes[2][1]=0
bridges.push(check(chain.r,1,5).components)
assert.deepEqual(new Uint8Array(buf),new Uint8Array(joined))

// Saturate render bins on purpose. The weak connector still belongs to
// the spatial union even when a particular tile discards it for shading.
const crowded=fixture(18)
for(const p of crowded.points)p.set([0,0,.25,1])
crowded.points[16].set([.24,0,.2,.01])
crowded.points[17].set([.64,0,.22,1])
const dense=check(crowded.r,1,18)
assert.ok(dense.overflow>0&&dense.blocks>0&&dense.pruned===0)
assert.equal(dense.maxBin,17) // the last carrier reaches the bridge but shares no tile with the centre
crowded.points[16][1]=1
check(crowded.r,3,16)

// Check real snapshots, including the first scattered flecks, wet front,
// maximum run-up and backwash. Repacking may not modify the wire format.
const frames=[]
for(const tick of [300,330,380,550,834,1200,1600,1900]){
 advanceTo(tick)
 if(packet)worker.onmessage({data:{buffer:packet.buffer}})
 worker.onmessage({data:{tick}})
 const {active,components,largestComponent}=packet.rafts
 verify(rafts,packet.rafts)
 assert.deepEqual(rafts.pack(buf),packet.rafts)
 const start=packet.buffer.byteLength-32768-buf.byteLength
 assert.equal(start,513*41*32+288*40+14336*32)
 assert.deepEqual(new Uint8Array(packet.buffer,start,buf.byteLength),new Uint8Array(buf))
 frames.push({tick,active,components,largestComponent})
}
console.log(JSON.stringify({currents,bridges,dense,frames,independentGraphCheck:true},null,2))
