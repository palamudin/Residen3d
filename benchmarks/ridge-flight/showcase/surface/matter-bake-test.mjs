import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {packRocks} from './bake-matter.mjs'

test('Matter Lab filter averages radiance and unit normals before encoding terrain channels',()=>{
  const a=v=>Array(16).fill(v),half=(lo,hi)=>a(lo).fill(hi,8)
  const basalt={n:4,m:4,r:half(0,255),g:a(11),b:a(9),dx:a(0),dy:half(0,Math.sqrt(3)),
    rough:half(40,60),ao:half(.25,.75)}
  const porphyry={n:4,m:4,r:a(12),g:a(89),b:a(177),dx:a(-.75),dy:a(0),rough:a(190),ao:a(1)}
  // Half black and half white gives sRGB 188. The two +Z tilts (0°,60°)
  // give a 30° tilt, hence 0.5 on the signed normal axis, or byte 191.
  assert.deepEqual([...packRocks(basalt,porphyry)],[
    188,11,9,255,12,89,177,255,
    128,191,50,128,51,128,190,255
  ])
})

test('packed cuts retain separate row-major halves in both planes',()=>{
  const cut=offset=>{
    const b=Array.from({length:64},(_,i)=>offset+2*Math.floor(i/32)+Math.floor(i%8/4))
    const zero=Array(64).fill(0)
    return {n:8,m:8,r:zero,g:zero,b,dx:zero,dy:zero,rough:b,ao:zero}
  }
  const values=packRocks(cut(1),cut(5)).filter((_,i)=>i%4===2)
  assert.deepEqual([...values],[1,2,5,6,3,4,7,8,1,2,5,6,3,4,7,8])
})

test('the shipped seed 218 rock planes match the pinned offline bake',()=>{
  const bytes=readFileSync(new URL('./matter-rocks.bin',import.meta.url))
  assert.equal(bytes.length,256*128*4*2)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '7933b43a654e8e02d3d5c3bf5981e507116b142d2e6750ddbd3165339998077f')
})
