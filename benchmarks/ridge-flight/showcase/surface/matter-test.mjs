import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeSurfaceAtlas,SURFACE_TILE} from './material-atlas.mjs'
import {matterTerrain,watershedTerrain} from './material-shader.mjs'
import {WORLD,createRegion} from '../region.mjs'
import {terrainSite} from '../world-flight.mjs'
import {relightRidgeLand,ridgeDepthSource} from '../ridge-land-shader.mjs'
import {ridgeMaterialArrays,RIDGE_MATERIALS} from '../ridge-materials.mjs'
import {sandPlanes} from './sand.mjs'
import {signedCoast} from '../ocean/shore-distance.mjs'

const read=(name,encoding='utf8')=>readFileSync(new URL(name,import.meta.url),encoding)
const source=read('../terrain.wgsl'),shader=read('./matter.wgsl')
test('the beach station starts inland at the same dry coordinates in both watershed variants',()=>{
  for(const terrain of ['rocky','watershed']){
    const region=createRegion(undefined,terrain)
    const {x,y,z}=terrainSite(region,'beach'),ground=region.heightAt(x,z)
    assert.ok(ground>0&&ground<2)
    assert.equal(y,ground+24)
    assert.equal(z,region.shoreZ(x)+15)
  }
})
test('cove distance transform matches an exhaustive search including empty scan lines',()=>{
  for(const [width,height] of [[1,1],[9,1],[2,11],[8,6],[7,9]]){
    for(const divisor of [1,2,3,17,53,Infinity]){
      const mask=Uint8Array.from({length:width*height},(_,i)=>(i*i+9*i+3)%divisor===0)
      const field=signedCoast(mask,width,height)
      for(let i=0;i<mask.length;i++){
        let distance=Infinity
        for(let j=0;j<mask.length;j++)if(mask[i]!==mask[j])
          distance=Math.min(distance,Math.hypot(i%width-j%width,Math.floor(i/width)-Math.floor(j/width)))
        assert.equal(field[i],Math.fround((mask[i]?-1:1)*(distance-.5)))
      }
    }
  }
  assert.throws(()=>signedCoast([1,1],3,2),/Invalid shore/)
})
test('Ridge confines Matter to the original beach mask and keeps the authored shadow shader',()=>{
  const ridge=read('../../vendor/ridge/src/coast/land.wgsl')
  for(const detail of [false,true]){
    const standard=relightRidgeLand(ridge,{detail})
    const adaptive=relightRidgeLand(ridge,{detail,matter:'adaptive'})
    const full=relightRidgeLand(ridge,{detail,matter:'full'})
    assert.doesNotMatch(standard,/shoreSand/)
    assert.match(standard,/sandGrain/)
    assert.doesNotMatch(adaptive,/sandGrain|sandRelief/)
    assert.equal(ridgeDepthSource(adaptive),ridgeDepthSource(standard))
    assert.ok(adaptive.includes('if kind==1 && p.y<1.6'))
    assert.ok(adaptive.includes('deposit=sediment;'))
    assert.equal(adaptive.replace('length(sandDy)),true','length(sandDy)),false'),full)
    assert.equal(adaptive,relightRidgeLand(ridge.replace(/\r?\n/g,'\r\n'),{detail,matter:'adaptive'}))
  }
})
test('only the two Ridge silt layers use the repeated 512-square sediment planes',async t=>{
  const previous=globalThis.GPUTextureUsage
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4}
  t.after(()=>{if(previous)globalThis.GPUTextureUsage=previous;else delete globalThis.GPUTextureUsage})
  const sand=sandPlanes(read('./matter-sand.bin',null)),loads=[],writes=[]
  const noop=()=>{},pass={setPipeline:noop,setBindGroup:noop,draw:noop,end:noop}
  const device={createShaderModule:noop,createSampler:noop,createBindGroup:noop,
    createRenderPipelineAsync:async()=>({getBindGroupLayout:noop}),
    createTexture:()=>({createView:noop,destroy:noop}),
    createCommandEncoder:()=>({beginRenderPass:()=>pass,finish:noop}),
    queue:{copyExternalImageToTexture:noop,submit:noop,writeTexture({origin},data,layout,extent){
      assert.equal(data,origin[2]===1?sand.pigment:sand.detail)
      assert.equal(layout.bytesPerRow,2048)
      assert.deepEqual(extent,[512,512,1])
      writes.push(origin)
    }}}
  const materials=await ridgeMaterialArrays(device,{matter:'adaptive',sediment:async()=>sand,load:async name=>{
    loads.push(name)
    const {size}=RIDGE_MATERIALS.find(set=>set.names.includes(name))
    return {width:size,height:size,close:noop}
  }})
  materials.dispose()
  assert.deepEqual(loads,RIDGE_MATERIALS.flatMap(set=>set.names).filter(n=>!n.startsWith('silt')))
  assert.deepEqual(writes,[1,4].flatMap(k=>[[0,0,k],[512,0,k],[0,512,k],[512,512,k]]))
})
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
  assert.deepEqual(slots,['0sward','1silt','2scrub','3swardRelief','4directCloud','5geologyColour','6geologyData','7sandColour','8sandDetail'])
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
