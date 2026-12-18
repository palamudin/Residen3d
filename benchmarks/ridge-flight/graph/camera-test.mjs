import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createStockCamera} from './camera-stock.mjs'
import {createResidentCamera} from './camera-bridge.mjs'
import {poses,frames,width,height,fps} from '../route.js'

const routeBytes=readFileSync(new URL('../ridge-route-1.f64le',import.meta.url))
const route=poses(routeBytes.buffer.slice(routeBytes.byteOffset,routeBytes.byteOffset+routeBytes.byteLength))
const bytes=readFileSync(new URL('./camera.wasm',import.meta.url))
const hash=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
test('C owns exact authored view packets, including Three scale removal, throughout the real route',async()=>{
  const out=createHash('sha256')
  const expected=createStockCamera(width,height),candidate=await createResidentCamera(bytes,width,height)
  for(let i=0;i<frames;i++){
    const a=expected.prepare(route(i),i/fps),b=candidate.prepare(route(i),i/fps)
    assert.deepEqual(b.uniforms,a.uniforms,'40 GPU f32 inputs at pose '+i)
    assert.deepEqual(Array.from(b.clip.elements),a.clip.elements,'f64 culling clip at pose '+i)
    assert.deepEqual(b.camera.position,{x:a.camera.position.x,y:a.camera.position.y,z:a.camera.position.z},'origin at pose '+i)
    out.update(hash(b.uniforms));out.update(hash(b.clip.elements))
  }
  assert.equal(candidate.preparedFrames,5580)
  console.log('Exact full route camera f32/f64 packet SHA-256: '+out.digest('hex'))
  assert.throws(()=>candidate.prepare([0,0,0,0,0,0,1,180],0),/prepare/)
})
