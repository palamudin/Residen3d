// CPU-only proof against the pinned Ridge GLB, mesh assembler and real 93s
// route. Run after asset setup: node showcase/ridge-cull-proof.mjs [60|120]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {assemble} from '../vendor/ridge/src/coast/scene.js'
import {createStockCamera} from '../graph/camera-stock.mjs'
import {terrainHeight} from '../flight/terrain.mjs'
import {RIDGE_BENCH,benchmarkProfile,ridgeBenchmarkSchedule} from '../flight/ridge-benchmark.mjs'
import {replayer} from '../flight/tape.mjs'
import {sunFrames} from './lighting/sun-frame.mjs'
import {prepareRidgeBatch,ridgeCullPlanes,ridgeInstanceRuns} from './ridge-cull.mjs'

const load=p=>readFileSync(new URL(p,import.meta.url))
const source=p=>load(p).toString()
assert.match(source('../vendor/ridge/src/coast/shared.wgsl'),/return vec2f\(-\.26-\.94\*front\.r-\.38\*eddy\.g,\.17\+\.43\*\(front\.b-\.5\)\);/)
assert.match(source('../vendor/ridge/src/coast/shared.wgsl'),/return textureSampleLevel\(turbulence, linearRepeat, p, 0\.\);/)
assert.match(source('../vendor/ridge/src/coast/gpu.js'),/label: file, size, mipLevelCount, format: 'rgba8unorm'/)
assert.match(source('../vendor/ridge/src/coast/gpu.js'),/texture\('wind\.png'\)/)
assert.match(source('../vendor/ridge/src/coast/land.wgsl'),/world \+= vec3f\(gust,\.022\*sin\(3\.\*frame\.seconds\+world\.x\)\)\.xzy\*flex\*flex\*\.051\*scale\.xyz/)
assert.match(source('../vendor/ridge/src/coast/land.wgsl'),/world = vec3f\(turn\*p\.xz,p\.y\)\.xzy \+ offset\.xyz/)
assert.match(source('../vendor/ridge/src/coast/land.wgsl'),/let flex = min\(1\.,length\(local\.xz\)\)/)
assert.match(source('../vendor/ridge/src/coast/land.wgsl'),/return Surface\(frame\.clip\*vec4f\(world,1\.\)/)

const unit={attributes:{position:new BufferAttribute(new Float32Array([-.1,-.1,-.1,.1,.1,.1]),3)}}
const here=(x,y,z)=>[x,y,z,0,1,1,1,1]
const I=Float32Array.of(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)
const clip=ridgeCullPlanes(I)
const ordinary=prepareRidgeBatch(unit,0,Float32Array.of(...here(-2,0,.5),...here(0,0,.5),...here(0,0,.5),...here(2,0,.5),...here(0,0,-2),...here(0,0,-.1),...here(0,0,1.1),...here(0,0,1.4)),{blockSize:1})
const scratch=['stale']
assert.equal(ridgeInstanceRuns(ordinary,clip,scratch),scratch)
assert.deepEqual(scratch,[1,2,5,2]) // WebGPU near z=0, not WebGL z=-W; retain tangencies
assert.deepEqual(ridgeInstanceRuns(ordinary,ridgeCullPlanes([NaN])),[0,8])
assert.deepEqual(ridgeInstanceRuns(ordinary,null),[0,8])
assert.deepEqual(ridgeInstanceRuns(prepareRidgeBatch(unit,0,here(Infinity,0,0)),clip),[0,1])
assert.deepEqual(ridgeInstanceRuns(prepareRidgeBatch(unit,0,[]),clip),[])
for(const kind of [4,5,9,11,12,13,99]){
  const p=prepareRidgeBatch(unit,kind,here(400,20,-800),{boundFern:false})
  assert.equal(p.boxes,null)
  assert.deepEqual(ridgeInstanceRuns(p,clip),[0,1])
}
// Half-visible mesh: no single vertex fully inside; primitive may clip into view.
const cross={attributes:{position:new BufferAttribute(new Float32Array([-2,-2,.5,2,-2,.5,0,2,.5]),3)}}
assert.deepEqual(ridgeInstanceRuns(prepareRidgeBatch(cross,0,here(0,0,0)),clip),[0,1])
// At large clip magnitudes z and w can become the same f32 even though
// the exact z>w. The independent source row magnitudes retain this point.
const point={attributes:{position:new BufferAttribute(new Float32Array([0,0,0]),3)}}
const far=Float32Array.of(1,0,0,0,0,1,0,0,0,0,1.000000119,1,0,0,-.0001,0)
const farBox=prepareRidgeBatch(point,0,here(0,0,1000))
assert.deepEqual(ridgeInstanceRuns(farBox,ridgeCullPlanes(far)),[0,1])

globalThis.self=globalThis
globalThis.ProgressEvent??=class ProgressEvent {constructor(type,props){this.type=type;Object.assign(this,props)}}
const assets=gunzipSync(load('../vendor/ridge/public/coast/coast.glb.bin'))
const gltf=await new GLTFLoader().parseAsync(assets.buffer.slice(assets.byteOffset,assets.byteOffset+assets.byteLength),'')
gltf.scene.updateMatrixWorld()
const options=[8,16,32,64,128],batches=[]
const land=assemble(gltf,(geo,kind,data=[0,0,0,0,1,1,1,1])=>{
  const p=geo.attributes.position,records=Float32Array.from(data),count=records.length/8
  const packets=options.map(blockSize=>prepareRidgeBatch(geo,kind,records,{blockSize}))
  batches.push({p,kind,records,count,packets,tri:(geo.index?.count??p.count)/3,vertices:p.count,scratch:[]})
})
assert.equal(batches.length,17)
const heightAt=terrainHeight(land),record=JSON.parse(source('../flight/ridge-flight-controls.json')),
  replay=replayer(record,heightAt),camera=createStockCamera(1920,1080,{near:.8,far:34000})
// Check every vertex of deterministic representative transforms, including
// the entire sole-instance meshes. Signed wind/precision extrema expand the
// CPU reference rather than merely checking nominal animated positions.
let testedPositions=0
for(const {p,records,count,kind,packets} of batches){
  const pack=packets[options.indexOf(64)]
  if(!pack.boxes)continue
  for(const j of new Set(Array.from({length:7},(_,i)=>Math.floor(i*(count-1)/6)))){
    const k=Math.floor(j/pack.blockSize)*6,[tx,ty,tz,yaw,sx,sy,sz]=records.subarray(j*8,j*8+7)
    const c=Math.fround(Math.cos(yaw)),s=Math.fround(Math.sin(yaw))
    for(let i=0;i<p.count;i++){
      const x=Math.fround(Math.fround(p.getX(i))*sx),y=Math.fround(Math.fround(p.getY(i))*sy),z=Math.fround(Math.fround(p.getZ(i))*sz)
      const f=Math.fround
      const w=[f(f(f(c*x)-f(s*z))+tx),f(y+ty),f(f(f(s*x)+f(c*z))+tz)]
      const t=.00049*(Math.abs(x)+Math.abs(z)),padding=[t,0,t]
      if(kind===9){padding[0]+=.08058*Math.abs(sx);padding[1]+=.001122*Math.abs(sy);padding[2]+=.019635*Math.abs(sz)}
      for(let a=0;a<3;a++)
        assert(w[a]-padding[a]>=pack.boxes[k+a]&&w[a]+padding[a]<=pack.boxes[k+a+3],`Kind ${kind} instance ${j} vertex ${i} axis ${a} escaped box`)
      testedPositions++
    }
  }
}
const snapshot=()=>({triangles:0,vertexInputs:0,draws:0,peakTriangles:0,peakDraws:0})
const results=Object.fromEntries(options.map(n=>[n,{view:snapshot(),reflection:snapshot(),sunNear:snapshot(),sunFar:snapshot()}]))
const hz=Number(process.argv[2]??RIDGE_BENCH.hz)
const keys=Object.keys(results[8]),frames=ridgeBenchmarkSchedule(93,record,benchmarkProfile(RIDGE_BENCH,hz))
assert.equal(frames.length,93*hz)
const base={triangles:batches.reduce((n,b)=>n+b.tri*b.count,0),vertexInputs:batches.reduce((n,b)=>n+b.vertices*b.count,0),draws:batches.length}
assert.equal(base.triangles,19644162)
const stage=(pose,t)=>{
  const {uniforms}=camera.prepare(pose,t),view=uniforms.subarray(0,16),reflection=view.slice()
  for(let i=4;i<8;i++)reflection[i]*=-1
  return [view,reflection,...sunFrames(pose,uniforms,heightAt).frames.map(x=>x.light)].map(ridgeCullPlanes)
}
function result(opt,clip){
  let tris=0,draws=0,verts=0
  for(const b of batches){
    const runs=ridgeInstanceRuns(b.packets[opt],clip,b.scratch)
    let end=-1,instances=0
    for(let k=0;k<runs.length;k+=2){
      const first=runs[k],n=runs[k+1]
      assert(Number.isInteger(first)&&Number.isInteger(n)&&first>end&&n>0&&first+n<=b.count)
      assert.equal(first%b.packets[opt].blockSize,0)
      end=first+n;instances+=n
    }
    tris+=instances*b.tri;verts+=instances*b.vertices;draws+=runs.length/2
  }
  return {tris,verts,draws}
}
const begin=performance.now()
for(const tick of frames){
  const pose=replay.advance(tick),cameras=stage(pose,tick/record.hz)
  for(let i=0;i<options.length;i++)for(let j=0;j<cameras.length;j++){
    const {tris,verts,draws}=result(i,cameras[j]),r=results[options[i]][keys[j]]
    r.triangles+=tris;r.vertexInputs+=verts;r.draws+=draws
    r.peakTriangles=Math.max(r.peakTriangles,tris);r.peakDraws=Math.max(r.peakDraws,draws)
  }
}
const medianLike=n=>Math.round(n*100)/100
for(const blocks of Object.values(results))for(const r of Object.values(blocks)){
  r.triangles=medianLike(r.triangles/frames.length)
  r.vertexInputs=medianLike(r.vertexInputs/frames.length)
  r.draws=medianLike(r.draws/frames.length)
}
assert(Object.values(results[64]).every(r=>r.triangles<base.triangles&&r.peakTriangles<=base.triangles))
console.log(JSON.stringify({kind:'ridge-cull CPU-only geometry receipt',hz,frames:frames.length,assets:batches.length,
  testedVertices:testedPositions,baselinePerPass:base,averageByBlockSize:results,elapsedHostProofMs:Math.round(performance.now()-begin)},null,2))
