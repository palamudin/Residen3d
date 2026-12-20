import {createResidentGraph} from '../graph/bridge.mjs'
import {width,height} from '../route.js'
import {createPilot,projectAim,MAX_TICKS,SIM_HZ,POINTER_PROFILE,RIDGE_POINTER_PROFILE,RIDGE_DOMAIN,thermalProfile} from './controller.mjs'
import {createRecorder,replayer,validateTape,selectBookmark} from './tape.mjs'
import {pitchMenus} from './pitch-mode.mjs'
import {cameraMenus} from './camera-mode.mjs'
import {textPickers} from './text-picker.mjs'
import {jetpackInstrument} from './jetpack-instrument.mjs'
import {flightProfile} from './target-120.mjs'
import {frameTrace} from './trace.mjs'
import {createFlightPerformance} from './performance.mjs'
import benchIdentity from '../upstream-pin.generated.json' with {type:'json'}
import {ridgeWorldDomain,ridgeThermalStart,ridgeBeachStart} from '../showcase/ridge-region.mjs'
import {fetchAsset,launchStage} from './asset-fetch.mjs'
import {createLiveGpuMeter} from './live-gpu-meter.mjs'
import {sensitivityMenus} from './sensitivity.mjs'
import {liveControls} from './live-input.mjs'
import {buildFlightPath,pairedFlight} from './paired.mjs'
import {awaitPreparation,prepareLive,watchPreparation,yieldToMenuPaint} from './load-tasks.mjs'
import {titleStage,titleShot,titleKey} from './title-scene.mjs'
import {flightGate,pauseControls,coveredAim,deskEscape} from './session.mjs'
import authored from './ridge-flight-controls.json'
import {createRegion} from '../showcase/region.mjs'
import {cloudDiagnostics} from '../showcase/cloud-march.mjs'
import {cloudBaseReview,underbaseStart} from '../showcase/cloud-underbase.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'

const $=id=>document.getElementById(id)
let operation=null,current=null,report=null,loaded=null,marked=null,pendingMode=null,clearPictures=null
let screen='welcome',menuPage='home',showTelemetry=false,telemetryRows=null
let currentRelease=null,currentRetire=Promise.resolve(),selectedTitle='free'
const status=message=>{$('status').textContent=message}
const timedActions=['benchmark','coast-benchmark','suite-benchmark']
const buttons=['free','replay',...timedActions,'flight-profile','bench-profile','bench-hz','bench-duration','sea-rays','tile-samples','pair','load','world','cloud','flora','review','engine','meadow-workers','terrain-site','launch-mode']
let originalRegion=null,watershedRegion=null,rockyRegion=null,richRegion=null
const rock=()=>$('world').value==='rocky'
const watershed=()=>rock()||$('world').value==='watershed'
const expanded=()=>$('world').value!=='ridge'
const region=()=>rock()?(detailPreview?(richRegion??=createRegion(undefined,'rich')):(rockyRegion??=createRegion(undefined,'rocky'))):watershed()?(watershedRegion??=createRegion(undefined,'watershed')):(originalRegion??=createRegion())
const terrainSite=()=>{
  const site=$('terrain-site').value
  if(site==='thermal'||(site==='beach'&&!expanded()))return site
  return watershed()&&(site!=='rock'||rock())?site:'ridge'
}
const cloudPreset=()=>Number($('cloud').value)
const flora=()=>$('flora').value==='on'
const meadowWorkers=()=>Number($('meadow-workers').value)
const rangeDomain=()=>flightDomain(region(),cloudPreset(),flora(),__RESIDENT_FFT__,terrainSite())
const selectedDomain=()=>expanded()?rangeDomain():ridgeWorldDomain(cloudPreset(),flora(),__RESIDENT_FFT__,detailPreview)
const tapeDomain=(record,domain)=>record?.worldRevision===RIDGE_DOMAIN.id?RIDGE_DOMAIN:domain
const value=new URLSearchParams(location.search),rangeFlag=value.get('showcase')==='1',threeFlag=value.get('three')==='1'
$('world').value=rangeFlag?(value.get('terrain')==='original'?'range':value.get('terrain')==='rocky'?'rocky':'watershed'):'ridge'
if(rock())$('terrain-site').value='rock'
if(['ridge','lake','road','thermal','beach'].includes(value.get('site')))$('terrain-site').value=value.get('site')
if(value.get('start')==='ground')$('launch-mode').value='ground'
$('flora').value=value.get('flora')==='0'?'off':'on'
const detailPreview=value.get('mapdetail')==='1'
const smoothStream=value.get('smoothstream')==='1'
const pairedSun=value.get('sunfilter')==='4'
const stoneSDF=value.get('stones')!=='0'
const preflight=value.get('preflight')!=='0'
const ridgeLOD=value.get('ridgelod')!=='0'
const trickle=preflight&&value.get('stream')!=='0'
let performance120,headroom,cloudSDF,crownSDF,packedCrowns,matter,tileReuse,sharedSea
function selectProfile(optimized){
  const settings=flightProfile(value,__RESIDENT_FFT__,optimized)
  ;({performance120,headroom,cloudSDF,crownSDF,packedCrowns,matter,tileReuse,sharedSea}=settings)
  $('flight-profile').value=$('bench-profile').value=performance120?'120':'standard'
  $('bench-hz').value=String(settings.hz)
  $('tile-samples').value=tileReuse?'reuse':'reference'
  $('sea-setting').hidden=!__RESIDENT_FFT__
  $('sea-rays').value=sharedSea?'shared':'reference'
  showExperiments()
}
$('flight-profile').onchange=$('bench-profile').onchange=e=>selectProfile(e.target.value==='120')
const benchHz=()=>Number($('bench-hz').value)
function showExperiments(){
  $('bench-poses').textContent=(90*benchHz()).toLocaleString()
  const experiments=[cloudSDF&&'Cloud SDF',crownSDF&&'Tree culling',packedCrowns&&'Packed foliage',headroom&&'Headroom',sharedSea&&'Shared FFT rays',tileReuse&&'Coast sample reuse',performance120&&preflight&&'Preflight',performance120&&trickle&&'Distance streaming',performance120&&headroom&&ridgeLOD&&'Ridge LOD',matter&&('Matter '+matter),pairedSun&&'4-tap sun'].filter(Boolean)
  $('bench-headroom').hidden=!experiments.length
  $('bench-headroom').textContent=experiments.length?' · '+experiments.join(' · '):''
}
$('bench-hz').onchange=$('tile-samples').onchange=$('sea-rays').onchange=()=>{
  tileReuse=$('tile-samples').value==='reuse'
  sharedSea=__RESIDENT_FFT__&&$('sea-rays').value==='shared'
  showExperiments()
}
selectProfile()
const cloudOpts=cloudDiagnostics(value),cloudQA=Object.values(cloudOpts).some(Boolean)?cloudOpts:null
const baseReview=cloudBaseReview(value)
if(baseReview)$('cloud').value=String(baseReview.preset)
const pages=['flight','benchmark','tech','credits']
const skyMenuScreens=['title','welcome','review','paused','loading']
const pageTitle={flight:'Flight',benchmark:'Benchmark',tech:'Tech',credits:'Credits'}
const dialog=$('flight-menu'),viewport=$('viewport'),surface=$('render-surface')
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const canAnimateTitle=()=>['title','welcome'].includes(screen)&&!document.hidden&&!reducedMotion.matches
const sensitivity=sensitivityMenus($)
const selectedPitch=pitchMenus([$('pitch-welcome'),$('pitch-mode')])
const selectedCamera=cameraMenus([$('camera-welcome'),$('camera-mode')])
const steadyCamera=()=>selectedCamera.steady(reducedMotion.matches)
const livePose=(pilot,preview)=>pilot.pose(steadyCamera(),true,selectedCamera.followsTricks,preview)
const pickers=textPickers(dialog)
function styleRows(rows,selected){
  for(const row of rows)row.dataset.selected=String(row===selected)
}
const pickPage=(page,{focus=false}={})=>{
  if(page!=='home'&&!pages.includes(page))return
  if(menuPage!==page){pickers.close();$('menu-scroll').scrollTop=0}
  menuPage=page
  dialog.dataset.page=page
  const paused=screen==='paused',loading=screen==='loading',home=page==='home'
  dialog.toggleAttribute('data-detail',!home)
  $('cloud-title').textContent=loading?'Preparing the airspace':home?(paused?'Flight paused':'Settings'):pageTitle[page]
  $('pitch-options').hidden=!paused||!home
  $('camera-options').hidden=!paused||!home
  $('pointer-settings').hidden=loading||screen==='title'||!(page==='flight'||paused&&home)
  $('menu-nav').hidden=loading||!home
  $('flight-actions').hidden=!loading&&(!paused||!home)
  $('back-title').hidden=loading||paused&&home
  $('back-title').setAttribute('aria-label',home?'Back to title':paused?'Back to pause menu':'Back to settings')
  $('bench-from-pause').hidden=!paused||page!=='benchmark'
  for(const p of pages)$('pane-'+p).hidden=p!==page||loading||screen==='title'
  if(focus&&!loading){
    const target=home?(paused?$('resume'):$('menu-nav').querySelector('[data-selected=true]')):$('cloud-title')
    target?.focus({preventScroll:true})
  }
}
function state(next,{focus=true}={}){
  if(screen!==next)pickers.close()
  screen=next
  dialog.dataset.state=next
  viewport.dataset.screen=next
  $('title-card').hidden=next!=='title'
  $('scene-furniture').hidden=!skyMenuScreens.includes(next)
  const loading=next==='loading',paused=next==='paused',measuring=next==='benchmarking'||next==='warmup',flying=next==='flight'||measuring
  $('menu-scroll').scrollTop=0
  $('pair-route').hidden=true
  $('resume').hidden=!paused
  $('stop').textContent=loading?'Cancel':paused?'End flight':'Stop'
  $('setup').hidden=paused
  $('bench-settings').hidden=paused
  for(const id of timedActions)$(id).hidden=paused
  $('pitch-welcome-help').hidden=paused
  $('journeys').hidden=paused
  $('load').parentElement.hidden=paused
  $('flight-hud').hidden=!flying
  if(flying)viewport.dataset.titleReady='true'
  surface.inert=!flying
  $('hud-tech').hidden=measuring;$('jetpack').hidden=measuring
  $('hud-menu-label').textContent=measuring?'Cancel benchmark':'Menu'
  syncTelemetry()
  pickPage(menuPage)
  title.setAnimation(canAnimateTitle())
  if(next==='title'){
    if(dialog.open)dialog.close()
    if(focus)$('title-launch').querySelector('[data-title="'+selectedTitle+'"]').focus({preventScroll:true})
    warmTitle()
  }else if(flying){
    if(dialog.open)dialog.close()
    if(focus)surface.querySelector('canvas')?.focus({preventScroll:true})
  }else{
    if(!dialog.open)dialog.showModal()
    if(focus){
      if(loading)$('stop').focus({preventScroll:true})
      else pickPage(menuPage,{focus:true})
    }
  }
}
function reflectMode({keepStatus=false}={}){
  const coast=expanded()
  $('pair').hidden=true;$('pair').disabled=true
  $('pair-route').hidden=true
  $('fft-needed').hidden=__RESIDENT_FFT__
  for(const id of timedActions)$(id).disabled=Boolean(operation)
  $('replay').disabled=Boolean(operation)||(coast&&!loaded)
  $('replay').textContent=loaded?'Replay loaded flight':'Replay the 93 s flight'
  $('review').hidden=true
  $('engine').hidden=true
  $('cloud-options').hidden=$('flora-options').hidden=false
  $('worker-options').hidden=!coast||!flora()
  $('terrain-stations').hidden=false
  $('terrain-site').querySelector('[value=ridge]').textContent=coast?'Upland skyline':'Ridge overview'
  $('terrain-site').querySelector('[value=thermal]').textContent=coast?'Thermal ride near cloud base':'Ridge thermal approach'
  $('launch-options').hidden=false
  const beachOption=$('terrain-site').querySelector('[value=beach]')
  beachOption.hidden=beachOption.disabled=coast&&!watershed()
  for(const id of ['lake','road']){const e=$('terrain-site').querySelector('[value='+id+']');e.hidden=e.disabled=!watershed()}
  const rockOption=$('terrain-site').querySelector('[value=rock]');rockOption.hidden=rockOption.disabled=!rock()
  if((!watershed()&&['lake','road'].includes($('terrain-site').value))||(beachOption.disabled&&$('terrain-site').value==='beach')||(!rock()&&$('terrain-site').value==='rock'))$('terrain-site').value='ridge'
  $('launch-mode').options[1].textContent=terrainSite()==='beach'?'Ground launch · waterline':'Ground launch · dry staging area'
  $('system').options[0].textContent='JS frame graph'
  const cloudStation=baseReview&&terrainSite()==='ridge'
  $('launch-mode').options[0].textContent=cloudStation?'Air launch · 1,220 m cloud-base review':'Air launch · selected station'
  pickers.refresh()
  if(!keepStatus)status(cloudStation?'Cloud-base review · same opening pose · use Free Flight and Air launch':coast?
    (rock()?(detailPreview?'Rocky Coast · enhanced relief and vegetation':'Rock relief'):watershed()?'Coastal watershed':'Original 20 km coast')+' · '+(__RESIDENT_FFT__?'Native FFT water':'Reference water'):
    (detailPreview?'Authored Ridge · enhanced groves and strata · ':'Authored Ridge · Cloudsurf lighting and vegetation · ')+(__RESIDENT_FFT__?'FFT sea':'reference sea'))
}
function syncTelemetry(){
  $('telemetry').hidden=!(showTelemetry&&screen==='flight'&&telemetryRows)
  $('hud-tech').setAttribute('aria-expanded',String(showTelemetry))
}
function toggleTelemetry(){
  showTelemetry=!showTelemetry
  operation?.toggleProfile?.(showTelemetry)
  syncTelemetry()
}
const num=x=>Number.isFinite(x)?x.toLocaleString():null
const ms=x=>Number.isFinite(x)?x.toFixed(2)+' ms':'—'
const fps=n=>Number.isFinite(n)?n.toFixed(1)+' fps':'—'
const pct=n=>Number.isFinite(n)?(100*n).toFixed(1)+'%':'—'
const rowStat=s=>s?.count?ms(s.mean)+' avg / '+ms(s.p50)+' P50 / '+ms(s.p95)+' P95 · '+s.count:'Waiting for samples'
function downloadJSON(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)+'\n'],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function renderTelemetry({renderer,backend,view,opening,live}){
  const device=backend.adapter??{},mode=device.isFallbackAdapter===false?'Hardware WebGPU':device.isFallbackAdapter?'Fallback adapter':'Adapter type not reported'
  const name=(device.description||[device.vendor,device.architecture].filter(Boolean).join(' ')).trim()
  const {callbacks,submitted,queue,workers,gpu}=live,real=live.latestWork
  const foliage=real?.counters?.foliage,grass=real?.counters?.grass,terrain=real?.counters?.terrain
  const fifo=live.latest?.outcome
  const known=[['Frame graph',renderer==='resident'?'Residen3d C/Wasm':'JavaScript'],['Adapter',name?mode+' · '+name:mode],
    ['Render extent',view.width+' × '+view.height+' internal pixels'],
    ['120 Hz target',num(submitted.overBudget)+' / '+num(submitted.count)+' over 8.33 ms · '+num(submitted.gaps)+' ≥12.5 ms'],
    ['Submitted cadence',fps(submitted.fps)+' · '+rowStat(submitted)],
    ['P99 / P99.9 submit frame times',ms(submitted.p99)+' / '+ms(submitted.p999)],
    ['1% / 0.1% lows',(submitted.low1===null?'need 100 intervals':fps(submitted.low1))+' / '+(submitted.low01===null?'need 1,000 intervals':fps(submitted.low01))],
    ['Browser callback spacing',rowStat(callbacks)],
    ['Observed callbacks',live.accepted+' submitted · '+live.rejected+' queue rejected · '+live.skipped+' other skips'+(fifo?' · latest: '+fifo:'')],
    ['Queue slot use (proxy)',queue?pct(queue.slotFraction)+' of 2 slots · '+queue.fullChecks+'/'+queue.checks+' checks full':'No native interactive queue counter'],
    ['GPU SM occupancy','Unavailable in WebGPU · use vendor profiler for hardware occupancy'],
    ['CPU frame wall (incl. awaits)',rowStat(live.frameWall)],
    ['Per-phase detail','Last 120 callbacks · full window in JSON']]
  if(live.pointer)known.push(['Mouse motion',live.pointer.stream+' · '+num(live.pointer.samples)+' samples'],
    ['Delivered motion', (live.pointer.samplesPerSecond===null?'Measuring…':num(Math.round(live.pointer.samplesPerSecond))+' samples/s')+' · peak '+num(live.pointer.peakSamples)+' per frame'],
    ['Latest event → input handler',rowStat(live.pointer.dispatch)],['Event → camera pose',rowStat(live.pointer.eventToPose)],
    ['Event → scene submission',rowStat(live.pointer.eventToSubmit)])
  for(const p of live.cpu)known.push([(p.scope==='elapsed'?'Elapsed · ':'CPU · ')+p.name,rowStat(p)])
  if(terrain)known.push(['Terrain submission',num(terrain.cells)+(terrain.authored?' authored batches · ':' cells · ')+num(terrain.triangles)+' triangles'])
  else if(!backend.domain)known.push(['Terrain submission','Authored Ridge terrain draw in shared opaque pass'])
  if(foliage)known.push(['Foliage submission',Number.isFinite(foliage.crowns)?num(foliage.crowns)+' trees · '+num(foliage.draws)+' draws':
    num(foliage.primaryImpostors)+' primary impostors · '+num(foliage.primaryMesh)+' primary mesh crowns'])
  if(foliage?.views)known.push(['Tree triangles skipped',
    num(foliage.views[0].trianglesRemoved)+' view · '+num(foliage.views[1].trianglesRemoved)+' reflection'])
  if(grass)known.push(['Meadow submission',num(grass.primaryBlades)+' blades · '+num(grass.heads)+' seed heads · '+num(grass.draws)+' draws'])
  if(real?.work)known.push(['Stream work (not punctual timings)',
    (real.work.terrainPending??0)+' terrain cells pending · '+(real.work.foliagePending??0)+' foliage pending · meadow '+(real.work.meadowPending?'pending':'settled')+' · GI '+(real.work.giReady?'ready':'pending')+' · '+(real.work.waterSteps??0)+' FFT steps'])
  const stream=backend.streamStats?.(),survey=opening?.preflight
  if(survey)known.push(['Preflight',survey.directions+' directions · '+survey.completedDraws+
    ' completed draws · '+ms(survey.renderMs)+' rendering'+(opening.resident?' · '+num(opening.resident.pages)+' terrain pages':'')])
  if(survey?.readyMs!=null)known.push(['Launch to ready',(survey.readyMs/1000).toFixed(2)+' s'+(survey.reusedTitle?' · from title scene':' · fresh scene')])
  if(stream){
    const {cpu,terrain,meadow,lighting,plants,stones}=stream
    known.push(['After submission',ms(cpu.totalMs/Math.max(1,cpu.slices))+' avg · '+ms(cpu.maxMs)+' peak · '+num(cpu.skipped)+' skipped slots'])
    if(terrain)known.push(['Distance streaming',num(stream.installed)+' installed · '+num(stream.pending)+
      ' ahead · '+terrain.delayed+' delayed swaps · '+(plants?.misses??0)+' plant misses · '+(stones?.misses??0)+' stone misses'])
    if(meadow)known.push(['Meadow transfers',num(meadow.prepared)+' ready · '+meadow.late+' late frames · '+meadow.uncovered+' without coverage'])
    if(lighting)known.push(['Light transfers',num(lighting.pages)+' ready · '+num(lighting.chunks)+' chunks · '+Math.round(lighting.maxOffset)+' m max offset'])
  }
  if(backend.lightReceipt){
    const recent=backend.lightReceipt().at(-1)
    if(recent)known.push(['GI preparation worker · last completed','Compute '+ms(recent.workerComputeMs)+' / request to result '+ms(recent.requestToResultMs)])
  }
  if(backend.domain&&!backend.name)known.push(['Meadow worker duty (proxy)',workers?pct(workers.duty)+' of job wall × workers · '+workers.jobs+' jobs':'No finished meadow worker job in this window'])
  if(workers){
    known.push(['Meadow job wall',rowStat(workers.jobWall)])
    for(const w of workers.perWorker)known.push(['Meadow worker '+w.worker+' compute',rowStat(w)])
  }
  known.push(['GPU tracked pass sum',gpu.status?.timestamps?rowStat(gpu.frame):gpu.status?.reason??'Timestamp observer unavailable'])
  known.push(['GPU sample coverage',gpu.complete+' complete · '+gpu.partial+' partial · '+gpu.missing+' no usable sample · '+gpu.onlyZero+' all quantized zero · '+(gpu.states.pending??0)+' passes pending'])
  const failed=Object.entries(gpu.states).filter(([k])=>k!=='valid'&&k!=='pending').map(([k,v])=>v+' '+k)
  if(failed.length||gpu.foreign)known.push(['GPU sample caveats',[...failed,...(gpu.foreign?[gpu.foreign+' unattributed command buffers']:[])].join(' · ')])
  for(const p of live.gpu.passes)known.push(['GPU · '+p.name,rowStat(p)+(p.share===null?'':' · '+pct(p.share)+' of measured pass time')])
  known.push(['Clouds',backend.clouds?backend.clouds.preset+' · '+backend.clouds.screen?.join(' × ')+' · '+backend.clouds.integration:'Authored Ridge'],
    ['Cloud base',backend.clouds?.baseTreatment??'Authored vertical profile · stock optical ambient'],
    ...(backend.clouds?[['Cloud settings','Coverage '+backend.clouds.coverage+' · '+(backend.clouds.skyHistory?'sky history on':'sky history off')]]:[]),
    ['Water',backend.ocean?.name??'Authored / reference water'])
  const nodes=[]
  for(const [label,data] of known){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=data;nodes.push(dt,dd)}
  $('data-values').replaceChildren(...nodes)
  telemetryRows=known;syncTelemetry()
}
dialog.addEventListener('cancel',e=>{
  e.preventDefault()
  if(!exitDesk()&&operation?.timed)cancelTimed()
})
const settingsRows=[...$('menu-nav').querySelectorAll('[data-page]')]
for(const b of settingsRows){
  b.onclick=()=>pickPage(b.dataset.page,{focus:true})
  b.onfocus=()=>styleRows(settingsRows,b)
  b.onpointerenter=e=>{if(e.pointerType==='mouse')styleRows(settingsRows,b)}
}
dialog.addEventListener('keydown',e=>{
  if(menuPage!=='home'||screen==='loading'||!['ArrowUp','ArrowDown','Home','End'].includes(e.key)||
     !dialog.querySelector('#menu-nav')?.contains(e.target))return
  e.preventDefault()
  const i=settingsRows.indexOf(e.target),n=settingsRows.length
  settingsRows[e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowUp'?-1:1)+n)%n].focus({preventScroll:true})
})
async function wasm(signal){
  const response=await fetchAsset(new URL('../graph/graph.wasm',import.meta.url),{signal})
  return await response.arrayBuffer()
}
function canvas(){
  const c=document.createElement('canvas');c.width=width;c.height=height;c.tabIndex=0;c.setAttribute('aria-label','Cloudsurf rendered flight; Escape opens menu')
  viewport.dataset.titleReady='false'
  surface.replaceChildren(c);return c
}
function sceneOptions(){
  const world=$('world').value,coast=expanded()
  const site=terrainSite(),weather=cloudPreset(),trees=flora(),workers=meadowWorkers(),renderer=$('system').value
  return {key:JSON.stringify([world,coast?site:'ridge-assets',weather,trees,workers,renderer,detailPreview,sharedSea,performance120,cloudSDF,crownSDF,packedCrowns,headroom,matter,coast&&tileReuse]),
    detail:detailPreview,sharedSea,tileReuse,performance120,cloudSDF,crownSDF,packedCrowns,headroom,matter,
    coast,region:coast?region():null,site,weather,trees,workers,renderer}
}
function releaseCurrent(){
  if(currentRelease){
    const release=currentRelease
    current=null;currentRelease=null
    currentRetire=currentRetire.then(()=>release(),()=>release())
  }
  return currentRetire
}
function adoptCurrent(backend,release=()=>backend.dispose()){
  current=backend;currentRelease=release
}
async function buildScene(view,signal,options,{demoTelemetry=false,progress=status}={}){
  const graph=await createResidentGraph(await wasm(signal))
  const telemetry=demoTelemetry?{createLiveMeter:createLiveGpuMeter}:null
  const common={residentGraph:graph,preflight:demoTelemetry&&preflight,pairedSun,stoneSDF,performance120:options.performance120,cloudSDF:options.cloudSDF,crownSDF:options.crownSDF,packedCrowns:options.packedCrowns,sharedSea:options.sharedSea,headroom:options.headroom||options.detail,...telemetry,cloudPreset:options.weather,cloudQA,flora:options.trees,signal,onProgress:progress}
  let backend
  if(options.coast){
    progress('Preparing the 20 × 20 km coastal terrain…')
    const {expandedBackend}=await launchStage('Coast renderer module',()=>import('../showcase/native.mjs'))
    backend=await launchStage('Coast WebGPU initialization',()=>expandedBackend(view,{...common,
      region:options.region,site:options.site,workerCount:options.workers,heat:true,smoothStream,tileReuse:options.tileReuse,
      trickle,turnCache:options.performance120&&options.tileReuse&&value.get('turncache')!=='0',
      matter:options.region.rock?options.matter:null}))
  }else{
    progress('Preparing authored Ridge with Cloudsurf lighting…')
    const {ridgeShowcase}=await launchStage('Ridge renderer module',()=>import('../showcase/ridge.mjs'))
    backend=await launchStage('Ridge Cloudsurf initialization',()=>ridgeShowcase(view,{...common,trickle,ridgeLOD:options.performance120&&ridgeLOD,detail:options.detail,matter:options.matter}))
  }
  try{signal?.throwIfAborted();backend.setRenderLane(options.renderer);return backend}
  catch(error){backend.dispose();throw error}
}
async function scene(view,signal,settings={}){
  await releaseCurrent()
  signal?.throwIfAborted()
  const backend=await buildScene(view,signal,sceneOptions(),settings)
  adoptCurrent(backend)
  return backend
}
const title=titleStage({
  async build(options,signal){
    await releaseCurrent()
    signal.throwIfAborted()
    const view=canvas(),backend=await buildScene(view,signal,options,{demoTelemetry:true,progress:message=>{
      if(screen==='loading'&&operation?.kind&&['free','replay','bookmark'].includes(operation.kind))status(message)
    }})
    return {view,backend,shot:titleShot(backend)}
  },
  async open({shot,backend},signal){
    const first=shot(0)
    await backend.prepareFlight(first)
    signal.throwIfAborted()
    await backend.prepareOpeningView(first)
  },
  draw({shot,backend},seconds,presentPermit){
    const {pose,clock,worldTick}=shot(seconds)
    return backend.frame(pose,clock,{worldTick,interactive:true,settle:true,presentPermit})
  },
  onStatus(kind){
    viewport.dataset.titleReady=String(kind==='ready'||kind==='still')
  }
})
function warmTitle(){
  if(!navigator.gpu){
    viewport.dataset.titleReady='false'
    return
  }
  const options=sceneOptions()
  title.ensure(options.key,options)
}
async function runLive(job,record,span=null){
  const launchAt=performance.now(),signal=job.controller.signal,gate=job.gate,options=sceneOptions()
  const cloudLaunch=Boolean(baseReview&&!record&&options.site==='ridge'&&$('launch-mode').value==='air')
  const staged=await title.take(options.key,signal),view=staged?.view??canvas()
  if(staged)adoptCurrent(staged.backend,staged.release)
  if(preflight)viewport.dataset.titleReady='false'
  const {backend,pilot,replay,opening}=await prepareLive(()=>staged?.backend??scene(view,signal,{demoTelemetry:true}),backend=>{
    const replay=record?replayer(record,backend.heightAt,tapeDomain(record,backend.domain)):null
    const useGround=typeof backend.domain?.convective==='object'&&$('launch-mode').value==='ground'
    const pad=useGround&&!backend.groundStart?region().watershed?.pads[0]:null
    const beach=useGround&&options.coast&&options.site==='beach'?backend.domain.start:null
    const x=beach?.x??pad?.x??2200,z=beach?.z??pad?.z??1540
    const start=!replay&&!options.coast&&options.site==='beach'?ridgeBeachStart(backend.heightAt,backend.domain,useGround):
      useGround?(backend.groundStart?.()??{...backend.domain.start,x,z,y:backend.heightAt(x,z)+backend.domain.environment.groundClearance,yaw:beach?.yaw??.1,pitch:beach?.pitch??0,bank:0,speed:0}):
      !replay&&!options.coast&&options.site==='thermal'?ridgeThermalStart(backend.heightAt,backend.domain):
      cloudLaunch?underbaseStart(backend.domain,backend.heightAt,options.coast):undefined
    const pilot=replay?.pilot??createPilot({heightAt:backend.heightAt,domain:backend.domain,start,profile:backend.domain.convective?POINTER_PROFILE:RIDGE_POINTER_PROFILE})
    if(span)replay.advance(span.fromTick)
    return {replay,pilot,openingPose:livePose(pilot)}
  },signal,status)
  if(opening?.preflight)Object.assign(opening.preflight,{readyMs:performance.now()-launchAt,reusedTitle:!!staged})
  viewport.dataset.titleReady='true' // The actual gameplay opening has settled even if Escape was pressed while loading.
  const trace=frameTrace(),livePerf=createFlightPerformance(),gpuMeter=backend.liveMeter
  const recorder=replay?null:createRecorder({start:pilot.start,environment:pilot.environment,domain:backend.domain,profile:pilot.profile})
  const marker=document.createElement('i');marker.className='flight-aim';marker.hidden=true
  marker.setAttribute('aria-hidden','true');$('render-surface').append(marker)
  const controls=record?null:liveControls(view,{profile:pilot.profile,readPointer:pilot.readPointer,sensitivity,pitchMode:()=>selectedPitch.value,onGround:()=>pilot.grounded})
  const heatReadout=document.createElement('aside');heatReadout.className='heat-readout';heatReadout.hidden=true
  const legend=document.createElement('small'),heatValue=document.createElement('strong')
  legend.textContent='4 red · 14 orange · 28 amber · 43 yellow · 55+ white (m/s)'
  heatReadout.append(heatValue,legend);$('render-surface').append(heatReadout)
  const limit=span?.toTick??record?.ticks??MAX_TICKS
  const sampleSnapshot=()=>livePerf.snapshot(gpuMeter?.status(),undefined,120)
  const drawer=()=>renderTelemetry({renderer,backend,view,opening,live:sampleSnapshot()})
  job.toggleProfile=visible=>{
    livePerf.enable(visible,pilot.tick);lastHud=-Infinity
    if(visible)drawer()
    else gpuMeter?.disable()
  }
  $('capture-perf').onclick=()=>downloadJSON({...livePerf.export(gpuMeter?.status()),adapter:backend.adapter,
    renderer,opening,distanceStream:backend.streamStats?.(),performance120:backend.performance120,worldRevision:backend.domain?.id??'original Ridge',pilotTick:pilot.tick,
    clouds:backend.clouds??null,cloudBaseReview:cloudLaunch?{...baseReview,opening:pilot.start}:null},'cloudsurf-live-performance.json')
  const unlock=pauseControls({gate,document,canvas:view,controls,onPause(){
    trace.discontinuity('manual pause',pilot.tick);prevPaint=null
    livePerf.cut('manual pause',pilot.tick);gpuMeter?.disable()
    heatReadout.hidden=true;marker.hidden=true;status('Simulation held at '+(pilot.tick/SIM_HZ).toFixed(2)+' s.')
    pickPage('home');state('paused')
  }})
  const lockChange=()=>unlock.pointer()
  document.addEventListener('pointerlockchange',lockChange)
  let renderer=$('system').value,frames=0,prevPaint=null,lastHud=-Infinity,lastTrick=null,lastTrickNotice=null
  job.input=unlock
  job.visibility=()=>{
    unlock.visibility();prevPaint=null
    livePerf.cut(document.hidden?'tab hidden':'tab visible',pilot.tick)
    gpuMeter?.disable()
    trace.discontinuity(document.hidden?'tab hidden; simulation held':'tab visible; new clock anchor',pilot.tick)
    if(document.hidden)heatReadout.hidden=true
  }
  $('flight-mode').textContent=span?'BOOKMARK REPLAY':record?'INPUT REPLAY':'FREE FLIGHT'
  $('flight-meta').textContent='Click the sky to lock the mouse'
  const updateJetpack=p=>{
    const model=jetpackInstrument(p),indicator=$('jetpack')
    indicator.dataset.state=model.state
    $('jetpack-fill').style.setProperty('--jetpack-fill',model.percent+'%')
    $('jetpack-meter').value=model.percent
    $('jetpack-percent').textContent=Math.round(model.percent)+'%'
    $('jetpack-status').textContent=model.label
  }
  updateJetpack(pilot.snapshot())
  gate.setHidden(document.hidden);gate.ready();unlock.sync()
  pendingMode=null;showTelemetry=false;telemetryRows=null
  if(span)trace.discontinuity('bookmark start: previous controller inputs replayed; fresh GPU history',pilot.tick)
  if(gate.paused){status('Loaded · waiting for Resume.');pickPage('home');state('paused')}else state('flight',{focus:!document.hidden})
  try{
    while(pilot.tick<limit){
      const frame=await gate.next(signal)
      if(!gate.permit(frame.version))continue
      if(pendingMode&&pendingMode!==renderer){renderer=pendingMode;backend.setRenderLane(renderer);trace.discontinuity('renderer switch',pilot.tick);
        livePerf.cut('renderer switch',pilot.tick);prevPaint=null;lastHud=-Infinity}
      pendingMode=null
      const timing=livePerf.start(frame.timestamp,pilot.tick,renderer,gpuMeter)
      let render,pose,clock,heatWind,pointerSample
      try{
        const step=gate.ticks(frame,limit-pilot.tick)
        const stepPilot=()=>{
          if(replay)replay.advance(pilot.tick+step)
          else for(let i=0;i<step;i++){const input=controls.packet();pilot.step(input);recorder.record(input)}
        }
        timing?timing.span(replay?'Replay input + pilot fixed steps':'Live input + pilot fixed steps',stepPilot):stepPilot()
        if(timing&&controls)pointerSample=controls.sample()
        const preview=controls?.preview
        pose=timing?timing.span('Pose reconstruction',()=>livePose(pilot,preview)):livePose(pilot,preview)
        clock=pilot.environment.skyStart+pilot.tick/SIM_HZ
        const flyer=controls?.looking||pilot.showFlyer()?pilot.flyerState(steadyCamera()):null
        heatWind=controls?.heat&&thermalProfile(pilot.profile)?pilot.wind:undefined
        render=await backend.frame(pose,clock,{worldTick:pilot.tick,frameStamp:frame.timestamp,heatWind,flyer,perf:timing,presentPermit:()=>gate.permit(frame.version),...(backend.interactiveSupported?{interactive:true}:{})})
      }finally{
        const usable=render&&gate.permit(frame.version)&&!signal.aborted
        timing?.finish({...render,tick:pilot.tick,pointer:pointerSample},usable?'complete':'discarded')
        if(!livePerf.active||!usable)gpuMeter?.disable()
      }
      if(!gate.permit(frame.version)||signal.aborted)continue
      heatReadout.hidden=!heatWind
      if(heatWind){
        const wind=heatWind.vertical(...pose.slice(0,3))
        heatValue.textContent='THERMAL VISION  /  '+wind.toFixed(1)+' m/s here'+(render?.heat?.refilling?' · mapping nearby air':'')
      }
      const {submitted=true,backpressure=false,cpuEncodeMs=null}=render??{}
      const p=pilot.snapshot(),target=controls?.preview
      const aim=(controls?.looking??p.rightLook)||p.grounded||['spin','unwind'].includes(p.aerobatics?.phase)?null:
        projectAim(pose,target?.yaw??p.aimYaw,target?.pitch??p.aimPitch,view.width/view.height)
      marker.hidden=!aim
      if(aim){const fit=coveredAim(aim,view.width,view.height,$('render-surface').clientWidth,$('render-surface').clientHeight)
        marker.style.left=fit.x*100+'%';marker.style.top=fit.y*100+'%';marker.classList.toggle('at-edge',fit.edge)}
      const interval=prevPaint===null?null:frame.timestamp-prevPaint
      prevPaint=frame.timestamp
      trace.record(frame.timestamp,{tick:p.tick,position:p.position,renderer,submitted,backpressure,cpuEncodeMs,gpuMs:null,
        solver:{water:pilot.environment.water,skySeconds:clock,showcase:Boolean(backend.domain),stream:render?.stream??null,flora:render?.flora??null,grass:render?.grass??null,lighting:render?.lighting??null,meadowPreparation:render?.grassPreparation??null,ocean:render?.water??null,thermalVision:render?.heat??null}})
      const trick=p.aerobatics?.tag||null,trickNotice=record?null:pilot.stuntNotice()
      const flightHudDue=frames++%12===0||trick!==lastTrick||trickNotice!==lastTrickNotice
      if(flightHudDue){
        lastTrick=trick;lastTrickNotice=trickNotice
        $('flight-mode').textContent=span?'BOOKMARK REPLAY':record?'INPUT REPLAY':p.aerobatics?.tag?.toUpperCase()||(p.grounded?'ON FOOT':'FREE FLIGHT')
        $('flight-meta').textContent=trickNotice??(trick&&!selectedCamera.followsTricks?'Horizon lock is on · turn it off to see the full trick':Math.round(p.position[1]).toLocaleString()+' m  /  '+(p.airSpeed*3.6).toFixed(0)+' km/h'+(p.grounded?' ground':' air'))
        updateJetpack(p)
      }
      if(showTelemetry&&frame.timestamp-lastHud>500){drawer();lastHud=frame.timestamp}
    }
  }catch(e){if(e.name!=='AbortError')throw e;trace.discontinuity('user stop',pilot.tick)}
  finally{
    document.removeEventListener('pointerlockchange',lockChange)
    controls?.dispose();marker.remove();heatReadout.remove();job.input=null;job.visibility=null;job.toggleProfile=null
    $('capture-perf').onclick=null
    if(livePerf.active||gpuMeter?.status().readbackBatches>0)await gpuMeter?.drain()
    const saved=record??recorder.export()
    if(saved.ticks>0){
      report={kind:'resident-wingsuit-review/1',scope:record?'Input replay diagnostics':'Live input diagnostics',recording:saved,
        graphics:{ridgeLOD:!!backend.ridgeLOD,performance120:backend.performance120,cloudSDF:!!backend.clouds?.cloudSDF,crownSDF:backend.crownSDF,packedCrowns:backend.packedCrowns,headroom:backend.headroom,sharedSea:backend.sharedSea,seaBytes:backend.seaBytes,tileReuse:!!backend.tileSampleStats,turnCache:!!backend.turnCache,matter:backend.matter??null,sand:backend.sandProfile??null,stoneSDF:backend.stoneSDF,sunTaps:backend.pairedSun?4:9},
        tileSamples:backend.tileSampleStats?.(),distanceStream:backend.streamStats?.(),bookmarkReplay:span,opening,playbackThroughTick:pilot.tick,final:pilot.snapshot(),environment:saved.environment,clouds:backend.clouds??null,ocean:backend.ocean??null,adapter:backend.adapter,browser:navigator.userAgent,
        diagnostics:trace.export(pilot.tick),performance:livePerf.export(gpuMeter?.status())}
      const found=selectBookmark(report,saved)
      if(found)marked={tape:saved,span:found}
      status((record?'Replay':'Flight')+' ended at '+(pilot.tick/SIM_HZ).toFixed(1)+' s · '+trace.lateCount+' late / backpressure marks · evidence ready')
    }else status('Flight ended before the first simulation tick.')
  }
}
function benchmarkUI(job,title,seconds){
  return {
    onWarming(){
      showTelemetry=false;telemetryRows=null
      $('flight-mode').textContent=title.toUpperCase()+' · UNTIMED WARM-UP'
      $('flight-meta').textContent='Preparing the first timed frame'
      state('warmup')
    },
    onReady(){
      job.measuring=true
      job.watch.hold()
      showTelemetry=false;telemetryRows=null
      $('flight-mode').textContent=title.toUpperCase()+' · BENCHMARK'
      $('flight-meta').textContent='Starting '+seconds+' s of recorded flight'
      state('benchmarking')
    },
    onSample({tick,accepted,goal,leg}){
      $('flight-meta').textContent=(leg?leg+' · ':'')+Math.floor(tick/SIM_HZ)+' / '+seconds+' s · '+
        accepted.toLocaleString()+' / '+goal.toLocaleString()+' submitted'
    }
  }
}
async function benchRidge(job,{full=false}={}){
  const signal=job.controller.signal,view=canvas()
  job.measuring=false
  job.watch.note('Loading the Ridge route and benchmark controller…')
  const {runRidgeBenchmark,RIDGE_BENCH}=await awaitPreparation(signal,()=>launchStage('Integrated benchmark module',()=>import('./ridge-benchmark.mjs')))
  const seconds=full?Math.max(...RIDGE_BENCH.duration):Number($('bench-duration').value)
  return runRidgeBenchmark({hz:benchHz(),
    record:authored,manifest:benchIdentity,seconds,signal,viewport:[view.width,view.height],progress:job.note,
    makeBackend:async()=>{
      job.watch.note('Loading the fresh Ridge renderer and Residen3d WebAssembly…')
      await releaseCurrent()
      const {ridgeShowcase}=await launchStage('Ridge renderer module',()=>import('../showcase/ridge.mjs'))
      const residentGraph=await createResidentGraph(await wasm(signal))
      signal.throwIfAborted()
      job.watch.note('Opening the Ridge WebGPU device and FFT ocean…')
      return launchStage('Ridge timed renderer initialization',()=>ridgeShowcase(view,{
        residentGraph,performance120,preflight:preflight&&performance120,trickle,ridgeLOD:performance120&&ridgeLOD,stoneSDF,cloudSDF,crownSDF,packedCrowns,headroom,pairedSun,sharedSea,matter,cloudPreset:RIDGE_BENCH.cloudPreset,flora:true,signal,onProgress:job.note,createLiveMeter:createLiveGpuMeter
      }))
    },...benchmarkUI(job,'Ridge',seconds)
  })
}
async function benchCoast(job){
  const signal=job.controller.signal,view=canvas()
  job.measuring=false
  job.watch.note('Loading the Rocky route and benchmark controller…')
  const {runCoastBenchmark,COAST_BENCH,COAST_SECONDS,COAST_LEGS,coastLeg}=await awaitPreparation(signal,()=>launchStage('Rocky benchmark module',()=>import('./coast-benchmark.mjs')))
  const ui=benchmarkUI(job,'Rocky coast',COAST_SECONDS)
  return runCoastBenchmark({hz:benchHz(),
    expectedGraphics:{performance120,cloudSDF,matter,sharedSea,tileReuse,sunTaps:pairedSun?4:9},
    manifest:benchIdentity,signal,viewport:[view.width,view.height],progress:job.note,
    makeBackend:async()=>{
      job.watch.note('Loading the Rocky terrain renderer and Residen3d WebAssembly…')
      await releaseCurrent()
      const {expandedBackend}=await launchStage('Rocky renderer module',()=>import('../showcase/native.mjs'))
      const residentGraph=await createResidentGraph(await wasm(signal))
      signal.throwIfAborted()
      job.watch.note('Opening the Rocky WebGPU device and FFT ocean…')
      return launchStage('Rocky timed renderer initialization',()=>expandedBackend(view,{
        residentGraph,performance120,preflight:preflight&&performance120,stoneSDF,cloudSDF,crownSDF,packedCrowns,headroom,pairedSun,sharedSea,tileReuse,matter,region:rockyRegion??=createRegion(COAST_BENCH.seed,'rocky'),site:'ridge',
        trickle,turnCache:performance120&&tileReuse&&value.get('turncache')!=='0',
        cloudPreset:COAST_BENCH.cloudPreset,flora:true,workerCount:COAST_BENCH.workers,coastBenchmark:true,
        signal,onProgress:job.note,createLiveMeter:createLiveGpuMeter
      }))
    },
    onWarming:ui.onWarming,onReady:ui.onReady,onSample:sample=>ui.onSample({...sample,leg:COAST_LEGS[coastLeg(sample.tick)]})
  })
}
function showBenchmarkReport(parts){
  $('bench-report').textContent=parts.map(({name,result})=>{
    const s=result.summary,g=s.gpu
    const checks=result.functionality?.checks??[],failed=checks.filter(c=>!c.passed)
    const verdict=checks.length?' · '+(failed.length?'FAIL · '+failed.map(c=>c.name).join(', '):
      'PASS · '+checks.length+'/'+checks.length+' functional checks')+'\n':' · '
    const target=result.budget120
    const budget=target?'\n120 Hz · '+target.verdict+' · '+fps(s.submitted.fps)+' submitted · '+s.submitted.overBudget+'/'+s.submitted.count+
      ' over 8.33 ms · '+s.submitted.gaps+' ≥12.5 ms · '+s.rejected+' queue retries'+
      '\nP99 submit '+ms(s.submitted.p99)+' · CPU '+ms(s.frameWall.p99)+' · GPU '+(result.timing.gpuPassTimingsAvailable?ms(g.frame.p99):'unavailable')+
      ' · worst submit '+ms(s.submitted.max):''
    const variant=[result.route.hz+' Hz',result.graphics.clouds?.cloudSDF&&'Cloud SDF',result.graphics.sharedSea&&'Shared FFT rays',result.graphics.tileReuse&&'Terrain reuse',result.graphics.matter&&('Matter '+result.graphics.matter),result.graphics.sunTaps===4&&'4-tap sun'].filter(Boolean)
    return [name,...variant].join(' · ')+verdict+s.accepted.toLocaleString()+' submissions · '+ms(s.submitted.mean)+' mean submit interval'+
      ' · 1% / 0.1% lows '+fps(s.submitted.low1)+' / '+fps(s.submitted.low01)+
      ' · '+(result.timing.gpuPassTimingsAvailable?ms(g.frame.mean)+' measured GPU pass sum ('+g.complete.toLocaleString()+' complete frames)':
        g.status?.reason??'No qualified GPU timestamps')+budget
  }).join('\n')
  $('bench-report').hidden=false
}
async function benchAll(job){
  const ridge=await benchRidge(job,{full:true})
  // The first runner drains its timestamps and destroys its renderer before
  // the larger world is allocated; these runs do not compete on one adapter.
  report=ridge
  showBenchmarkReport([{name:'Ridge',result:ridge}])
  job.controller.signal.throwIfAborted()
  status('Ridge complete. Preparing the full Rocky 20 km workload…');state('loading')
  const coast=await benchCoast(job)
  showBenchmarkReport([{name:'Ridge',result:ridge},{name:'Rocky coast',result:coast}])
  return {kind:'cloudsurf-ridge-coast-performance/1',scope:'Two sequential independent recorded flights, no cross-scene speed comparison',
    ridge,coast}
}
async function start(kind){
  if(operation)return
  const timed=timedActions.includes(kind)
  if(kind==='bookmark'&&!marked)return
  if(timed&&(!__RESIDENT_FFT__||!navigator.gpu)){
    pickPage('benchmark')
    status(!__RESIDENT_FFT__?'The timed renderer needs the FFT launcher. Restart with --showcase-fft.':
      'This browser has no WebGPU. Use a hardware-accelerated browser on the gaming rig.')
    $('status').scrollIntoView({block:'nearest'})
    return
  }
  if(expanded()&&(kind==='pair'||kind==='replay'&&!loaded)||!expanded()&&['review','engine'].includes(kind))return
  const isLive=['free','replay','bookmark'].includes(kind),controller=new AbortController()
  const watch=timed?watchPreparation(controller,message=>{
    status(message)
    if(screen==='warmup')$('flight-meta').textContent=message
  }):null
  const job={kind,timed,controller,watch,measuring:false,note:(...args)=>{if(!job.measuring)watch?.note(...args)},gate:isLive?flightGate():null,input:null,visibility:null}
  operation=job;buttons.forEach(id=>$(id).disabled=true);$('bookmark').disabled=true
  $('stop').disabled=false;$('system').disabled=!isLive;$('save').disabled=true;$('save').textContent=timed?'Save benchmark JSON':'Save flight / evidence'
  report=null;$('bench-report').hidden=true
  status(isLive?'Preparing launch assets…':timed?'Preparing the fixed renderer and recorded route…':'Preparing controlled rendering lanes…');state('loading')
  clearPictures?.();clearPictures=null;$('comparison').hidden=true;$('comparison').replaceChildren()
  try{
    if(!isLive){
      const message='Retiring the previous live scene…'
      if(timed){
        job.watch.note(message)
        await yieldToMenuPaint(controller.signal)
        await awaitPreparation(controller.signal,()=>title.release())
      }else await title.release()
      controller.signal.throwIfAborted()
    }
    if(timed){
      if(kind==='suite-benchmark')report=await benchAll(job)
      else {
        const ridge=kind==='benchmark'
        report=await (ridge?benchRidge(job):benchCoast(job))
        showBenchmarkReport([{name:ridge?'Ridge':'Rocky coast',result:report}])
      }
      status((kind==='suite-benchmark'?'Both routes complete.':report.timing.fullWorkload?'Full route complete.':'First section complete.')+' Save the performance JSON.')
    }else if(kind==='review'||kind==='engine'){
      await releaseCurrent()
      const {reviewExpanded,displayReview}=await import('../showcase/review.mjs')
      const output=await reviewExpanded({canvas,region:region(),site:terrainSite(),cloudPreset:cloudPreset(),flora:flora(),workerCount:meadowWorkers(),fft:__RESIDENT_FFT__,
        signal:controller.signal,progress:status,engineProof:kind==='engine',pairedSun,matter:rock()?matter:null})
      report=output.receipt
      $('comparison').hidden=false;clearPictures=displayReview(output,$('comparison'))
      status(report.proof.passed?'Both frame graphs matched the coast captures. Save the untimed receipt.':
        'Comparison complete with differences: '+report.proof.failures.slice(0,3).join('; '))
    }else if(kind==='pair'){
      const probe=await scene(canvas(),controller.signal),path=buildFlightPath(loaded??authored,probe.heightAt)
      await releaseCurrent()
      report=await pairedFlight({path,official:loaded===null,canvas,signal:controller.signal,progress:status})
      status(report.decision.eligible?'Qualified flight A/B complete. Save the evidence.':report.proof.passed?'Recorded poses matched. No qualified timing for this mode.':'Parity failed. No timing claim. Save the evidence.')
    }else if(kind==='bookmark')await runLive(job,marked.tape,marked.span)
    else await runLive(job,kind==='replay'?(loaded??authored):null)
  }catch(error){
    const reason=error.name==='AbortError'&&!/timed tab|timing discarded/i.test(error.message)?'Stopped.':error.message
    status(kind==='suite-benchmark'&&report?'Ridge complete and ready to save. Rocky was not recorded: '+reason:reason)
    if(error.name!=='AbortError')console.error(error)
    await releaseCurrent()
  }finally{
    job.watch?.hold()
    operation=null;buttons.forEach(id=>$(id).disabled=false);$('system').disabled=false;$('stop').disabled=true;$('save').disabled=!report;$('bookmark').disabled=!marked
    const nextPage=job.menuAfter??(isLive?'flight':'benchmark')
    reflectMode({keepStatus:true});pickPage(nextPage);state(!isLive&&report&&!timed?'review':'welcome')
  }
}
for(const id of ['free','replay',...timedActions,'pair','bookmark','review','engine'])$(id).onclick=()=>start(id)
function settingsChanged(){
  loaded=null;marked=null;$('bookmark').disabled=true;$('load').value=''
  releaseCurrent();reflectMode()
}
$('terrain-site').onchange=$('world').onchange=$('cloud').onchange=$('flora').onchange=$('meadow-workers').onchange=settingsChanged
function focusTitle(name,{focus=false}={}){
  selectedTitle=name
  for(const button of $('title-launch').querySelectorAll('[data-title]')){
    const selected=button.dataset.title===name
    button.dataset.selected=String(selected)
    if(selected&&focus)button.focus({preventScroll:true})
  }
}
function chooseTitle(name){
  if(operation||screen!=='title')return
  focusTitle(name)
  if(name==='settings'){
    styleRows(settingsRows,settingsRows[0]);pickPage('home');state('welcome')
    return
  }
  if(name==='thermals'||name==='coast'){
    if(name==='coast'&&!expanded())$('world').value='rocky'
    $('terrain-site').value=name==='thermals'?'thermal':rock()?'rock':'ridge'
    $('launch-mode').value='air'
    settingsChanged()
  }
  return start('free')
}
for(const button of $('title-launch').querySelectorAll('[data-title]')){
  const name=button.dataset.title
  button.onclick=()=>chooseTitle(name)
  button.onfocus=()=>focusTitle(name)
  button.onpointerenter=e=>{if(e.pointerType==='mouse')focusTitle(name)}
}
$('title-prompt').onclick=()=>chooseTitle(selectedTitle)
function returnToTitle(){
  if(operation||(screen!=='welcome'&&screen!=='review'))return
  focusTitle('free');state('title')
}
function exitDesk(){
  const target=deskEscape(screen,menuPage,operation)
  if(target==='title'){
    returnToTitle();return true
  }
  if(target==='pause-home'){
    pickPage('home',{focus:true});return true
  }
  if(target==='desk-home'){
    pickPage('home',{focus:true});return true
  }
  return false
}
$('back-title').onclick=exitDesk
$('bench-from-pause').onclick=()=>{
  if(operation?.gate&&screen==='paused'){
    operation.menuAfter='benchmark'
    operation.controller.abort(new DOMException('Flight ended for benchmark setup','AbortError'))
  }
}
$('system').onchange=()=>{if(operation)pendingMode=$('system').value;else current?.setRenderLane($('system').value)}
$('stop').onclick=()=>operation?.controller.abort(new DOMException('User stopped','AbortError'))
function resume(){
  const job=operation
  if(!job?.input||!job.gate.paused)return
  job.input.resume();state('flight',{focus:!document.hidden})
}
$('resume').onclick=resume
function cancelTimed(){
  operation?.controller.abort(new DOMException('Benchmark stopped. Partial timing discarded.','AbortError'))
}
$('hud-menu').onclick=()=>{if(operation?.timed)cancelTimed();else operation?.input?.pause()}
$('hud-tech').onclick=toggleTelemetry
const updateTitleMotion=()=>title.setAnimation(canAnimateTitle())
reducedMotion.addEventListener('change',updateTitleMotion)
document.addEventListener('visibilitychange',()=>{
  updateTitleMotion()
  const job=operation
  if(job?.visibility)job.visibility()
  else job?.gate?.setHidden(document.hidden)
})
addEventListener('keydown',e=>{
  if(e.repeat)return
  if(screen==='title'){
    const action=titleKey(e,selectedTitle)
    if(action){
      e.preventDefault()
      if(action.select)focusTitle(action.select,{focus:true})
      else chooseTitle(action.launch)
    }
    return
  }
  const job=operation
  if((e.code==='KeyH'||e.key?.toLowerCase()==='h')&&job?.input&&!(e.ctrlKey||e.altKey||e.metaKey)&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){
    e.preventDefault();toggleTelemetry();return
  }
  if(e.key!=='Escape')return
  if(exitDesk()){e.preventDefault();return}
  if(job?.timed){e.preventDefault();cancelTimed();return}
  if(job?.input)job.input.key(e)
  else if(job?.gate){e.preventDefault();job.gate.pause();status('Loading continues. Flight will wait for Resume.')}
})
$('load').onchange=async()=>{
  try{
    const file=$('load').files[0]
    if(!file){loaded=null;if(expanded())$('replay').disabled=true;return}
    if(file.size>24*1024*1024)throw Error('This flight export is too large')
    const raw=JSON.parse(await file.text())
    loaded=validateTape(raw.recording??raw,tapeDomain(raw.recording??raw,selectedDomain()));$('replay').disabled=false
    const span=selectBookmark(raw,loaded);marked=span?{tape:loaded,span}:null
    $('bookmark').disabled=!marked
    $('replay').textContent='Replay loaded flight'
    status('Loaded '+(loaded.ticks/SIM_HZ).toFixed(1)+' s of actual controls; Replay uses the selected renderer.')
  }catch(e){loaded=null;if(expanded())$('replay').disabled=true;status(e.message)}
}
$('save').onclick=()=>{
  if(!report)return
  downloadJSON(report,report.kind==='cloudsurf-integrated-ridge-performance/1'?'cloudsurf-ridge-performance.json':
    report.kind==='cloudsurf-rocky-performance/1'?'cloudsurf-rocky-performance.json':
    report.kind==='cloudsurf-ridge-coast-performance/1'?'cloudsurf-ridge-coast-performance.json':
    report.kind==='resident-expanded-visual-review/1'?'residen3d-coast-visual-review.json':'residen3d-wingsuit-evidence.json')
}


reflectMode()
const requestedPage=value.get('menu')==='settings'?'home':value.get('menu')
const firstPage=requestedPage==='home'||pages.includes(requestedPage)?requestedPage:null
pickPage(firstPage??'home')
state(firstPage?'welcome':'title',{focus:false})
if(firstPage)warmTitle()
