import {fetchAsset,launchStage} from '../flight/asset-fetch.mjs'
import {openGPU} from '../vendor/ridge/src/coast/gpu.js?resident-bench'
import {createStockCamera} from '../graph/camera-stock.mjs'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {createRegion,WORLD,LODS} from './region.mjs'
import {createTerrainPager,cellCaster,seamIndices} from './cells.mjs'
import {createWorldIrradiance,worldIrradianceOptions} from './lighting/solver-gpu.mjs'
import {createSceneSun,worldSunOptionsFor} from './lighting/sun-gpu.mjs'
import {createContact} from './lighting/contact-gpu.mjs'
import contactOut from './lighting/contact-out.wgsl?raw'
import {presentLinear} from './grade.mjs'
import {createHeatPresenter,heatPresent} from './heat-gpu.mjs'
import {createMeadowCover} from './meadow-gpu.mjs'
import {createWorldPlants} from './plants-gpu.mjs'
import {createCloudLayer} from './cloud-gpu.mjs'
import {noSkyHistory} from './cloud-march.mjs'
import {makeSurfaceAtlas} from './surface/material-atlas.mjs'
import {createShoreStones,createStoneContact} from './surface/shore-stones.mjs'
import stoneSource from './surface/shore-stones.wgsl?raw'
import {loadSand} from './surface/sand.mjs'
import matterShader from './surface/matter.wgsl?raw'
import {watershedTerrain,matterTerrain} from './surface/material-shader.mjs'
import {flightDomain} from './world-flight.mjs'
import {cooperate} from '../flight/load-tasks.mjs'
import {afterFrame} from '../flight/after-frame.mjs'
import {distanceStream} from './distance-stream.mjs'
import {openingWorld} from './launch-check.mjs'
import landShader from './terrain.wgsl?raw'
import {weatherPipeline,bindWeather,createSeaVisibility,oceanShader} from './weather.mjs'
import defaultOceanFactory from 'resident-showcase-ocean'

const lens={near:.8,far:34000}
async function waitWorker(work,signal){
  if(!work)throw Error('A required scene resource never entered the preparation queue')
  signal?.throwIfAborted()
  let stop
  const stopped=signal&&new Promise((_,reject)=>{
    stop=()=>reject(new DOMException('Stopped while preparing the authored scene','AbortError'))
    signal.addEventListener('abort',stop,{once:true})
  })
  try{await (stopped?Promise.race([work,stopped]):work)}finally{if(stop)signal.removeEventListener('abort',stop)}
}
export async function expandedBackend(canvas,{residentGraph,preflight=false,performance120=false,cloudSDF=performance120,crownSDF=performance120,packedCrowns=performance120,headroom=false,sharedSea=false,pairedSun=false,matter=null,stoneSDF=!!matter,smoothStream=false,tileReuse=false,turnCache=false,trickle=false,region=createRegion(),wantProof=false,cloudPreset=0,cloudQA=null,flora=false,signal,onProgress,giPage=null,liveGI=true,workerCount=4,site='ridge',meadowPool,threeOpaque=false,threeFactory=null,coreMatch=false,oceanFactory=defaultOceanFactory,forestFactory,plantAssetFactory,heat=false,coastBenchmark=false,createLiveMeter=null}={}){
  if(coastBenchmark&&(!residentGraph||!flora||!liveGI||cloudQA||heat||threeOpaque||workerCount!==4))
    throw Error('Rocky timing requires the fixed Residen3d scene, live GI, full vegetation, four meadow workers and no diagnostic effects')
  if(wantProof&&cloudQA)throw Error('Cloud diagnostics are separate from matched visual proof and timing')
  if(heat&&wantProof)throw Error('Live thermal vision is separate from exact visual proof and timing')
  if(matter!==null&&(!region.rock||!['adaptive','full'].includes(matter)))
    throw Error('Matter requires Rocky Coast and an adaptive or full material profile')
  let stoneStage=null,stoneContact=null,stream=null,postFrame=null,lastPose=null,launchTerrain=null
  let sea=null
  let clouds=null,contactStage=null,threeStage=null
  if(threeOpaque&&residentGraph)throw Error('Three opaque is a separate experimental ownership mode')
  const gpu=await openGPU(canvas,{residentGraph,wantProof,createLiveMeter,fetchAsset,launchStage,sceneLinear:true,presentLinear,worldHistory:cloudQA?.separateSkyHistory?noSkyHistory:null,...(heat?{heatFactory:createHeatPresenter,heatCode:heatPresent}:null),requireCore:threeOpaque||coreMatch,worldIrradiance:worldIrradianceOptions,worldSunSpec:worldSunOptionsFor(pairedSun),worldContact:contactOut,worldOcean:oceanFactory?{create:oceanFactory,shader:oceanShader,preset:cloudPreset}:null,afterOpaque:enc=>{sea?.encode(enc);contactStage.encode(enc);clouds.encode(enc)}})
  if(!gpu)throw Error('Terrain stage requires WebGPU')
  let fatal=null,pager=null,plants=null,grass=null,lighting=null,flyerStage=null
  gpu.device.addEventListener('uncapturederror',e=>{fatal=e.error})
  gpu.device.lost.then(info=>{if(info.reason!=='destroyed')fatal=Error('WebGPU device lost: '+info.message)})
  try{
    const mats=matter?['sward','silt','scrub','sward-relief']:['sward','strata','silt','scrub','sward-relief','strata-relief']
    const newSurface=Boolean(region.watershed)
    if(matter&&stoneSDF)stoneContact=createStoneContact(gpu.device)
    const terrainCode=matter?matterTerrain(landShader,matterShader,matter==='adaptive',!!stoneContact):
      newSurface?watershedTerrain(landShader):landShader
    const [terrain,weather,maps,bin,volume,rocks,sand]=await Promise.all([
      gpu.pipeline('world terrain',terrainCode,[['vertex',3,3,3,3,...(newSurface?[4]:[])]],mats.length+1+(newSurface?2:0)+(matter?2:0)+(stoneContact?1:0)),
      weatherPipeline(gpu,headroom,sharedSea&&!!gpu.ocean,!!matter),
      Promise.all(mats.map(name=>gpu.texture(name+'.webp'))),
      fetchAsset(new URL('../graph/camera.wasm',import.meta.url),{signal}).then(res=>res.arrayBuffer()),
      createCloudLayer(gpu.device,region,canvas.width,canvas.height,cloudPreset,{...cloudQA,headroom,cloudSDF,signal}),
      matter?fetchAsset(new URL('./surface/matter-rocks.bin',import.meta.url),{signal})
        .then(res=>res.arrayBuffer()).then(buffer=>new Uint8Array(buffer)):null,
      matter?loadSand(signal):null
    ])
    const csr=createStockCamera(canvas.width,canvas.height,lens)
    const c=await createResidentCamera(bin,canvas.width,canvas.height,lens)
    clouds=volume
    const fieldHeight=(x,z)=>Math.max(0,region.heightAt(x,z)),sun=await createSceneSun(gpu,fieldHeight,newSurface)
    let geology=[]
    if(newSurface){
      const atlas=makeSurfaceAtlas(region.seed,rocks)
      geology=[gpu.textureData('Watershed sRGB rock, bank and asphalt atlas',atlas.size,atlas.size,atlas.colour).view,
        gpu.textureData('Watershed linear normals, roughness and AO atlas',atlas.size,atlas.size,atlas.material).view]
    }
    if(sand)geology.push(
      gpu.textureData('Matter Lab sorted sediment and height',sand.size,sand.size,sand.pigment).view,
      gpu.textureData('Matter Lab sand normals, roughness and contact',sand.size,sand.size,sand.detail).view)
    if(stoneContact){
      geology.push(stoneContact.view)
      stoneStage=await createShoreStones(gpu,region,stoneSource,clouds.shadow,geology[0],stoneContact)
    }
    const land=terrain.bind([...maps,clouds.shadow,...geology]),[scenery,reflection]=gpu.resize()
    if(threeOpaque){
      const factory=threeFactory??(await import('./engine-three/coast.mjs')).createCoastOpaque
      const ownCanvas=Object.assign(document.createElement('canvas'),{width:canvas.width,height:canvas.height})
      threeStage=await factory({canvas:ownCanvas,info:gpu.opaqueInfo(),terrain:terrain.program,material:land})
      gpu.installExternalOpaque(draws=>threeStage.frame(draws))
    }
    const opaqueDepth=gpu.terrainDepth().createView()
    clouds.bindDepth(opaqueDepth)
    contactStage=await createContact(gpu,canvas.width,canvas.height,opaqueDepth)
    if(sharedSea&&gpu.ocean)sea=await createSeaVisibility(gpu,canvas,contactStage,opaqueDepth,performance120)
    if(liveGI||giPage)lighting=await createWorldIrradiance(gpu,region,clouds,flora,{prebuilt:giPage})
    if(flora){
      plants=await createWorldPlants(gpu,region,clouds,{signal,onProgress,parallelPrep:performance120&&preflight,reuseUploads:headroom,crownSDF,packedCrowns,splitCrowns:headroom&&crownSDF&&!threeOpaque,makeForest:forestFactory,makeAsset:plantAssetFactory&&((role,pipes)=>plantAssetFactory(role,gpu,pipes))})
      grass=await createMeadowCover(gpu,region,clouds,{workerCount,makePool:meadowPool})
    }
    const wet=bindWeather(weather,gpu,scenery,reflection,clouds,contactStage,opaqueDepth,sea)
    const streamEnabled=trickle&&preflight&&turnCache
    const index=new Map()
    if(streamEnabled)for(let mask=0;mask<16;mask++)for(let lod=0;lod<LODS.length;lod++)
      index.set(lod+mask*16,gpu.buffer(seamIndices(lod,mask),GPUBufferUsage.INDEX))
    const selectMask=streamEnabled?(g,mask)=>{g.inds=index.get(g.lod+mask*16);g.mask=mask}:null
    pager=createTerrainPager(region,{performance120,tileReuse,turnCache,selectMask,...(smoothStream?{vertexBudget:6000}:null),upload(geometry){
      let inds=index.get(geometry.lod)
      if(!inds){inds=gpu.buffer(geometry.index,GPUBufferUsage.INDEX);index.set(geometry.lod,inds)}
      return {id:geometry.id,lod:geometry.lod,mask:geometry.mask,x:WORLD.x0+geometry.i*WORLD.cell,z:WORLD.z0+geometry.j*WORLD.cell,low:geometry.low,high:geometry.high,vertices:gpu.buffer(geometry.float),inds,count:geometry.index.length}
    },release:g=>g.vertices.destroy()})
    const streamStats=()=>stream?{...stream.stats(),cpu:postFrame.stats(),terrain:pager.forecastStats(),plants:plants?.localStats(),meadow:grass?.streamStats(),lighting:lighting?.streamStats(),stones:stoneStage?.stats?.()}:null
    let last=null,allPlantRoles=null,mode=residentGraph?'resident':'stock'
    function viewGeometry(clip,uniforms,pose){
      // The same visibility plan samples both the actual camera and its
      // reflection. Keep coordinates stable even when switching graph lanes.
      const primary=clip.elements,mirror=Array.from(primary)
      for(let i=4;i<8;i++)mirror[i]*=-1
      const contact=sun.prepare(pose,uniforms),bands=contact.frames.map(q=>q.light)
      const all=[primary,mirror,...bands]
      return {all,bands,contact}
    }
    return {
      async prepareFlyer(signal){
        if(!flyerStage)flyerStage=await (await import('../flight/flyer/first-person-gpu.mjs')).createFlyerStage(gpu,signal)
      },
      domain:flightDomain(region,cloudPreset,flora,Boolean(gpu.ocean),site),engine:threeStage?.profile??null,ocean:gpu.ocean?.profile??null,clouds:clouds.description,heightAt:fieldHeight,reset:gpu.resetHistory,
      preflight,performance120,turnCache,trickle:streamEnabled,streamStats,sharedSea:!!sea,seaBytes:sea?.bytes??0,tileSampleStats:pager.sampleStats,tilePrefetchStats:pager.prefetchStats,
      crownSDF:flora&&crownSDF,packedCrowns:flora&&packedCrowns,
      headroom,pairedSun,matter,sandProfile:matter?'matter-sand/1':null,stoneSDF:!!stoneStage,surfaceProfile:region.id,
      adapter:Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter'].map(k=>[k,gpu.adapterInfo?.[k]??null])),
      interactiveSupported:gpu.interactiveSupported,liveMeter:gpu.liveMeter,
      lightReceipt:()=>lighting?.workerReceipt()??[],
      ...(coastBenchmark?{coastWorkload:Object.freeze({workers:grass.workers,stagesAllPlantRoles:true})}:null),
      async prepareFlight(start){
        if(plants&&!plants.ready)await plants.prime()
        if(!start)return
        const {pose,clock,worldTick,onProgress:note}=start
        signal?.throwIfAborted()
        if(plants&&(coastBenchmark||start.preflight)){
          note?.('Preparing all woodland and flower species…')
          allPlantRoles=await plants.prepareAllRoles()
        }
        note?.('Staging launch terrain, lighting and sea')
        const {clip,uniforms}=(mode==='resident'?c:csr).prepare(pose,clock)
        const {all}=viewGeometry(clip,uniforms,pose)
        await cooperate(signal)
        // Stage immutable geometry and enqueue actual workers, but do not
        // present, move the pilot, or step any simulation beyond the launch tick.
        const ahead=streamEnabled&&start.preflight
        launchTerrain=await pager.primeTurns(pose[0],pose[2],()=>cooperate(signal),note,{stream:ahead})
        const stage=pager.plan(pose[0],pose[2],all,{warm:true})
        last=stage.stats
        const jobs=[]
        if(ahead){
          const failed=error=>{fatal=error}
          stream??=distanceStream(region,[pager,plants,stoneStage],{signal,failed})
          postFrame??=afterFrame(()=>stream.pump(lastPose)||grass?.pump()||lighting?.pump(),{failed})
          jobs.push(stream.prime(pose,note))
        }
        const lit=lighting?.waitFor(pose)
        if(lit)jobs.push((async()=>{let work=lit;while(work){await waitWorker(work,signal);work=lighting.waitFor(pose)}})())
        if(grass&&ahead){
          if(grass.startTiles)grass=await grass.startTiles()
          jobs.push(grass.prime(pose,signal,note))
        }else if(grass?.prepare(pose).stats.waiting){
          jobs.push((async()=>{await waitWorker(grass.wait(),signal);grass.prepare(pose)})())
        }
        if(gpu.ocean)jobs.push(gpu.ocean.advance(Math.floor(worldTick/2),pose[0],pose[2],{signal,progress:note}))
        await Promise.all(jobs)
        await gpu.device.queue.onSubmittedWorkDone()
        signal?.throwIfAborted()
        if(fatal)throw fatal
      },
      async prepareOpeningView(start){
        const {pose,clock,worldTick,onProgress:note}=start
        note?.(flora?'Submitting initial terrain, trees, lighting and water…':'Submitting the terrain-only opening view…')
        const ready=await this.frame(pose,clock,{worldTick,settle:true,startup:true})
        signal?.throwIfAborted()
        const opening=openingWorld(ready,{flora,ocean:Boolean(gpu.ocean),tick:worldTick})
        if(launchTerrain)opening.resident=launchTerrain
        if(stream)opening.stream=streamStats()
        return allPlantRoles?{...opening,assetWorkers:plants.assetWorkers,allPlantRoles,meadowWorkers:ready.grass.workers}:opening
      },
      setRenderLane(lane){gpu.setRenderLane(lane);mode=lane},
      async frame(pose,time,flags={}){
        if(flags.heatWind&&(flags.proof||flags.workload||flags.timed))throw Error('Thermal vision is not part of the timed workflow')
        if(fatal)throw fatal
        if(plants&&!plants.ready)await plants.prime()
        const interactive=Boolean(flags.interactive),perf=flags.perf,checkedDepth=perf?gpu.inFlightDepth():null
        if(interactive&&!gpu.canPresentInteractive())return {submitted:false,backpressure:true,queueDepth:gpu.inFlightDepth(),cpuEncodeMs:null,gpuMs:null}
        const mark=(name,fn)=>perf?perf.span(name,fn):fn()
        const begin=performance.now()
        const afterSubmit=interactive&&postFrame?postFrame.begin(flags.frameStamp??begin,flags.presentPermit):null
        const {clip,uniforms}=mark('Camera uniforms',()=>(mode==='resident'?c:csr).prepare(pose,time))
        const {all,bands,contact}=mark('View and shadow frusta',()=>viewGeometry(clip,uniforms,pose))
        const {paging,drawn,occluders}=mark('Terrain paging and uploads',()=>{
          const paging=pager.plan(pose[0],pose[2],all,{viewCount:2,warm:last===null||Boolean(flags.warm)||Boolean(flags.settle)})
          return {paging,drawn:paging.viewDraws,occluders:bands.map(m=>paging.draws.filter(cellCaster(m)))}
        })
        last=paging.stats
        if(afterSubmit){
          lastPose=pose
          if(pager.replan)stream.invalidate()
        }
        let crowns=plants?mark('Woodland cull, LOD and uploads',()=>plants.prepare(pose,all,uniforms[39])):null
        let blades=grass?mark('Meadow worker polling and uploads',()=>grass.prepare(pose,flags.worldTick)):null
        // Review blocks on missing assets instead of comparing an in-flight
        // upload in one scheduler with completed foliage in the other.
        if(flags.settle){
          while(crowns?.stats.missing){
            await waitWorker(plants.wait(),signal)
            crowns=plants.prepare(pose,all,uniforms[39])
          }
          while(blades?.stats.waiting){
            if(grass.prime)await grass.prime(pose,signal,onProgress)
            else await waitWorker(grass.wait(),signal)
            blades=grass.prepare(pose)
          }
          if(lighting){
            let job
            while((job=lighting.waitFor(pose)))await waitWorker(job,signal)
          }
        }
        const advanceOcean=()=>gpu.ocean.advance(Math.floor(flags.worldTick===undefined?time*60:flags.worldTick/2),pose[0],pose[2],{signal,progress:onProgress})
        const water=gpu.ocean?await (perf?perf.wait('FFT ocean batch (dispatch and any waits)',advanceOcean):advanceOcean()):null
        // A pause can land while FFT/worker Promise work is finishing. Do
        // not present a newly encoded picture after that transition.
        if(flags.presentPermit&&!flags.presentPermit())return {submitted:false,paused:true,cpuEncodeMs:null,gpuMs:null}
        mark('Cloud field settings and sun map',()=>clouds.frame(uniforms))
        mark('Contact depth uniforms',()=>contactStage.write(uniforms))
        const worldLight=lighting?mark('Irradiance worker polling and dispatch',()=>lighting.step(pose,time,!!afterSubmit)):null
        const stones=stoneStage?.prepare(pose)
        const shadow=mark('Shadow command encode and submit',()=>sun.draw(contact,occluders,crowns,blades,stones))
        let mainTerrain=drawn,mirrorTerrain=drawn
        if(headroom&&!threeOpaque){
          // Keep the existing world paging, LOD and streaming admission.
          // Only reject triangles the actual pass would fully clip anyway.
          mark('Terrain per-pass frustum split',()=>{
            const primary=uniforms.subarray(0,16),mirror=primary.slice()
            for(let i=4;i<8;i++)mirror[i]*=-1
            mainTerrain=drawn.filter(cellCaster(primary,{f32Guard:true}))
            mirrorTerrain=drawn.filter(cellCaster(mirror,{f32Guard:true}))
          })
        }
        const terrainDraw=cells=>pass=>{
          pass.setPipeline(terrain.program);pass.setBindGroup(1,land)
          for(const p of cells){pass.setVertexBuffer(0,p.vertices);pass.setIndexBuffer(p.inds,'uint16');pass.drawIndexed(p.count)}
        }
        const openingPass=flags.startup&&flora?[]:null
        function landscapeFor(cells,view){
          const list=[terrainDraw(cells)]
          if(stones)list.push(stones.draw)
          const draw=view===1?crowns?.reflect:crowns?.draw
          if(openingPass)list.push(pass=>openingPass.push({view,crowns:draw(pass),meadow:blades.draw(pass)}))
          else{
            if(draw)list.push(draw)
            if(blades)list.push(blades.draw)
          }
          return list
        }
        const landscape=landscapeFor(mainTerrain,0)
        const reflectionLandscape=mirrorTerrain===mainTerrain?landscape:landscapeFor(mirrorTerrain,1)
        const geometry=perf?{
          viewTriangles:mainTerrain.reduce((n,p)=>n+p.count/3,0),
          reflectionTriangles:mirrorTerrain.reduce((n,p)=>n+p.count/3,0),
          sunTriangles:occluders.map(cells=>cells.reduce((n,p)=>n+p.count/3,0))
        }:null
        const heatStatus=gpu.heat?.update(pose,time,flags.heatWind)??null
        const afterPresent=flags.flyer&&flyerStage?mark('Flyer pose and membrane upload',()=>flyerStage.frame(pose,uniforms,flags.flyer)):null
        const outcome=await mark('Main draw encode + submit',()=>gpu.draw(uniforms,landscape,[pass=>{pass.setPipeline(weather.program);pass.setBindGroup(1,wet);pass.draw(3)}],{...flags,afterPresent,reflectionLandscape,cpuStarted:begin,reportSubmit:Boolean(perf)||Boolean(flags.startup)}))
        if(fatal)throw fatal
        if(outcome?.submitted){sea?.submitted();afterSubmit?.()}
        if(flags.semanticOpaque){
          const {exactOpaqueWork,blendOpaqueTrace}=await import('./engine-three/packets.mjs')
          const opaque=await exactOpaqueWork(landscape,gpu.opaqueInfo())
          outcome.trace=blendOpaqueTrace(outcome.trace,opaque)
        }
        return {...outcome,water,shadow,stoneInstances:stones?.instances??0,heat:heatStatus,...(perf?{queueDepth:checkedDepth,perfWork:{foliagePending:crowns?.stats.missing??null,meadowPending:blades?.stats.waiting??null,giReady:worldLight?.ready??null,giAge:worldLight?.ageTicks??null,giOrigin:worldLight?.origin??null,waterSteps:water?.prepared??null,terrainPending:paging.missing},perfCounters:{foliage:crowns?.stats??null,grass:blades?.stats??null,geometry,terrain:{cells:drawn.length,triangles:drawn.reduce((n,p)=>n+p.count/3,0),upgradeVertices:paging.stats.upgradeVertices,vertexBudgetDeferred:paging.stats.vertexBudgetDeferred,compulsoryBuilds:paging.stats.compulsoryBuilds,compulsoryVertices:paging.stats.compulsoryVertices}}}:null),...(flags.startup?{openingPass}:null),cloudReady:clouds.description.id,contact:{id:'native-depth-ambient/1',extent:[Math.ceil(canvas.width/2),Math.ceil(canvas.height/2)]},lighting:worldLight,flora:crowns?.stats??null,grass:blades?.stats??null,grassPreparation:blades?.preparation??null,stream:{...paging.stats,ready:paging.ready,pending:paging.missing,upgrades:paging.upgrades,
          active:drawn.length,triangles:drawn.reduce((n,p)=>n+p.count/3,0)}}
      },
      dispose(){postFrame?.dispose();stream?.dispose();flyerStage?.dispose();gpu.liveMeter?.close();sea?.dispose();stoneStage?.dispose();stoneContact?.dispose();threeStage?.dispose();gpu.ocean?.release();lighting?.dispose();grass?.dispose();plants?.dispose();pager.dispose();clouds.dispose();contactStage?.dispose();gpu.heat?.dispose();gpu.device.destroy()}
    }
  }catch(error){postFrame?.dispose();stream?.dispose();flyerStage?.dispose();gpu.liveMeter?.close();sea?.dispose();stoneStage?.dispose();stoneContact?.dispose();threeStage?.dispose();gpu.ocean?.release();lighting?.dispose();grass?.dispose();plants?.dispose();pager?.dispose();clouds?.dispose();contactStage?.dispose();gpu.heat?.dispose();gpu.device.destroy();throw error}
}
