// Cloudsurf runtime on the exact authored SamG-Coder Ridge world, not a
// smaller alternate terrain or wrapper around the standalone author renderer.
import {fetchAsset,launchStage} from '../flight/asset-fetch.mjs'
import {openGPU} from '../vendor/ridge/src/coast/gpu.js?resident-bench'
import {buildLand} from '../vendor/ridge/src/coast/land.js?resident-bench'
import stockLand from '../vendor/ridge/src/coast/land.wgsl?raw'
import stockMeadow from '../vendor/ridge/src/coast/meadow.wgsl?raw'
import {meadow} from '../vendor/ridge/src/coast/meadow.js?resident-bench'
import {createResidentGrass} from '../graph/grass-bridge.mjs'
import {createStockCamera} from '../graph/camera-stock.mjs'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {createCloudLayer} from './cloud-gpu.mjs'
import {noSkyHistory} from './cloud-march.mjs'
import {createSceneSun,worldSunOptionsFor} from './lighting/sun-gpu.mjs'
import {createWorldIrradiance,worldIrradianceOptions} from './lighting/solver-gpu.mjs'
import {createContact} from './lighting/contact-gpu.mjs'
import {createHeatPresenter,heatPresent} from './heat-gpu.mjs'
import {createWorldPlants} from './plants-gpu.mjs'
import {presentLinear} from './grade.mjs'
import {meadowShading} from './shader-sources.mjs'
import {weatherPipeline,bindWeather,createSeaVisibility,oceanShader} from './weather.mjs'
import {createRidgeRegion,ridgeWorldDomain,RIDGE_ROSTER,ridgeTreeIdentity,RIDGE_SURFACE,ridgeGroundStart} from './ridge-region.mjs'
import {afterFrame} from '../flight/after-frame.mjs'
import {createShoreStones,createStoneContact} from './surface/shore-stones.mjs'
import stoneSource from './surface/shore-stones.wgsl?raw'
import {ridgeShelf} from './ocean/shore-distance.mjs'
import {ridgeMaterialArrays} from './ridge-materials.mjs'
import {prepareRidgeDetail} from './ridge-distance.mjs'
import {prepareRidgeBatch,ridgeCullPlanes,ridgeInstanceRuns} from './ridge-cull.mjs'
import {relightRidgeLand,ridgeDepthSource} from './ridge-land-shader.mjs'
import lightContact from './lighting/contact-out.wgsl?raw'
import defaultOceanFactory from 'resident-showcase-ocean'

const landLayout=[['vertex',3,3,3],['instance',4,4]]
const meadowLayout=[['instance',4,4]]
const lens={near:.8,far:34000}
async function wasm(name,signal){
  // Vite must see these exact origins to include the real C/Wasm modules.
  const url=name==='camera'?new URL('../graph/camera.wasm',import.meta.url):new URL('../graph/grass.wasm',import.meta.url)
  const r=await fetchAsset(url,{signal})
  if(!r.ok)throw Error('Missing Residen3d '+name+' module')
  return r.arrayBuffer()
}
export async function ridgeShowcase(canvas,{
  residentGraph,preflight=false,performance120=false,trickle=false,cloudSDF=performance120,crownSDF=performance120,packedCrowns=performance120,headroom=false,sharedSea=false,pairedSun=false,detail=false,matter=null,stoneSDF=!!matter,ridgeLOD=performance120,cloudPreset=0,cloudQA=null,flora=true,signal,onProgress,
  oceanFactory=defaultOceanFactory,createLiveMeter=null,wantProof=false,
  makeLand=buildLand,makeMaterials=ridgeMaterialArrays,makeRegion=createRidgeRegion,
  forestFactory,plantAssetFactory,meadowFactory=meadow,giPage=null
}={}){
  let stoneStage=null,stoneContact=null,postFrame=null
  let sea=null,shelf=null
  let clouds,contactStage,materials,woodland,lighting,land,region,flyerStage,fatal=null
  const modeName=()=>gpu.residentActive()?'resident':'stock'
  const gpu=await openGPU(canvas,{residentGraph,wantProof,createLiveMeter,fetchAsset,launchStage,sceneLinear:true,presentLinear,
    worldHistory:cloudQA?.separateSkyHistory?noSkyHistory:null,heatFactory:createHeatPresenter,heatCode:heatPresent,
    worldIrradiance:worldIrradianceOptions,worldSunSpec:worldSunOptionsFor(pairedSun),worldContact:lightContact,
    worldOcean:oceanFactory?{create:oceanFactory,shader:oceanShader,preset:cloudPreset}:null,
    afterOpaque:encoder=>{sea?.encode(encoder);contactStage.encode(encoder);clouds.encode(encoder)}})
  if(!gpu)throw Error('Cloudsurf Ridge needs WebGPU')
  gpu.device.addEventListener('uncapturederror',e=>{fatal=e.error})
  gpu.device.lost.then(info=>{if(info.reason!=='destroyed')fatal=Error('WebGPU device lost: '+info.message)})
  const stop=()=>{postFrame?.dispose();gpu.liveMeter?.close();sea?.dispose();stoneStage?.dispose();stoneContact?.dispose();shelf?.destroy();lighting?.dispose();woodland?.dispose();clouds?.dispose();contactStage?.dispose();materials?.dispose()
    flyerStage?.dispose();gpu.heat?.dispose();gpu.ocean?.release();gpu.device.destroy()}
  try{
    onProgress?.('Loading authored Ridge terrain and exact material layers…')
    if(matter&&stoneSDF)stoneContact=createStoneContact(gpu.device)
    const shader=relightRidgeLand(stockLand,{detail,matter,contact:!!stoneContact})
    const maps=makeMaterials(gpu.device,{signal,matter}).then(m=>{materials=m;return m.views})
    const caster=gpu.depthPipeline('Ridge exact terrain and prop sun caster',ridgeDepthSource(shader),landLayout,0)
    const [terrain,terrainCaster,cameraBytes,weather]=await Promise.all([
      launchStage('Authored Ridge geometry and exact coast materials (coast/coast.glb.bin)',()=>makeLand(gpu,{shader,materials:maps,stoneContact:stoneContact?.view,fetchAsset,signal,
        ...(headroom?{prepareBatch:ridgeLOD?(g,k,a)=>prepareRidgeDetail(gpu,g,k,a):prepareRidgeBatch,instanceRuns:ridgeInstanceRuns}:null)})),
      caster,wasm('camera',signal),
      weatherPipeline(gpu,headroom,sharedSea&&!!gpu.ocean,!!matter,!!(matter&&gpu.ocean))
    ])
    land=terrain
    region=await makeRegion(land,{signal,progress:onProgress,detail:detail&&flora})
    const c=await createResidentCamera(cameraBytes,canvas.width,canvas.height,lens)
    const js=createStockCamera(canvas.width,canvas.height,lens)
    const [scene,reflection]=gpu.resize(),opaqueDepth=gpu.terrainDepth().createView()
    const sun=await createSceneSun(gpu,region.heightAt,false,(pass,_,light)=>{
      pass.setPipeline(terrainCaster.program);pass.setBindGroup(1,terrainCaster.bindingen)
      return land.geometry(pass,headroom?ridgeCullPlanes(light):null)
    })
    clouds=await createCloudLayer(gpu.device,region,canvas.width,canvas.height,cloudPreset,{...cloudQA,headroom,cloudSDF,signal})
    clouds.bindDepth(opaqueDepth)
    land.bindCloud(clouds.shadow)
    contactStage=await createContact(gpu,canvas.width,canvas.height,opaqueDepth)
    if(sharedSea&&gpu.ocean)sea=await createSeaVisibility(gpu,canvas,contactStage,opaqueDepth,performance120)
    lighting=await createWorldIrradiance(gpu,region,clouds,flora,{prebuilt:typeof giPage==='function'?giPage(region):giPage})
    let authorMeadow=null
    if(flora){
      woodland=await createWorldPlants(gpu,region,clouds,{signal,onProgress,parallelPrep:performance120&&preflight,reuseUploads:headroom,crownSDF,packedCrowns,splitCrowns:headroom&&crownSDF,requiredRoles:RIDGE_ROSTER,allowLocal:false,
        identity:ridgeTreeIdentity,makeForest:forestFactory??(()=>region.pages),
        makeAsset:plantAssetFactory&&((role,pipes)=>plantAssetFactory(role,gpu,pipes))})
      const shader=meadowShading(stockMeadow)
      const shade=await gpu.depthPipeline('Ridge author meadow wind-bent sun caster',
        shader.slice(0,shader.indexOf('@fragment fn pixel')).replaceAll('frame.eye','frame.rays[0].xyz'),meadowLayout,0,null,'triangle-strip')
      const grow=residentGraph?await createResidentGrass(await wasm('grass',signal)):null
      authorMeadow=await meadowFactory(gpu,land.heights,grow,{shader,cloud:clouds.shadow,depth:shade})
    }
    if(matter&&stoneSDF){
      const response=await fetchAsset(new URL('./surface/matter-rocks.bin',import.meta.url),{signal})
      if(!response.ok)throw Error('Missing Matter rock pigments')
      const bytes=new Uint8Array(await response.arrayBuffer())
      if(bytes.byteLength!==256*128*8)throw Error('Invalid Matter rock pigments')
      const rock=gpu.textureData('Beach basalt and porphyry',256,128,bytes.subarray(0,256*128*4))
      stoneStage=await createShoreStones(gpu,region,stoneSource,clouds.shadow,rock.view,stoneContact)
    }
    if(matter&&gpu.ocean)shelf=ridgeShelf(gpu.device,region.heightAt)
    const weatherMat=bindWeather(weather,gpu,scene,reflection,clouds,contactStage,opaqueDepth,sea,shelf)
    const domain=ridgeWorldDomain(cloudPreset,flora,Boolean(gpu.ocean),detail)
    let openingWarmed=false
    const backend={
      async prepareFlyer(signal){
        if(!flyerStage)flyerStage=await (await import('../flight/flyer/first-person-gpu.mjs')).createFlyerStage(gpu,signal)
      },
      name:'Ridge — Cloudsurf',domain,clouds:clouds.description,adapter:gpu.adapterInfo,
      preflight,performance120,trickle:trickle&&performance120&&preflight,
      streamStats:()=>postFrame?{cpu:postFrame.stats(),lighting:lighting.streamStats()}:null,
      ridgeLOD:headroom&&ridgeLOD,sharedSea:!!sea,seaBytes:sea?.bytes??0,
      crownSDF:flora&&crownSDF,packedCrowns:flora&&packedCrowns,
      headroom,pairedSun,matter,sandProfile:matter?'matter-sand/1':null,stoneSDF:!!stoneStage,groveFill:region.growth??0,surfaceProfile:RIDGE_SURFACE,ocean:gpu.ocean?.profile??null,heightAt:region.heightAt,groundStart:()=>ridgeGroundStart(region.heightAt,domain),
      lightReceipt:lighting.workerReceipt,liveMeter:gpu.liveMeter,interactiveSupported:gpu.interactiveSupported,
      setRenderLane:gpu.setRenderLane,reset:gpu.resetHistory,dispose:stop,
      async prepareFlight(start){
        if(!start)return
        signal?.throwIfAborted()
        onProgress?.('Preparing authored Ridge crowns and first diffuse light page…')
        const jobs=[]
        if(woodland)jobs.push(woodland.prime())
        if(start.preflight)stoneStage?.prime()
        if(backend.trickle&&start.preflight)postFrame??=afterFrame(lighting.pump,{failed:e=>{fatal=e}})
        if(gpu.ocean)jobs.push(gpu.ocean.advance(Math.floor(start.worldTick/2),start.pose[0],start.pose[2],{signal,progress:onProgress}))
        jobs.push((async()=>{
          let job=lighting.waitFor(start.pose)
          while(job){await job;signal?.throwIfAborted();job=lighting.waitFor(start.pose)}
        })())
        await Promise.all(jobs)
        await gpu.device.queue.onSubmittedWorkDone()
        if(fatal)throw fatal
        signal?.throwIfAborted();openingWarmed=true
      },
      async prepareOpeningView(start){
        if(!openingWarmed)throw Error('Ridge opening requires settled resources before the first frame')
        onProgress?.('Submitting Ridge with settled terrain, trees, light and water…')
        const f=await backend.frame(start.pose,start.clock,{worldTick:start.worldTick,startup:true})
        if(!f.submitted||!land.batches||!land.triangles||!f.lighting?.ready||f.shadow?.submitted?.length!==2||!f.cloudReady||gpu.ocean&&f.water?.tick!==Math.floor(start.worldTick/2)||
          flora&&(f.flora?.readyWorldSpecies!==RIDGE_ROSTER.length||f.flora?.missing!==0||!f.flora.worldTrees||!f.grass||
          (f.flora.primaryExpected>0&&f.flora.primaryMesh+f.flora.primaryImpostors!==f.flora.primaryExpected)))
          throw Error('Incomplete integrated Ridge opening view; nothing was revealed')
        return {stage:'ridge-cloudsurf-opening/1',worldTick:start.worldTick,assetWorkers:woodland?.assetWorkers,terrainBatches:land.batches,flora:f.flora,grass:f.grass,
          cloud:f.cloudReady,water:f.water?.profile??'reference'}
      },
      async frame(pose,time,flags={}){
        if(fatal)throw fatal
        signal?.throwIfAborted()
        const {perf}=flags,interactive=Boolean(flags.interactive),queueDepth=perf?gpu.inFlightDepth():null
        if(interactive&&!gpu.canPresentInteractive())return {submitted:false,backpressure:true,queueDepth}
        if(woodland&&!woodland.ready)throw Error('Ridge woodland requires launch staging')
        const mark=(name,fn)=>perf?perf.span(name,fn):fn()
        const begin=performance.now()
        const afterSubmit=interactive&&postFrame?postFrame.begin(flags.frameStamp??begin,flags.presentPermit):null
        const {camera,clip,uniforms}=mark('Camera uniforms',()=>(modeName()==='resident'?c:js).prepare(pose,time))
        const {p,m,shadowPlan}=mark('View and shadow frusta',()=>{
          const p=Array.from(clip.elements),m=p.slice()
          for(let i=4;i<8;i++)m[i]*=-1
          return {p,m,shadowPlan:sun.prepare(pose,uniforms)}
        })
        const crowns=woodland?mark('Woodland cull, LOD and uploads',()=>woodland.prepare(pose,[p,m,...shadowPlan.frames.map(x=>x.light)],uniforms[39])):null
        const receipt=authorMeadow?{}:null
        const grass=authorMeadow?mark('Author meadow staging',()=>authorMeadow(camera,receipt)):null
        const nextWater=()=>gpu.ocean.advance(Math.floor((flags.worldTick??Math.floor(time*120))/2),pose[0],pose[2],{signal,progress:onProgress})
        const water=gpu.ocean?await (perf?perf.wait('FFT ocean batch (dispatch and any waits)',nextWater):nextWater()):null
        if(flags.presentPermit&&!flags.presentPermit())return {submitted:false,paused:true,queueDepth}
        mark('Cloud field settings and sun map',()=>clouds.frame(uniforms))
        mark('Contact depth uniforms',()=>contactStage.write(uniforms))
        const light=mark('Irradiance worker polling and dispatch',()=>lighting.step(pose,time,!!afterSubmit))
        const stones=stoneStage?.prepare(pose)
        const shadow=mark('Shadow command encode and submit',()=>sun.draw(shadowPlan,null,crowns,
          grass?{stats:{active:true},depthDraw:pass=>grass(pass,true)}:null,stones))
        let viewTriangles=land.triangles,reflectionTriangles=land.triangles
        let list=[land.draw],reflectionList
        if(headroom){
          const primary=uniforms.subarray(0,16),mirror=primary.slice()
          for(let i=4;i<8;i++)mirror[i]*=-1
          const mainPlanes=ridgeCullPlanes(primary),mirrorPlanes=ridgeCullPlanes(mirror)
          if(ridgeLOD&&mainPlanes&&mirrorPlanes){
            const focal=canvas.height*uniforms[39]*.5
            mainPlanes.detail={clip:primary,scale:focal/9}
            mirrorPlanes.detail={clip:mirror,scale:focal/18}
          }
          list=[pass=>{viewTriangles=land.draw(pass,mainPlanes)??land.triangles}]
          reflectionList=[pass=>{reflectionTriangles=land.draw(pass,mirrorPlanes)??land.triangles}]
        }
        if(stones)list.push(stones.draw)
        if(crowns)list.push(crowns.draw)
        if(grass)list.push(grass)
        if(reflectionList)for(const draw of list.slice(1))reflectionList.push(draw===crowns?.draw?crowns.reflect:draw)
        const heat=gpu.heat.update(pose,time,flags.heatWind)
        const afterPresent=flags.flyer&&flyerStage?mark('Flyer pose and membrane upload',()=>flyerStage.frame(pose,uniforms,flags.flyer)):null
        const result=await mark('Main draw encode + submit',()=>gpu.draw(uniforms,list,[pass=>{
          pass.setPipeline(weather.program);pass.setBindGroup(1,weatherMat);pass.draw(3)
        }],{...flags,afterPresent,...(reflectionList?{reflectionLandscape:reflectionList}:null),cpuStarted:begin,reportSubmit:Boolean(perf)||Boolean(flags.startup)}))
        if(fatal)throw fatal
        if(result?.submitted){sea?.submitted();afterSubmit?.()}
        const counters={geometry:{viewTriangles,reflectionTriangles,sunTriangles:shadow.submitted.map(x=>x.terrainTriangles??land.triangles)},terrain:{cells:land.batches,authored:true,triangles:land.triangles,batches:land.batches},foliage:crowns?.stats??null,grass:receipt?.grass??null}
        return {...result,queueDepth,perfCounters:counters,stoneInstances:stones?.instances??0,water,lighting:light,shadow,heat,
          cloudReady:clouds.description.id,flora:counter(crowns),grass:receipt?.grass??null,
          stream:{active:land.batches,triangles:land.triangles,authored:true},
          perfWork:perf?{terrainPending:0,foliagePending:crowns?.stats.missing??null,meadowPending:grass?false:null,giReady:light.ready,giAge:light.ageTicks??null,giOrigin:light.origin??null,waterSteps:water?.prepared??null}:null}
      }
    }
    return backend
  }catch(e){stop();throw e}
}
const counter=value=>value?.stats??null
