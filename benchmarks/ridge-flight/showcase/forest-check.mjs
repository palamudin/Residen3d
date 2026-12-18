// Exact placement and draw planning only. Never opens a browser, rasterizer
// or GPU. Author geometry supplies mesh triangle counts and LOD thresholds.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Frustum,Matrix4,Quaternion,Vector3,Euler,WebGPUCoordinateSystem} from 'three'
import {selectTreeLOD} from 'threejs-tree-gen'
import {createRegion} from './region.mjs'
import {PLOT,plantPlot,plotAt,grassCoverage} from './planting.mjs'
import {FOREST_SIDE,TREE_FLOATS,forestRow,treeId} from './forest-pages.mjs'
import {authorGeometry} from './plant-source.mjs'
import {createWorldPlants} from './plants-gpu.mjs'
import {atlasMips} from './author-atlas.mjs'
import {createStockCamera} from '../graph/camera-stock.mjs'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {readFile} from 'node:fs/promises'
import {sunFrames} from './lighting/sun-frame.mjs'
import {createHash} from 'node:crypto'

test('tile-aligned premultiplied mips preserve the original and do not bleed a view into its neighbours',()=>{
  const dim=192*5,source=new Uint8Array(dim*dim*4)
  for(let y=0;y<dim;y++)for(let x=0;x<dim;x++){
    const a=(y*dim+x)*4,t=Math.floor(y/192)*5+Math.floor(x/192)
    source[a]=t*9;source[a+3]=40+t*7
  }
  const mip=atlasMips(source,dim)
  assert.equal(mip[0].data,source)
  assert.deepEqual(mip.map(l=>l.size),[960,480,240,120,60,30,15])
  for(const [level,{data,size}] of mip.entries())for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=(y*size+x)*4,n=192>>level,t=Math.floor(y/n)*5+Math.floor(x/n)
    assert.equal(data[a],t*9);assert.equal(data[a+3],40+t*7)
  }
})

for(const profile of ['original','watershed'])test(profile+' woodland can pan and move through the old radius with exact identities and actual bounded submissions',async t=>{
  globalThis.GPUBufferUsage={VERTEX:4,COPY_DST:2}
  const before=performance.now(),region=createRegion(undefined,profile),pages=[]
  for(let j=0;j<FOREST_SIDE;j++)pages.push(...forestRow(region,j))
  const elapsed=performance.now()-before,entries=pages.flatMap(p=>p.entries)
  const id=(data,i=0)=>treeId(data[i],data[i+2])
  const p=pages.find(p=>p.id===12+14*FOREST_SIDE),keys=new Map()
  for(const q of p.entries)for(let n=0;n<q.records.length;n+=TREE_FLOATS)
    keys.set(id(q.records,n),[q.role,...q.records.subarray(n,n+TREE_FLOATS)])
  for(let j=112;j<120;j++)for(let i=96;i<104;i++)for(const a of plantPlot(region,i,j))
    assert.deepEqual(keys.get(a.id),[a.role,...a.transform])
  const planted=entries.reduce((n,p)=>n+p.count,0)
  if(profile==='original'){assert.equal(planted,792209);assert.equal(pages.length,214);assert.equal(entries.length,825)}
  else assert.ok(planted>650000&&planted<1000000&&pages.length>200&&entries.length>800)

  const v={},device={createBuffer(d){return {...d,destroy(){}}},queue:{writeBuffer(b,_offset,data){b.data=data.slice()}}}
  const gpu={device,buffer(data){return {data,static:true,destroy(){}}},pipeline:async label=>({program:label}),
    depthPipeline:async label=>({program:label})}
  const assetInfo=new Map()
  const makeAsset=role=>{
    if(!assetInfo.has(role)){
      const author=authorGeometry(role)
      try{
        assetInfo.set(role,{plan:author.plan,counts:author.geometry.map(g=>g.children.map(m=>m.geometry.index.count))})
      }finally{author.dispose()}
    }
    const {plan,counts}=assetInfo.get(role)
    return {role,packets:counts.map(part=>part.map(count=>({count,vertex:v,index:v,indexType:'uint16',material:{main:v,sun:v}}))),
      threshold:plan.thresholds.at(-1),choose:(fraction,prior)=>selectTreeLOD(plan,fraction*100,prior),
      atlasBounds:[0,.5,0,1],depth:v,shadow:v,dispose(){}}
  }
  let staged=0
  const forest=await createWorldPlants(gpu,region,{},{
    makeForest:async(seed,_signal,_progress,want)=>{staged++;assert.equal(want,profile);assert.equal(seed,region.seed);return pages},makeAsset
  })
  const prep=performance.now()
  await forest.prime()
  assert.ok(forest.ready);assert.equal(staged,1)
  assert.equal(entries.filter(q=>q.buffer?.static).length,entries.length)
  const staging=performance.now()-prep
  const csr=createStockCamera(1920,1080,{near:.8,far:34000}),
    c=await createResidentCamera(await readFile(new URL('../graph/camera.wasm',import.meta.url)),1920,1080,{near:.8,far:34000})
  const fov=53.13010419938223
  const point=(x,y,z,yaw,pitch)=>[x,y,z,...new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')).toArray(),fov]
  const low=Array.from({length:11},(_,i)=>{
    const x=2210+22*i,z=1710-82*i
    return point(x,region.heightAt(x,z)+20+i/4,z,-1.7+.19*i,-.15)
  })
  const high=Array.from({length:16},(_,i)=>point(3180,2900,7750,i/16*Math.PI*2,-.40))
  const rapid=[point(3180,1300,7750,0,-.36),point(3180,1300,7750,2.4,-.36),point(3180,1300,7750,0,-.36)]
  function view(cam,pose){
    const {clip,uniforms}=cam.prepare(pose,0)
    const primary=Array.from(clip.elements),mirror=primary.slice()
    for(let i=4;i<8;i++)mirror[i]*=-1
    return {clips:[primary,mirror,...sunFrames(pose,uniforms,region.heightAt).frames.map(f=>f.light)],focal:uniforms[39]}
  }
  function capture(crowns,kind,sun){
    const columns=[],seen=new Map(),identity=createHash('sha256')
    const totals={draws:0,atlas:0,staticBatches:0,staticInstances:0,mesh:0,atlasTris:0,meshTris:0}
    const slots=[]
    let tag=''
    function collect(buffer,instances,stride,type){
      for(let n=0;n<instances;n++){
        const i=n*stride,data=buffer.data,index=data.subarray(i,i+4).join(',')
        const prior=seen.get(index)
        // Mesh parts reuse the same instance binding; the same tree never
        // has two competing LODs or disappears as a page changes owner.
        if(prior&&prior.buffer===buffer){assert.equal(prior.type,type);continue}
        assert.ok(!prior,JSON.stringify({index,kind,type,prior:prior?.type}))
        seen.set(index,{buffer,type,transform:data.subarray(i,i+TREE_FLOATS)})
        if(sun){
          const [x,y,z,h]=data.subarray(i,i+4)
          assert.ok(sun.distanceToPoint(new Vector3(x,y+h*.53,z))>=-h*2.6-1e-4)
        }
      }
    }
    const pass={
      setPipeline(p){tag=p},setVertexBuffer(i,b){slots[i]=b},setBindGroup(){},setIndexBuffer(){},
      draw(n,instances){
        totals.draws++;totals.atlas+=instances;totals.atlasTris+=instances*n/3
        if(slots[0].static){totals.staticBatches++;totals.staticInstances+=instances}
        collect(slots[0],instances,16,'atlas')
        columns.push([tag,n,instances,slots[0].static??false])
      },
      drawIndexed(n,instances){
        totals.draws++;totals.meshTris+=instances*n/3
        const start=seen.size
        collect(slots[1],instances,12,'mesh')
        totals.mesh+=seen.size-start
        columns.push([tag,n,instances,false])
      }
    }
    if(kind<0)crowns.draw(pass);else crowns.depthDraw(pass,kind)
    for(const [key,value] of seen){identity.update(key);identity.update(value.type)}
    return {...totals,hash:identity.digest('hex'),seen,columns}
  }
  const all=[],time=performance.now()
  for(const [course,points] of [['low',low],['high',high],['rapid',rapid]]){
    for(const [i,pose] of points.entries()){
      const a=view(csr,pose),b=view(c,pose)
      assert.deepEqual(a,b)
      const plan=forest.prepare(pose,a.clips,a.focal)
      const sun=a.clips.slice(2).map(x=>new Frustum().setFromProjectionMatrix(new Matrix4().fromArray(x),WebGPUCoordinateSystem))
      // Per-plane sphere admission for both actual cascade orientations.
      const casters=sun.map(f=>({distanceToPoint(point){return Math.min(...f.planes.map(p=>p.distanceToPoint(point)))}}))
      const ops=['forward+reflection candidates','near sun','far sun'].map((_,k)=>capture(plan,k-1,casters[k-1]))
      assert.equal(ops[0].atlas,plan.stats.impostors)
      assert.equal(ops[0].staticBatches,plan.stats.staticDraws)
      assert.equal(ops[0].mesh,plan.stats.mesh.reduce((n,v)=>n+v,0))
      assert.ok(ops.slice(1).every(q=>q.staticBatches===0))
      assert.equal(ops[2].mesh,0)
      assert.equal(ops[1].meshTris,plan.stats.nearCascadeMeshTriangles)
      assert.ok(ops[1].meshTris<=plan.stats.nearCascadeMeshBudget&&plan.stats.nearCascadeMeshBudget===1_600_000)
      assert.ok(ops[0].staticBatches<=entries.length)
      if(course==='rapid'&&i!==1)assert.ok(plan.stats.farthestPage>4000&&plan.stats.pastOldRadius>10000)
      all.push({course,i,atlas:ops[0].atlas,farther:plan.stats.farthestPage,tall:plan.stats.pastOldRadius,
        ops:ops.map(({seen,columns,...receipt})=>receipt)})
    }
  }
  const rotated=all.filter(f=>f.course==='rapid')
  assert.equal(rotated[0].ops[0].hash,rotated[2].ops[0].hash)
  assert.notEqual(rotated[0].ops[0].hash,rotated[1].ops[0].hash)
  assert.equal(staged,1)
  assert.ok(all.some(f=>f.course==='low'&&f.ops[0].mesh>0))
  const maxima=(samples,k)=>Object.fromEntries(
    ['draws','atlas','staticBatches','staticInstances','mesh','atlasTris','meshTris'].map(key=>
      [key,Math.max(...samples.map(s=>s.ops[k][key]))]))
  const figures=Object.fromEntries(['low','high','rapid'].map(course=>[
    course,Object.fromEntries(['forwardAndReflectionCandidates','nearSun','farSun'].map((op,k)=>[op,maxima(all.filter(q=>q.course===course),k)]))
  ]))
  t.diagnostic(JSON.stringify({scope:'CPU only: complete real seed, real author mesh triangle counts, no textures/raster/driver timing',
    placementMs:Math.round(elapsed),cpuMockStagingMs:Math.round(staging),qaMs:Math.round(performance.now()-time),
    profile,trees:planted,immutableVramBytes:planted*64,staticRoleBatches:entries.length,farPageMetres:Math.max(...all.map(f=>f.farther)),figures}))
  forest.dispose()
})

test('watershed river and lake, road interior, and reserved pads exclude every foliage producer',()=>{
  const region=createRegion(undefined,'watershed'),w=region.watershed,visited=new Set()
  const sites=[
    ...w.roads.flatMap(s=>[[s.a.x,s.a.z],[(s.a.x+s.b.x)*.5,(s.a.z+s.b.z)*.5]]),
    ...w.pads.map(p=>[p.x,p.z]),w.lake.centre
  ]
  let samples=0
  for(const [x,z] of sites){
    const f=region.surfaceAt(x,z)
    if(f.waterDepth>.012||f.road>.15||f.parcel>.12){
      assert.equal(grassCoverage(region,x,z),0)
      samples++
    }
    const p=plotAt(x,z),id=p.join(',')
    if(visited.has(id))continue
    visited.add(id)
    for(const kind of ['tree','shrub','flower'])for(const g of plantPlot(region,...p,kind)){
      const [a,,b]=g.transform
      const field=region.surfaceAt(a,b)
      assert.ok(field.waterDepth<=.014&&field.road<=.154&&field.parcel<=.124,JSON.stringify({kind,field}))
      assert.ok(Math.abs(g.ground-region.heightAt(a,b))<.008)
    }
  }
  assert.ok(samples>100&&visited.size>35)
})

test('an individual crown keeps the exact transform from near mesh to far atlas and back',async()=>{
  globalThis.GPUBufferUsage={VERTEX:4,COPY_DST:2}
  const terrain=createRegion(undefined,'watershed'),page=forestRow(terrain,14,12,13)[0]
  assert.ok(page?.entries.length)
  let chosen
  for(const q of page.entries)for(let i=0;i<q.records.length;i+=TREE_FLOATS)
    if(!chosen||q.records[i+3]>chosen[3])chosen=q.records.subarray(i,i+TREE_FLOATS)
  assert.ok(chosen[3]>10)
  const [x,y,z,h]=chosen,v={}
  const device={createBuffer(d){return {...d,destroy(){}}},queue:{writeBuffer(b,_offset,data){b.data=data.slice()}}}
  const gpu={device,buffer(data){return {data,destroy(){}}},pipeline:async label=>({program:label}),
    depthPipeline:async label=>({program:label})}
  const plants=await createWorldPlants(gpu,terrain,{},{
    makeForest:async()=>[page],makeAsset:()=>({
      packets:Array.from({length:3},()=>[{vertex:v,index:v,indexType:'uint16',count:3,material:{main:v,sun:v}}]),
      choose:fraction=>fraction<.06?3:0,threshold:6,atlasBounds:[0,.5,0,1],depth:v,shadow:v,dispose(){}
    })
  })
  const lens=createStockCamera(1920,1080,{near:.8,far:34000})
  function see(dx,dy,dz){
    const yaw=Math.atan2(dx,dz),pitch=Math.atan2(.53*h-dy,Math.hypot(dx,dz))
    const position=[x+dx,y+dy,z+dz,...new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')).toArray(),53.13010419938223]
    const p=lens.prepare(position,0),pass=plants.prepare(position,[p.clip.elements],p.uniforms[39])
    const seen=new Set(),slots=[]
    function inspect(b,n,step,type){
      for(let i=0;i<n;i++)if(chosen.every((q,j)=>q===b.data[i*step+j]))seen.add(type)
    }
    pass.draw({setPipeline(){},setBindGroup(){},setIndexBuffer(){},setVertexBuffer(i,b){slots[i]=b},
      draw(_vertices,n){inspect(slots[0],n,16,'atlas')},drawIndexed(_index,n){inspect(slots[1],n,12,'mesh')}})
    return [...seen]
  }
  try{
    await plants.prime()
    assert.deepEqual(see(24,8,34),['mesh'])
    assert.deepEqual(see(1130,110,1690),['atlas'])
    assert.deepEqual(see(24,8,34),['mesh'])
  }finally{plants.dispose()}
})
