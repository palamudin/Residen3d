import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {grow} from 'threejs-tree-gen'
import {captureDirection} from 'threejs-tree-gen'
import {authorRecipe,authorGeometry,encodePlantPart,plantAtlasInfo} from './plant-source.mjs'
import {KINDS,plantPlot,plotAt,grassCoverage} from './planting.mjs'
import {createRegion} from './region.mjs'

const r=createRegion()
function digest(root){
  const h=createHash('sha256');for(const part of root.children){
    for(const name of ['position','normal','uv','color'])h.update(new Uint8Array(part.geometry.attributes[name].array.buffer))
    h.update(new Uint8Array(part.geometry.index.array.buffer))
  }
  return h.digest('hex')
}
test('biome foliage uses distinct original species and global deterministic coordinates',t=>{
  const choices=new Map(),keys=new Set()
  for(let j=16;j<147;j+=4)for(let i=20;i<146;i+=6)for(const p of plantPlot(r,i,j)){
    const [x,y,z,h]=p.transform
    assert.deepEqual(plotAt(x,z),[i,j])
    assert.ok(p.ground>1.9&&Math.abs(y-(p.ground-.025*h))<.001)
    assert.equal(p.source,KINDS[p.role]);assert.ok(!keys.has(p.id));keys.add(p.id)
    choices.set(p.role,1+(choices.get(p.role)??0))
  }
  assert.equal(choices.size,7)
  assert.deepEqual(plantPlot(r,71,94),plantPlot(createRegion(),71,94))
  const firstTypes=new Set()
  for(const kind of ['shrub','flower'])for(let j=60;j<91;j+=3)for(let i=60;i<98;i+=4)for(const p of plantPlot(r,i,j,kind)){
    assert.equal(p.kind,kind);firstTypes.add(kind)
  }
  assert.deepEqual([...firstTypes],['shrub','flower'])
  assert.equal(grassCoverage(r,0,-9000),0)
  t.diagnostic(JSON.stringify({samplePlotTrees:Object.fromEntries(choices),uniqueCandidates:keys.size}))
})
test('full species vertices/material attributes are byte-matched to upstream; own LODs reduce triangles',t=>{
  for(const role of ['coast','scrub','uplandForest','lowerForest']){
    const source=grow(authorRecipe(role)),old={children:[{geometry:source.wood},{geometry:source.foliage}]}
    const plant=authorGeometry(role)
    try{
      assert.equal(digest(plant.tree),digest(old))
      assert.equal(plant.plan.levels[0].factor,1)
      assert.ok(plant.plan.levels[1].triangles<plant.plan.levels[0].triangles)
      assert.ok(plant.plan.levels[2].triangles<plant.plan.levels[1].triangles)
      assert.equal(plant.geometry.length,3)
      const exact=encodePlantPart(plant.tree.children[1],plant.tree.recipe.height)
      const rgb=source.foliage.attributes.color
      for(const i of [0,Math.floor(rgb.count/2),rgb.count-1]){
        assert.deepEqual([...exact.floats.subarray(i*12+8,i*12+11)],[rgb.getX(i),rgb.getY(i),rgb.getZ(i)])
      }
      assert.equal(plant.showPlan(.9).level,0)
      assert.deepEqual(plant.showPlan(.003,0,false),{requested:3,level:2,hasImpostor:false})
      assert.equal(plant.showPlan(.003,0,true).level,3)
      t.diagnostic(role+' '+digest(plant.tree)+' '+plant.plan.levels.map(x=>x.triangles).join('/'))
    } finally{plant.dispose();source.wood.dispose();source.foliage.dispose()}
  }
})
test('default authored hemisphere atlas has valid views and reconstructable 25 calibrated tiles',()=>{
  assert.equal(plantAtlasInfo.views,25)
  assert.equal(plantAtlasInfo.bytes,7372800)
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
    const dir=captureDirection(i,j,5,'depth')
    const n=Math.abs(dir.x)+Math.abs(dir.y)+Math.abs(dir.z)
    assert.ok(dir.y>=0&&Math.abs(dir.length()-1)<1e-14)
    assert.ok(Math.abs((.5+.5*(dir.x+dir.z)/n)*4-i)<1e-13)
    assert.ok(Math.abs((.5+.5*(dir.x-dir.z)/n)*4-j)<1e-13)
  }
})

test('dense grass patches overlap without seams or seeded stubble changes and follow exact triangle heights',async()=>{
  const {meadowPatch}=await import('./grass-patch.mjs')
  const a=meadowPatch(r,0,2000),b=meadowPatch(r,4,2000)
  assert.ok(a.blades.length/8>190000&&a.heads.length/8>2000)
  function overlap(packet){
    const crops=[]
    for(let i=0;i<packet.blades.length;i+=8){
      const [x,y,z]=packet.blades.subarray(i,i+3)
      if(x>-7&&x<7&&z>1993&&z<2007){
        assert.ok(Math.abs(y-(r.heightAt(x,z)-.006))<.001)
        crops.push(...packet.blades.subarray(i,i+8))
      }
    }
    return crops
  }
  assert.deepEqual(overlap(a),overlap(b))
  assert.equal(meadowPatch(r,0,-9000).blades.length,0)
})

test('stable foliage packets skip only identical GPU uploads, including atlas and blend lanes',async()=>{
  const {createPlantBatch}=await import('./plant-batch.mjs')
  const prior=globalThis.GPUBufferUsage
  globalThis.GPUBufferUsage={VERTEX:1,COPY_DST:2}
  let upload=[]
  const device={createBuffer:x=>({...x,destroy(){this.destroyed=true}}),
    queue:{writeBuffer:(b,off,p)=>upload.push({b,off,data:Uint32Array.from(new Uint32Array(p.buffer,p.byteOffset,p.length))})}}
  const stable=createPlantBatch(device,{reuseUploads:true}),always=createPlantBatch(device)
  try{
    const a={transform:Float32Array.of(1,2,3,4,5,6,7,8,9,10,11,12)},b={transform:Float32Array.from(a.transform,(x)=>x+1),blend:4101.25}
    const initial=stable.stage([a,b],[.1,.2,.3,.4])
    assert.equal(initial.uploaded,128)
    assert.equal(stable.stage([a,b],[.1,.2,.3,.4]).reused,128)
    assert.equal(upload.length,1)
    always.stage([a,b],[.1,.2,.3,.4])
    assert.deepEqual(upload[0].data,upload[1].data)
    a.transform[0]=-0
    assert.equal(stable.stage([a,b],[.1,.2,.3,.4]).uploaded,128)
    a.transform[0]=0
    assert.equal(stable.stage([a,b],[.1,.2,.3,.4]).uploaded,128)
    assert.equal(stable.stage([b,a],[.1,.2,.3,.4]).uploaded,128)
    assert.equal(stable.stage([b,a],[.1,.2,.3,.45]).uploaded,128)
    assert.equal(stable.stage([b],[.1,.2,.3,.45]).uploaded,64)
    assert.equal(stable.stage(Array(33).fill(b),null).uploaded,33*48)
    assert.ok(initial.buffer.destroyed)
  }finally{stable.dispose();always.dispose();globalThis.GPUBufferUsage=prior}
})
