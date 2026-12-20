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

test('crown micro-bounds prune work without changing any view or shadow sphere decision',async t=>{
  const {boundCrownBlocks,visitCrownPage,crownScope}=await import('./crown-blocks.mjs')
  const {Frustum,Matrix4,Sphere,Vector3,WebGPUCoordinateSystem}=await import('three')
  const {createStockCamera}=await import('../graph/camera-stock.mjs')
  const {quaternion}=await import('../flight/controller.mjs')
  const {sunFrames}=await import('./lighting/sun-frame.mjs')
  const r=createRegion(undefined,'rocky'),camera=createStockCamera(1920,1080,{near:.8,far:34000})
  const arrays=[]
  for(let j=91;j<115;j+=2)for(let i=91;i<111;i+=2){
    const trees=plantPlot(r,i,j,'tree')
    if(!trees.length)continue
    const packed=new Float32Array(trees.length*12)
    trees.forEach((p,k)=>packed.set(p.transform,k*12))
    arrays.push([packed,boundCrownBlocks(packed)])
  }
  const sphere=new Sphere(new Vector3()),inv=new Matrix4()
  let plain=0,visited=0,tests=0
  for(const heading of [-2.8,-1.2,0,.49,1.8]){
    const x=2550,z=2670,y=r.heightAt(x,z)+155,pose=[x,y,z,...quaternion(heading,-.15,0),53.13010419938223]
    const {uniforms}=camera.prepare(pose,0)
    const view=uniforms.subarray(0,16),mirror=view.slice()
    for(let k=4;k<8;k++)mirror[k]*=-1
    const frusta=[view,mirror,...sunFrames(pose,uniforms,r.heightAt).frames.map(f=>f.light)]
      .map(u=>new Frustum().setFromProjectionMatrix(inv.fromArray(u),WebGPUCoordinateSystem))
    for(const [packed,blocks] of arrays)for(const enabled of [15,3,12]){
      const reference=[],fast=[]
      const classify=(output,isFast)=>(v,n,scope,inside)=>{
        sphere.center.set(v[n],v[n+1]+v[n+3]*.53,v[n+2]);sphere.radius=v[n+3]*2.6
        let mask=inside
        for(let i=0;i<4;i++){
          if(!((scope&~inside)&(1<<i)))continue
          if(isFast)tests++
          if(frusta[i].intersectsSphere(sphere))mask|=1<<i
        }
        if(mask)output.push([n,mask])
      }
      plain+=packed.length/12
      visitCrownPage(packed,null,frusta,enabled,classify(reference,false))
      const consume=classify(fast,true)
      visitCrownPage(packed,blocks,frusta,enabled,(...args)=>{visited++;consume(...args)})
      assert.deepEqual(fast,reference)
      const edges=new Uint8Array(4),signed=[]
      visitCrownPage(packed,blocks,frusta,enabled,(v,n,possible,inside)=>{
        const h=v[n+3]
        const mask=crownScope(frusta,edges,possible,inside,v[n],v[n+1]+h*.53,v[n+2],h*2.6)
        if(mask)signed.push([n,mask])
      },edges)
      assert.deepEqual(signed,reference)
    }
  }
  assert.ok(plain>10000&&visited<plain*.70&&tests<plain*2)
  t.diagnostic(JSON.stringify({plain,visited,preciseTests:tests}))
})
