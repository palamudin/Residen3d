import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { poses,flightFrame,fps,frames } from './route.js'
import { summarize } from './timing.js'
import { createWasmFlight } from './wasm-flight.mjs'
import { createResidentTreeFrustum } from './resident-tree-frustum.mjs'
import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3,WebGPUCoordinateSystem } from 'three'
const file=(x)=>readFileSync(new URL(x,import.meta.url))
const route=file('./ridge-route-1.f64le')
const routeBuffer=route.buffer.slice(route.byteOffset,route.byteOffset+route.byteLength)
const hash=createHash('sha256').update(route).digest('hex')

test('UI consumes fixed route, JavaScript and Wasm give identical 5,580 poses', async()=>{
  assert.ok(file('./main.js').includes(hash))
  assert.equal(route.length,frames*64)
  const js=poses(routeBuffer)
  const wasm=await createWasmFlight(route,file('./flight.wasm'))
  for(let i=0;i<frames;i++)assert.deepEqual(wasm.viewForFrame(i),js(i))
  assert.throws(()=>js(-1),RangeError)
  assert.throws(()=>wasm.viewForFrame(frames),RangeError)
})
test('every duration covers full route using the same pose schedule',()=>{
  for(const sec of [15,30,60,93]){
    const count=sec*fps
    assert.equal(flightFrame(0,count),0)
    assert.equal(flightFrame(count-1,count),frames-1)
    for(let i=1;i<count;i++)assert.ok(flightFrame(i,count)>flightFrame(i-1,count))
  }
})
test('timing reports actual elapsed time, independent of nominal pace',()=>{
  assert.deepEqual(summarize([3,1,2,4],2000),{wallSeconds:2,posesPerWallSecond:2,
    medianCompletionMs:2,p95CompletionMs:4,p99CompletionMs:4,completionMs:[3,1,2,4]})
  assert.throws(()=>summarize([NaN],1))
})
test('published Residen3d module supplies compatible Ridge clip planes',async()=>{
  const c=new PerspectiveCamera(60,16/9,.12,6800)
  c.coordinateSystem=WebGPUCoordinateSystem
  c.updateProjectionMatrix()
  c.position.set(3,2,-4); c.lookAt(0,1,-10);c.updateMatrixWorld()
  const vp=new Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  const ref=new Frustum().setFromProjectionMatrix(vp)
  const candidate=await createResidentTreeFrustum(file('../../dist/sim_st.wasm'))
  candidate.setFromProjectionMatrix(vp)
  for(let i=-10;i<=10;i++)for(let j=-20;j<=5;j++){
    const s=new Sphere(new Vector3(i*2,.4,j*2),.8)
    assert.equal(candidate.intersectsSphere(s),ref.intersectsSphere(s))
  }
})
