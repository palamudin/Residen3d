import test from 'node:test'
import assert from 'node:assert/strict'
import {sunFrames,shadowProject,SHADOW} from './sun-frame.mjs'
import {GI_AXIS} from './transport.mjs'
import {cellCasts,visibleCellIds} from '../cells.mjs'
const old=new Float32Array(40).fill(.5)
const approx=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)

test('near/far stable projections see offscreen casters on the same world sunlight ray',()=>{
  const p=[123.4,157.8,-54.1],ground=()=>45,shadow=sunFrames(p,old,ground)
  assert.deepEqual(shadow.camera,p)
  assert.equal(shadow.frames.length,2)
  for(const [i,{light,frame}] of shadow.frames.entries()){
    assert.equal(frame[35],old[35])
    const surface=[p[0],45,p[2]]
    const one=shadowProject(light,surface)
    assert.ok(Math.abs(one[0])<1/SHADOW.resolution&&Math.abs(one[1])<1/SHADOW.resolution)
    const cast=surface.map((x,k)=>x+GI_AXIS[k]*22)
    const two=shadowProject(light,cast)
    approx(one[0],two[0]);approx(one[1],two[1])
    approx(one[2]-two[2],22/SHADOW.depth[i])
    assert.ok(two[2]>0&&one[2]<1)
    assert.ok(cellCasts({x:0,z:-100,low:40,high:75},light))
    assert.ok(!cellCasts({x:9000,z:9500,low:0,high:110},light))
  }
  assert.ok(visibleCellIds(p[0],p[2],shadow.frames.map(v=>v.light)).size>0)
})
test('wind and receiver position are independent of sun-eye projection',()=>{
  const p=[293,26,277],a=sunFrames(p,old,()=>21),b=sunFrames([293,55,277],old,()=>21)
  assert.deepEqual(a.config,b.config)
  assert.deepEqual(a.frames,b.frames)
  assert.notDeepEqual(a.camera,b.camera)
  for(const v of a.frames)assert.ok(v.frame[33]>p[1]+7000)
  assert.throws(()=>sunFrames([Infinity,0,0],old,()=>0),/Malformed/)
})
