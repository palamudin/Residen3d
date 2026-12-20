import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {packRocks} from './bake-matter.mjs'
import {sortSand} from './bake-sand.mjs'
import {sandPlanes,SAND_SIZE} from './sand.mjs'

test('sorted sediment is deterministic and keeps mineral colour, height, roughness and cavities',()=>{
  const face={n:2,m:1,phase:[1,2],dx:[0,0],dy:[0,0],r:[226,193],g:[168,134],b:[151,129],
    rough:[153,172],damage:[0,0],ao:[.92,.81]}
  const a=sortSand(face,32)
  assert.deepEqual(a,sortSand(face,32,218))
  assert.notDeepEqual(a,sortSand(face,32,219))
  assert.notDeepEqual(a,sortSand({...face,r:[223,189]},32))
  assert.throws(()=>sortSand({...face,phase:[1,1]},32),/quartz and feldspar/)
  const bytes=readFileSync(new URL('./matter-sand.bin',import.meta.url))
  const {pigment,detail}=sandPlanes(bytes)
  assert.equal(pigment.length,4*SAND_SIZE*SAND_SIZE)
  assert.equal(detail.byteOffset,pigment.byteOffset+pigment.length)
  assert.ok(pigment.some((v,i)=>i%4===3&&v>100))
  assert.ok(detail.some((v,i)=>i%4===3&&v<200))
  assert.ok(detail.some((v,i)=>i%4===2&&v>170))
  assert.throws(()=>sandPlanes(bytes.subarray(1)),/Invalid Matter sand/)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '010adf46cac01411b1366da7825d8eaadc1f2ed897226a68a1b1245d94189741')
})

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
