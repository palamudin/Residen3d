import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeSurfaceAtlas,SURFACE_TILE} from './material-atlas.mjs'
import {matterTerrain,watershedTerrain} from './material-shader.mjs'
import {WORLD} from '../region.mjs'

const read=(name,encoding='utf8')=>readFileSync(new URL(name,import.meta.url),encoding)
const source=read('../terrain.wgsl'),shader=read('./matter.wgsl')
test('Rocky replaces only the two stone slots in both atlas planes',()=>{
  const bytes=read('./matter-rocks.bin',null),half=SURFACE_TILE**2*8
  for(const seed of [WORLD.seed,17]){
    const reference=makeSurfaceAtlas(seed),matter=makeSurfaceAtlas(seed,bytes)
    assert.equal(matter.size,reference.size)
    for(const [i,k] of ['colour','material'].entries()){
      assert.deepEqual(matter[k].subarray(0,half),new Uint8Array(bytes.subarray(i*half,(i+1)*half)))
      assert.deepEqual(matter[k].subarray(half),reference[k].subarray(half))
    }
  }
  assert.throws(()=>makeSurfaceAtlas(WORLD.seed,bytes.subarray(1)),/Invalid Matter/)
})
test('the two Matter shaders share their entire material and lighting model',()=>{
  const full=matterTerrain(source,shader,false),fast=matterTerrain(source,shader,true)
  assert.equal(fast.replace('adaptiveLayers=true','adaptiveLayers=false'),full)
  const slots=[...fast.matchAll(/@group\(1\) @binding\((\d+)\) var (\w+):/g)].map(m=>m[1]+m[2])
  assert.deepEqual(slots,['0sward','1silt','2scrub','3swardRelief','4directCloud','5geologyColour','6geologyData'])
  assert.doesNotMatch(fast,/textureSample\(|var strata/)
  assert.equal(fast.match(/sampledSun\(/g).length,1)
  const firstBranch=fast.indexOf('if ',fast.indexOf('@fragment fn pixel'))
  assert.ok(fast.lastIndexOf('dpdx(')<firstBranch&&fast.lastIndexOf('dpdy(')<firstBranch)
  assert.equal(fast.match(/coverBlend\(p\.xz\)/g).length,1)
  assert.equal(fast.match(/coverTex\(\w+,p\.xz,.*?,blendXZ\)/g).length,3)
  assert.ok(fast.indexOf('if adaptiveLayers && water==0.')>fast.indexOf('let dryRadiance='))
  assert.ok(fast.indexOf('if adaptiveLayers && water==0.')<fast.indexOf('let grazing='))
  assert.match(fast,/return contactColor\(mix\(dryRadiance,wetRadiance,water\)/)
  const coast=watershedTerrain(source)
  assert.match(coast,/var strataRelief:/)
  assert.doesNotMatch(coast,/adaptiveLayers/)
  const windows=s=>s.replace(/\r?\n/g,'\r\n')
  assert.equal(matterTerrain(windows(source),windows(shader),true).replaceAll('\r',''),fast.replaceAll('\r',''))
  assert.throws(()=>matterTerrain(source.replace('fn surfaceLinear(', 'fn moved('),shader,true),/seam moved/)
})
