import {Box3,Frustum,Matrix4,Sphere,Vector3,WebGPUCoordinateSystem} from 'three'
import {selectTreeLOD} from 'threejs-tree-gen'
import {cooperate} from '../flight/load-tasks.mjs'
import {authorBakeTree} from './plant-mesh-source.mjs'
import {bakeAuthorAtlas,uploadAuthorAtlas} from './author-atlas.mjs'
import {boundCrownBlocks,visitCrownPage,crownScope} from './crown-blocks.mjs'
import {crownExtent,meshViews} from './crown-mesh.mjs'
import {ridgeCullPlanes} from './ridge-cull.mjs'
import {createPlantBatch} from './plant-batch.mjs'
import {plantPlot,plotAt,PLOT,KINDS} from './planting.mjs'
import {WORLD} from './region.mjs'
import {SHADOW} from './lighting/sun-frame.mjs'
import {TREE_FLOATS,TREE_ROLES,FOREST_SIDE,FOREST_ATLAS_BYTE_LIMIT,entriesIn,radiusPhase,treeId,packAtlasPage,CROWN_BLEND_START,crownMeshShare,packCrownBlend} from './forest-pages.mjs'
import {forestShading,atlasLighting,crownShadowShader} from './shader-sources.mjs'
import {crownVolume} from '../vendor/ridge/src/coast/crown.js'
import original from '../vendor/ridge/src/coast/forest.wgsl?raw'
import depthShader from './author-depth.wgsl?raw'

const plotCount=WORLD.size/PLOT
const NEAR_MESH_TRIANGLES=1_600_000
function regularPbr(gpu,role,map){
  const {data,width,height}=map.albedo.image
  const base=gpu.textureData(role+' author albedo',width,height,data,map.albedo.mipmaps.length?map.albedo.mipmaps:null)
  const normal=map.normal.image.data,orm=map.orm.image.data,relief=new Uint8Array(data.length)
  for(let i=0;i<relief.length;i+=4){
    relief[i]=normal[i];relief[i+1]=normal[i+1];relief[i+2]=orm[i];relief[i+3]=orm[i+1]
  }
  const detail=gpu.textureData(role+' author normal roughness + occlusion',width,height,relief)
  return {base,detail}
}
function requestAuthorPacket(role,signal,progress){
  const worker=new Worker(new URL('./plant-worker.mjs',import.meta.url),{type:'module'})
  return new Promise((resolve,reject)=>{
    const clean=()=>{worker.terminate();signal.removeEventListener('abort',abort)}
    const stop=e=>{clean();reject(e)}
    const abort=()=>stop(signal.reason??new DOMException('Stopped','AbortError'))
    worker.onmessage=({data})=>{
      if(data.kind==='progress'){progress?.(data.text);return}
      if(data.kind==='packet'){clean();resolve(data.data);return}
      stop(Error(data.text??'Author plant worker stopped'))
    }
    worker.onerror=e=>stop(Error(e.message))
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort()
    else worker.postMessage(role)
  })
}
function requestForestPages(seed,signal,onProgress,profile){
  const worker=new Worker(new URL('./forest-worker.mjs',import.meta.url),{type:'module'})
  return new Promise((resolve,reject)=>{
    const rows=[],finish=fn=>value=>{worker.terminate();signal.removeEventListener('abort',abort);fn(value)}
    const ok=finish(resolve),fail=finish(reject),abort=()=>fail(signal.reason??new DOMException('Stopped','AbortError'))
    worker.onerror=e=>fail(Error(e.message))
    worker.onmessage=({data})=>{
      if(data.kind==='row'){
        if(data.row!==rows.length||!Array.isArray(data.pages)){fail(Error('Forest index rows are incomplete'));return}
        rows.push(data.pages)
        onProgress?.('Placing world woodland · '+rows.length+'/'+FOREST_SIDE+' rows')
      }else if(data.kind==='complete'){
        if(rows.length!==FOREST_SIDE){fail(Error('Forest index did not cover the map'));return}
        ok(rows.flat())
      }else fail(Error(data.text??'Forest index worker stopped'))
    }
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort();else worker.postMessage({seed,profile})
  })
}
function opaqueCaster(source){
  const vertex=source.slice(0,source.indexOf('// Density follows'))
  if(!vertex.includes('fn vertex('))throw Error('Pinned shadow foliage vertex seam moved')
  return vertex+`
@fragment fn shadowPixel(p:Plant) {
  // Same foliage albedo/alpha source and centre threshold as colour A2C.
  // Single-sample sunlight pass uses opacity silhouette, not solid quads.
  let alpha=textureSample(albedo,linearRepeat,p.uv).a;
  if p.tint.w>.5 && alpha<.34 {discard;}
}
`
}
export async function createWorldPlants(gpu,region,cloud,{signal,onProgress,makeForest=requestForestPages,makeAsset=null,parallelPrep=false,requiredRoles=TREE_ROLES,allowLocal=true,reuseUploads=false,crownSDF=false,packedCrowns=false,splitCrowns=false,identity=(role,t)=>treeId(t[0],t[2])}={}){
  const meshAttrs=[['vertex',3,3,2,4],['instance',4,4,4]],atlasAttrs=[['instance',4,4,4,4]]
  const [meshPipeline,depthPipeline,meshSun,atlasSun]=await Promise.all([
    gpu.pipeline('forest',forestShading(original,packedCrowns),meshAttrs,4),
    gpu.pipeline('author depth atlas',atlasLighting(depthShader,packedCrowns),atlasAttrs,5),
    gpu.depthPipeline('Foliage alpha sun caster',opaqueCaster(forestShading(original)),meshAttrs,1,'shadowPixel'),
    // The authored impostor code can keep the unused colour entrypoint, but
    // the shadow-only layout never binds the depth map that is being written.
    gpu.depthPipeline('Foliage reconstructed depth sun caster',crownShadowShader(depthShader,packedCrowns),atlasAttrs,packedCrowns?1:2,'shadowPixel')
  ])
  const cache=new Map(),assets=new Map(),lods=new Map(),batches=new Map(),staticBuffers=[]
  // Mutable classifications live only around the current camera and sun.
  // Keep immutable world buffers as the single source of transform data.
  const hotPages=new Map(),edges=crownSDF?new Uint8Array(4):null
  const range=Math.ceil(460/PLOT)+1
  let outstanding=null,error=null,closed=false,worldPages=null,primeJob=null,worldCount=0,frameId=0
  const foliageBoxes=new Box3(),radiusBox=new Sphere(new Vector3(),1)
  const halt=new AbortController()
  const abort=()=>halt.abort(signal?.reason)
  signal?.addEventListener('abort',abort,{once:true})
  if(signal?.aborted)abort()
  let localStream=false,plotMisses=0
  function storePlot(id,records){
    cache.set(id,records)
    if(cache.size>900)cache.delete(cache.keys().next().value)
  }
  function forecast(pose,list){
    if(!allowLocal)return
    localStream=true
    const [x,y,z]=pose,[i,j]=plotAt(x,z),reach=range+1
    for(let b=Math.max(0,j-reach);b<=Math.min(plotCount-1,j+reach);b++)
      for(let a=Math.max(0,i-reach);a<=Math.min(plotCount-1,i+reach);a++){
        const cx=WORLD.x0+(a+.5)*PLOT,cz=WORLD.z0+(b+.5)*PLOT,d=Math.hypot(x-cx,z-cz)
        if(d>=620)continue
        const height=y-region.heightAt(cx,cz)
        for(const kind of ['shrub','flower']){
          const id=a+','+b+','+kind
          if(cache.has(id)){
            const keep=cache.get(id)
            cache.delete(id);cache.set(id,keep)
            continue
          }
          const margin=kind==='shrub'?Math.max(d-460,height-180):Math.max(d-175,height-68)
          if(margin>=160)continue
          list.push({key:'plot:'+id,margin,payload:{kind,i:a,j:b},ready:()=>cache.has(id),
            install:({packed,ids,roles})=>{
              if(ids.length*12!==packed.length||ids.length!==roles.length)throw Error('Invalid streamed plant records')
              storePlot(id,ids.map((key,n)=>({id:key,role:roles[n],transform:packed.subarray(n*12,n*12+12)})))
            }})
        }
      }
  }
  function plot(i,j,kind){
    const id=i+','+j+','+kind
    if(!cache.has(id)){
      // A camera cut must never silently remove real vegetation. Count
      // any emergency generation so benchmark validation can reject it.
      if(localStream)plotMisses++
      storePlot(id,plantPlot(region,i,j,kind))
    }
    return cache.get(id)
  }
  // Original 4K bark/leaf maps are large. On capable devices overlap
  // just one extra CPU packet with the active species. Atlas bakes, bind
  // groups and WebGPU uploads still commit in the exact authored order.
  const packetsAhead=new Map()
  const workers=parallelPrep&&!makeAsset&&globalThis.navigator?.hardwareConcurrency>=8&&
    globalThis.navigator?.deviceMemory>=8?2:1
  function requestPacket(role){
    if(!packetsAhead.has(role)){
      const promise=requestAuthorPacket(role,halt.signal,text=>{
        if(outstanding?.role===role)onProgress?.((KINDS[role]??role)+': '+text)
      })
      // A speculative request can fail before its turn in the sequence.
      // Observe the rejection now and propagate it when consumed below.
      promise.catch(()=>{})
      packetsAhead.set(role,promise)
    }
    return packetsAhead.get(role)
  }
  async function add(role){
    halt.signal.throwIfAborted()
    const packet=await requestPacket(role),h=packet.height
    packetsAhead.delete(role)
    halt.signal.throwIfAborted()
    const tree=authorBakeTree(packet),textures=[],buffers=[]
    let atlas=null
    try{
      const ready=await bakeAuthorAtlas({tree},{sourceTree:tree,signal:halt.signal,progress:(a,b)=>onProgress?.('Baking '+(KINDS[role]??role)+' '+a+'/'+b)})
      halt.signal.throwIfAborted()
      onProgress?.('Preparing exact atlas mip and upload · '+(KINDS[role]??role))
      atlas=await uploadAuthorAtlas(gpu.device,ready,{signal:halt.signal,packedCrowns})
      const volume=crownVolume(gpu.device,tree.children[1].geometry,h)
      const materials={}
      for(const kind of ['bark','leaf']){
        const m=regularPbr(gpu,role+' '+kind,packet.materials[kind])
        textures.push(m.base.texture,m.detail.texture)
        materials[kind]={main:meshPipeline.bind([m.base.view,m.detail.view,volume,cloud.shadow]),sun:meshSun.bind([m.base.view])}
      }
      const packets=packet.packed.map(level=>level.flatMap(m=>{
        const {floats,indices}=m
        if(!indices.length)return []
        const vertex=gpu.buffer(floats),index=gpu.buffer(indices,GPUBufferUsage.INDEX)
        buffers.push(vertex,index)
        return [{vertex,index,count:indices.length,indexType:indices instanceof Uint16Array?'uint16':'uint32',material:materials[m.part]}]
      }))
      const extents=splitCrowns?packet.packed.map(crownExtent):null
      const depth=depthPipeline.bind([atlas.color,atlas.surface,cloud.shadow,atlas.material,volume])
      const plan=packet.plan
      return {role,packets,extents,threshold:plan.thresholds.at(-1),hysteresis:plan.hysteresis,shadow:atlasSun.bind(packedCrowns?[atlas.material]:[atlas.color,atlas.surface]),choose:(fraction,prior)=>selectTreeLOD(plan,fraction*100,prior),atlasBounds:[...ready.center.map(x=>x/h),ready.radius/h],depth,
        dispose(){atlas.dispose();textures.forEach(t=>t.destroy());buffers.forEach(b=>b.destroy())}}
    }catch(e){
      atlas?.dispose();textures.forEach(t=>t.destroy());buffers.forEach(b=>b.destroy());throw e
    }finally{tree.dispose()}
  }
  function start(role){
    if(outstanding||closed||error)return
    outstanding={role}
    outstanding.promise=Promise.resolve().then(()=>makeAsset?makeAsset(role,{meshPipeline,depthPipeline,meshSun,atlasSun}):add(role)).then(asset=>{
      if(closed)asset.dispose();else assets.set(role,asset)
    }).catch(e=>{if(!closed&&!halt.signal.aborted)error=e}).finally(()=>{outstanding=null})
  }
  async function acquireRoles(roles){
    for(const role of roles){
      halt.signal.throwIfAborted()
      while(!assets.has(role)){
        if(error)throw error
        start(role)
        if(workers>1&&outstanding?.role===role){
          const next=roles.find(k=>k!==role&&!assets.has(k))
          requestPacket(role)
          if(next&&packetsAhead.size<workers)requestPacket(next)
        }
        const waiting=outstanding?.promise
        if(!waiting)throw Error('Required flower/forest atlas did not start: '+role)
        await waiting
        halt.signal.throwIfAborted()
      }
    }
  }
  function prime(){
    if(primeJob)return primeJob
    primeJob=(async()=>{
      const placed=Promise.resolve(makeForest(region.seed,halt.signal,onProgress,region.profile))
      // Prepare pinned species in a separate worker while placements build.
      // Every whole-world atlas is ready before the first moving frame.
      const [pages]=await Promise.all([placed,acquireRoles(requiredRoles)])
      let expected=0
      for(const p of pages)for(const q of p.entries){
        if(q.records.length!==q.count*TREE_FLOATS||!assets.has(q.role))throw Error('Invalid or missing static crown inputs')
        expected+=q.count
      }
      if(expected*64>FOREST_ATLAS_BYTE_LIMIT)throw Error('Full forest exceeds the immutable atlas instance budget; no trees were silently cut')
      let deferredBytes=0,uploads=0
      for(const p of pages){
        for(const q of p.entries){
          halt.signal.throwIfAborted()
          const asset=assets.get(q.role),packed=packAtlasPage(q.records,asset.atlasBounds)
          q.buffer=gpu.buffer(packed)
          if(reuseUploads||crownSDF)q.blocks=boundCrownBlocks(q.records)
          staticBuffers.push(q.buffer);deferredBytes+=packed.byteLength;uploads++
          // Yield during initial device uploads without advancing flight
          // time or revealing an incomplete forest to the player.
          if(deferredBytes>4*1024**2){
            onProgress?.('Uploading complete woodland · '+uploads+' batches')
            await cooperate(halt.signal);deferredBytes=0
          }
        }
      }
      halt.signal.throwIfAborted()
      worldCount=expected;worldPages=pages
    })().catch(e=>{halt.abort(e);throw e})
    return primeJob
  }
  function scopeOf(frusta,shape,test,enabled=15){
    let scope=0
    for(let i=0;i<frusta.length;i++)if((enabled&(1<<i))&&frusta[i][test](shape))scope|=1<<i
    return scope
  }
  function visible(pose,clips,focal,draws,stats){
    const [i,j]=plotAt(pose[0],pose[2]),[ex,ey,ez]=pose
    const frusta=clips.map(elements=>new Frustum().setFromProjectionMatrix(new Matrix4().fromArray(elements),WebGPUCoordinateSystem))
    const lit=new Map(),box=foliageBoxes,near=radiusBox,corner=new Vector3()
    function store(role,id,transform,x,y,z,h,scope){
      const distance=Math.hypot(x-ex,y+h*.53-ey,z-ez)
      const fraction=.5*focal*h/Math.max(h,distance)
      if(!lit.has(role))lit.set(role,[])
      lit.get(role).push({id,transform,fraction,distance,scope})
    }
    function admit(transform,id,role,maybeScope=15){
      const [x,y,z,h]=transform
      near.center.set(x,y+h*.53,z);near.radius=h*2.6
      const scope=scopeOf(frusta,near,'intersectsSphere',maybeScope)
      if(!scope)return
      store(role,id,transform,x,y,z,h,scope)
    }
    let pageRole,roots,visibleRoots
    const classify=(records,n,possible,inside)=>{
      stats.crownVisits++
      const x=records[n],y=records[n+1],z=records[n+2],h=records[n+3]
      const scope=possible===inside?inside:crownScope(frusta,edges,possible,inside,x,y+h*.53,z,h*2.6)
      if(!scope)return
      const i=n/TREE_FLOATS
      let p=roots[i]
      if(!p)p=roots[i]={transform:records.subarray(n,n+TREE_FLOATS),id:null,history:null,distance:0,fraction:0,scope:0}
      p.scope=scope
      // Distant sun casters only need transform and atlas bounds. All colour
      // selections and possible near mesh casters retain the full test.
      if(scope&7){
        if(p.id===null)p.id=identity(pageRole,p.transform)
        p.distance=Math.hypot(x-ex,y+h*.53-ey,z-ez)
        p.fraction=.5*focal*h/Math.max(h,p.distance)
      }
      if(!visibleRoots){
        visibleRoots=lit.get(pageRole)
        if(!visibleRoots)lit.set(pageRole,visibleRoots=[])
      }
      visibleRoots.push(p)
    }
    const visit=(records,n,possible,inside)=>{
      stats.crownVisits++
      const x=records[n],y=records[n+1],z=records[n+2],h=records[n+3]
      let scope=inside
      if(possible!==inside){
        near.center.set(x,y+h*.53,z);near.radius=h*2.6
        scope|=scopeOf(frusta,near,'intersectsSphere',possible&~inside)
      }
      if(!scope)return
      const transform=records.subarray(n,n+TREE_FLOATS)
      store(pageRole,identity(pageRole,transform),transform,x,y,z,h,scope)
    }
    function detailed(q,scope){
      if(!crownSDF)return visitCrownPage(q.records,q.blocks,frusta,scope,visit)
      let hot=hotPages.get(q)
      if(!hot)hotPages.set(q,hot={entries:new Array(q.count),frame:0})
      hot.frame=frameId;roots=hot.entries;visibleRoots=null
      visitCrownPage(q.records,q.blocks,frusta,scope,classify,edges)
    }
    for(const page of worldPages)for(const q of page.entries){
      box.min.fromArray(q.lo);box.max.fromArray(q.hi)
      const {scope,min}=entriesIn(q,scopeOf(frusta,box,'intersectsBox'),ex,ey,ez)
      if(!scope)continue
      const asset=assets.get(q.role)
      pageRole=q.role
      // Deterministic identity stays the same over either branch. Near
      // pages retain the pinned per-tree screen-height/hysteresis rules.
      if(radiusPhase(q,focal,min,asset.threshold*CROWN_BLEND_START)){
        detailed(q,scope)
      }else{
        if(scope&3){
          draws.push({kind:0,buffer:q.buffer,count:q.count,depth:asset.depth,shadow:asset.shadow})
          stats.totalEligible+=q.count;stats.impostors+=q.count;stats.triangles+=2*q.count
          stats.staticDraws++;stats.farImpostors+=q.count;stats.farthestPage=Math.max(stats.farthestPage,Math.round(min))
          if(scope&1){stats.primaryExpected+=q.count;stats.primaryImpostors+=q.count;stats.primaryFarPages++}
          if(min>1400)stats.pastOldRadius+=q.count
        }
        // The flat sun boxes are far smaller than an immutable colour
        // page. Keep these exact per-crown caster subsets rather than
        // sending an entire intersecting kilometre of trees to each band.
        if(scope&12)detailed(q,scope&12)
      }
    }
    if(crownSDF&&frameId%30===0)for(const [q,hot] of hotPages)
      if(hot.frame<frameId-120)hotPages.delete(q)
    // Short vegetation retains its original close camera budget and field.
    // Tree coverage is deliberately *not* bounded by this small ring.
    if(allowLocal)for(let b=Math.max(0,j-range);b<=Math.min(plotCount-1,j+range);b++)
      for(let a=Math.max(0,i-range);a<=Math.min(plotCount-1,i+range);a++){
        const tx=WORLD.x0+a*PLOT,tz=WORLD.z0+b*PLOT
        corner.set(tx+PLOT*.5,0,tz+PLOT*.5)
        const d=Math.hypot(corner.x-ex,corner.z-ez)
        if(d>=460)continue
        box.min.set(tx,-1000,tz);box.max.set(tx+PLOT,1600,tz+PLOT)
        const mask=scopeOf(frusta,box,'intersectsBox')
        if(!mask)continue
        const ground=region.heightAt(corner.x,corner.z),groups=[]
        if(ey<ground+180)groups.push('shrub')
        if(d<175&&ey<ground+68)groups.push('flower')
        for(const kind of groups)for(const p of plot(a,b,kind)){
          const [x,y,z,h]=p.transform
          if(.5*focal*h/Math.max(h,Math.hypot(x-ex,y+h*.53-ey,z-ez))>=.00185)
            admit(p.transform,p.id,p.role,mask)
        }
      }
    return lit
  }
  return {
    prime,forecast,assetWorkers:workers,
    localStats:()=>({plots:cache.size,misses:plotMisses}),
    async prepareAllRoles(){
      await prime()
      await acquireRoles(Object.keys(KINDS))
      return assets.size
    },
    get ready(){return worldPages!==null},
    wait(){if(error)throw error;return outstanding?.promise??null},
    prepare(pose,clips,focal){
      if(error)throw error
      halt.signal.throwIfAborted()
      if(!worldPages)throw Error('Whole-map woodland is not staged')
      frameId++
      const pending=[],draws=[]
      const stats={mesh:[0,0,0],impostors:0,totalEligible:0,readySpecies:assets.size,readyWorldSpecies:requiredRoles.reduce((n,k)=>n+Number(assets.has(k)),0),missing:0,triangles:0,
        worldTrees:worldCount,crownVisits:0,instanceUploadBytes:0,instanceReusedBytes:0,atlasInstanceBytes:worldCount*64,staticDraws:0,farImpostors:0,farthestPage:0,pastOldRadius:0,
        primaryExpected:0,primaryMesh:0,primaryImpostors:0,overlap:0,primaryOverlap:0,primaryFarPages:0,plannedDraws:0}
      const scene=visible(pose,clips,focal,draws,stats)
      const planes=splitCrowns?[ridgeCullPlanes(clips[0]),ridgeCullPlanes(clips[1])]:null
      if(planes)stats.views=planes.map(()=>({meshCulled:0,trianglesRemoved:0,draws:0}))
      const nearCandidates=[],nearLevels=new Map()
      for(const [role,plants] of scene){
        const asset=assets.get(role)
        if(!asset)continue
        const triangles=asset.packets.map(parts=>parts.reduce((n,p)=>n+p.count/3,0))
        for(const p of plants){
          if(!(p.scope&4))continue
          const dx=p.transform[0]-pose[0],dz=p.transform[2]-pose[2],d=dx*dx+dz*dz
          const texels=p.transform[3]*SHADOW.resolution/(2*SHADOW.radii[0])
          if(d>90**2||texels<38||p.fraction<.0045)continue
          const tier=d<58**2&&p.fraction>.024?1:2
          nearCandidates.push({p,d,tier,triangles})
        }
      }
      nearCandidates.sort((a,b)=>a.d-b.d||a.p.id.localeCompare(b.p.id))
      let nearLeft=NEAR_MESH_TRIANGLES
      for(const {p,tier,triangles} of nearCandidates)for(let l=tier;l<=2;l++){
        const amount=triangles[l]
        if(!amount||amount>nearLeft)continue
        nearLeft-=amount;nearLevels.set(p,l);break
      }
      stats.nearCascadeMeshBudget=NEAR_MESH_TRIANGLES
      stats.nearCascadeMeshTriangles=NEAR_MESH_TRIANGLES-nearLeft
      for(const [role,plants] of scene){
        if(!assets.has(role)){
          for(const p of plants){
            if(p.scope&3)stats.totalEligible++
            if(p.scope&1)stats.primaryExpected++
          }
          pending.push([role,Math.min(...plants.map(p=>p.distance))])
          stats.missing+=plants.length;continue
        }
        const asset=assets.get(role),choice=Array.from({length:3},()=>Array.from({length:4},()=>[]))
        const available=n=>asset.packets[n]?.length?n:3
        for(const p of plants){
          if(p.scope&3){
            stats.totalEligible++
            if(p.scope&1)stats.primaryExpected++
            // The history map can replace a record only after a prune.
            // Keep the same object for duplicate identities and refresh
            // a cold handle on re-entry after its eviction window.
            let state=p.history&&p.history.tick>=frameId-120?p.history:lods.get(p.id)
            const level=available(asset.choose(p.fraction,state?.level??0))
            if(!state){state={level,tick:frameId};lods.set(p.id,state)}
            else{state.level=level;state.tick=frameId}
            if(crownSDF)p.history=state
            const mesh=level<3?level:available(2)
            const w=mesh<3&&Number.isFinite(asset.hysteresis)?crownMeshShare(p.fraction,asset.threshold,asset.hysteresis):(level<3?1:0)
            if(w>=1)choice[0][mesh].push(p)
            else if(w<=0)choice[0][3].push(p)
            else{
              // Same placement/packet for both tiers. Complementary screen
              // coverage alone changes. Depth/sun passes never double-cast.
              const blend=packCrownBlend(p.transform[7],w),nearMain=w>=.5
              choice[0][mesh].push({...p,blend,primary:nearMain})
              choice[0][3].push({...p,blend,primary:!nearMain})
              stats.overlap++;if(p.scope&1)stats.primaryOverlap++
            }
          }
          // Closest actual shallow-band casters can use mesh depth.
          // Others keep exactly the same occupied place in the atlas path.
          if(p.scope&4)choice[1][nearLevels.get(p)??3].push(p)
          // At 510 m / 2048 px, the original 192px multi-view
          // reconstructed depth captures the relevant far silhouette.
          // Every caster in the cascade is still there.
          if(p.scope&8)choice[2][3].push(p)
        }
        for(const [kind,levels] of choice.entries())for(const [level,roots] of levels.entries()){
          if(!roots.length)continue
          const isDepth=level===3,key=role+':'+level+':'+kind
          if(!batches.has(key))batches.set(key,createPlantBatch(gpu.device,{reuseUploads,immutableCasters:crownSDF&&kind!==0}))
          const {buffer,uploaded,reused}=batches.get(key).stage(roots,isDepth?asset.atlasBounds:null)
          stats.instanceUploadBytes+=uploaded;stats.instanceReusedBytes+=reused
          if(!kind){
            // An overlap intentionally submits two complementary masks, but
            // the readiness/H counters count the one primary owner only.
            const primary=roots.reduce((sum,v)=>sum+Number(Boolean(v.scope&1)&&v.primary!==false),0)
            if(isDepth)stats.primaryImpostors+=primary;else stats.primaryMesh+=primary
            if(isDepth){stats.impostors+=roots.length;stats.triangles+=2*roots.length}
            else{stats.mesh[level]+=roots.length;stats.triangles+=asset.packets[level].reduce((n,p)=>n+p.count/3,0)*roots.length}
          }
          const ranges=planes&&!kind&&!isDepth?meshViews(asset.extents?.[level],roots,planes,
            asset.packets[level].reduce((n,p)=>n+p.count/3,0),stats.views):null
          draws.push({kind,buffer,count:roots.length,ranges,
            ...(isDepth?{depth:asset.depth,shadow:asset.shadow}:{packets:asset.packets[level]})})
        }
      }
      stats.plannedDraws=draws.reduce((n,p)=>n+(p.kind?0:p.depth?1:p.packets.length),0)
      if(planes)stats.views.forEach((v,i)=>{
        v.draws=stats.plannedDraws
        for(const d of draws)if(d.ranges)v.draws+=(d.ranges[i].length/2-1)*d.packets.length
      })
      if(frameId%120===0)for(const [id,state] of lods)if(state.tick<frameId-120)lods.delete(id)
      pending.sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]))
      if(pending.length)start(pending[0][0])
      function draw(pass,kind,view=-1){
        let n=0
        for(const batch of draws){
          if(batch.kind!==kind)continue
          if(batch.depth){
            pass.setPipeline((kind?atlasSun:depthPipeline).program);pass.setVertexBuffer(0,batch.buffer)
            pass.setBindGroup(1,kind?batch.shadow:batch.depth);pass.draw(6,batch.count);n++
          }else{
            const runs=view<0?null:batch.ranges?.[view]
            if(runs&&!runs.length)continue
            pass.setPipeline((kind?meshSun:meshPipeline).program);pass.setVertexBuffer(1,batch.buffer)
            for(const p of batch.packets){
              pass.setBindGroup(1,kind?p.material.sun:p.material.main)
              pass.setVertexBuffer(0,p.vertex);pass.setIndexBuffer(p.index,p.indexType)
              if(runs)for(let j=0;j<runs.length;j+=2){pass.drawIndexed(p.count,runs[j+1],0,0,runs[j]);n++}
              else{pass.drawIndexed(p.count,batch.count);n++}
            }
          }
        }
        return n
      }
      return {stats,draw:pass=>draw(pass,0,0),reflect:pass=>draw(pass,0,1),depthDraw:(pass,i)=>draw(pass,i+1)}
    },
    dispose(){closed=true;packetsAhead.clear();hotPages.clear();halt.abort();signal?.removeEventListener('abort',abort);assets.forEach(a=>a.dispose());staticBuffers.forEach(b=>b.destroy());batches.forEach(b=>b.dispose())}
  }
}
