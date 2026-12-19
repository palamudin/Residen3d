import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {packVolume} from './bake-volume.mjs'

test('each 2×2×2 box averages in linear light with independent roughness',()=>{
  const plane=f=>Uint8Array.from({length:16},(_,i)=>f(i))
  const data=packVolume(4,4,z=>({
    n:4,m:4,r:plane(()=>128),g:plane(i=>i%2*255),
    b:plane(()=>z<2?0:255),rough:plane(i=>16*z+i)
  }))
  const front=[55,128,0,11,55,128,0,13,55,128,0,19,55,128,0,21]
  const back=[55,128,255,43,55,128,255,45,55,128,255,51,55,128,255,53]
  assert.deepEqual([...data],[...front,...back,...back,...front])
  assert.throws(()=>packVolume(3,2),/even/)
  assert.throws(()=>packVolume(2,3),/even/)
  assert.throws(()=>packVolume(2,2,()=>({n:2,m:1})),/section dimensions/)
})

test('the shipped Porphyry field has 42 different slices with seamless reflected depth',()=>{
  const data=readFileSync(new URL('./matter-volume.bin',import.meta.url))
  const stride=80*80*4
  assert.equal(data.length,stride*84)
  const slice=z=>data.subarray(z*stride,(z+1)*stride)
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
  const layers=new Set()
  for(let z=0;z<42;z++){
    assert.ok(slice(z).equals(slice(83-z)))
    layers.add(hash(slice(z)))
  }
  assert.equal(layers.size,42)
  assert.equal(hash(data),'0690897209c8c98b168cfcf057a0ecd80d91f25ecdf805776f45d74e4cb7e542')
})
