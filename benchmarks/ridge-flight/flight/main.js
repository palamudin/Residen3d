import {nativeBackend} from '../native.js'
import {createResidentGraph} from '../graph/bridge.mjs'
import {width,height} from '../route.js'
import {createPilot,projectAim,MAX_TICKS,SIM_HZ,PITCH_PROFILE,thermalProfile} from './controller.mjs'
import {createRecorder,replayer,validateTape,selectBookmark} from './tape.mjs'
import {pitchPreference,savePitchPreference} from './pitch-mode.mjs'
import {jetpackInstrument} from './jetpack-instrument.mjs'
import {frameTrace} from './trace.mjs'
import {liveControls} from './live-input.mjs'
import {buildFlightPath,pairedFlight} from './paired.mjs'
import {prepareLive} from './load-tasks.mjs'
import {flightGate,pauseControls,coveredAim} from './session.mjs'
import authored from './ridge-flight-controls.json'
import {createRegion} from '../showcase/region.mjs'
import {cloudDiagnostics} from '../showcase/cloud-march.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'

const $=id=>document.getElementById(id)
let operation=null,current=null,report=null,loaded=null,marked=null,pendingMode=null,clearPictures=null
let selectedPitch=pitchPreference()
let screen='welcome',menuPage='flight',showTelemetry=false,telemetryRows=null
const status=message=>{$('status').textContent=message}
const buttons=['free','replay','pair','load','world','cloud','flora','review','engine','meadow-workers','terrain-site','launch-mode']
const originalRegion=createRegion()
let watershedRegion=null,rockyRegion=null
const rock=()=>$('world').value==='rocky'
const watershed=()=>rock()||$('world').value==='watershed'
const expanded=()=>$('world').value!=='ridge'
const region=()=>rock()?(rockyRegion??=createRegion(undefined,'rocky')):watershed()?(watershedRegion??=createRegion(undefined,'watershed')):originalRegion
const terrainSite=()=>{
  const site=$('terrain-site').value
  if(site==='thermal'&&expanded())return site
  return watershed()&&(site!=='rock'||rock())?site:'ridge'
}
const cloudPreset=()=>Number($('cloud').value)
const flora=()=>$('flora').value==='on'
const meadowWorkers=()=>Number($('meadow-workers').value)
const rangeDomain=()=>flightDomain(region(),cloudPreset(),flora(),__RESIDENT_FFT__,terrainSite())
const value=new URLSearchParams(location.search),rangeFlag=value.get('showcase')==='1',threeFlag=value.get('three')==='1'
$('world').value=rangeFlag?(value.get('terrain')==='original'?'range':value.get('terrain')==='rocky'?'rocky':'watershed'):'ridge'
if(rock())$('terrain-site').value='rock'
if(['ridge','lake','road','thermal'].includes(value.get('site')))$('terrain-site').value=value.get('site')
if(rangeFlag&&value.get('start')==='ground')$('launch-mode').value='ground'
if(rangeFlag&&value.get('flora')!=='0')$('flora').value='on'
const cloudOpts=cloudDiagnostics(value),cloudQA=Object.values(cloudOpts).some(Boolean)?cloudOpts:null
const pages=['flight','benchmark','tech']
const dialog=$('flight-menu')
$('pitch-mode').value=selectedPitch
$('pitch-mode').onchange=()=>{selectedPitch=savePitchPreference($('pitch-mode').value)}
const pickPage=page=>{
  if(!pages.includes(page))return
  menuPage=page
  for(const p of pages)$('pane-'+p).hidden=p!==page||screen==='loading'
  for(const b of $('menu-nav').querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===page))
}
function state(next,{focus=true}={}){
  screen=next
  dialog.dataset.state=next
  const loading=next==='loading',paused=next==='paused',flying=next==='flight'
  $('menu-lead').textContent=loading?'Preparing the airspace.':paused?'Flight paused.':next==='review'?'Matched render inspection.':'Take the ridge. Find the lift.'
  $('menu-nav').hidden=loading
  $('pair-route').textContent=paused?'Leave flight for the Ridge benchmark':'Open Ridge benchmark'
  $('flight-actions').hidden=!loading&&!paused
  $('resume').hidden=!paused
  $('stop').textContent=loading?'Cancel':paused?'End flight':'Stop'
  $('setup').hidden=paused
  $('journeys').hidden=paused
  $('load').parentElement.hidden=paused
  $('flight-hud').hidden=!flying
  syncTelemetry()
  pickPage(menuPage)
  if(flying){
    if(dialog.open)dialog.close()
    if(focus)$('render-surface').querySelector('canvas')?.focus({preventScroll:true})
  }else{
    if(!dialog.open)dialog.showModal()
    if(focus){
      if(paused)$('resume').focus({preventScroll:true})
      else if(loading)$('stop').focus({preventScroll:true})
    }
  }
}
function reflectMode({keepStatus=false}={}){
  const coast=expanded()
  $('pair').hidden=coast;$('pair').disabled=coast||Boolean(operation)
  $('pair-route').hidden=!coast
  $('replay').disabled=Boolean(operation)||(coast&&!loaded)
  $('replay').textContent=loaded?'Replay loaded flight':'Replay the 93 s flight'
  $('review').hidden=!coast
  $('engine').hidden=!coast||!threeFlag
  $('cloud-options').hidden=$('flora-options').hidden=!coast
  $('worker-options').hidden=!coast||!flora()
  $('terrain-stations').hidden=!coast
  $('launch-options').hidden=$('pitch-options').hidden=!coast
  for(const id of ['lake','road']){const e=$('terrain-site').querySelector('[value='+id+']');e.hidden=e.disabled=!watershed()}
  const rockOption=$('terrain-site').querySelector('[value=rock]');rockOption.hidden=rockOption.disabled=!rock()
  if((!watershed()&&['lake','road'].includes($('terrain-site').value))||(!rock()&&$('terrain-site').value==='rock'))$('terrain-site').value='ridge'
  $('system').options[0].textContent=coast?'JS frame graph':'Original Ridge JS'
  if(!keepStatus)status(coast?
    (rock()?'Rock relief':watershed()?'Coastal watershed':'Original 20 km coast')+' · '+(__RESIDENT_FFT__?'Native FFT water':'Reference water'):
    'Untouched Ridge assets · Native WebGPU')
}
function syncTelemetry(){
  $('telemetry').hidden=!(showTelemetry&&screen==='flight'&&telemetryRows)
  $('hud-tech').setAttribute('aria-expanded',String(showTelemetry))
}
function toggleTelemetry(){
  showTelemetry=!showTelemetry
  syncTelemetry()
}
const num=x=>Number.isFinite(x)?x.toLocaleString():null
const ms=x=>Number.isFinite(x)?x.toFixed(2)+' ms':'—'
function renderTelemetry({renderer,backend,view,draw,interval}){
  const device=backend.adapter??{},mode=device.isFallbackAdapter===false?'Hardware WebGPU':device.isFallbackAdapter?'Fallback adapter':'Adapter not reported'
  const flora=draw?.flora,grass=draw?.grass,stream=draw?.stream,water=draw?.water
  const name=(device.description||[device.vendor,device.architecture].filter(Boolean).join(' ')).trim()
  const known=[['Frame graph',renderer==='resident'?'Resident C/Wasm':'JavaScript'],['Adapter',name?mode+' · '+name:mode],
    ['Render extent',view.width+' × '+view.height+' internal pixels'],['Browser interval',ms(interval)],['CPU preparation/encode',ms(draw?.cpuEncodeMs)],
    ['GPU duration','Not measured in Free Flight'],['Queue',draw?.backpressure?'Backpressure · frame not submitted':draw?.submitted===false?'Not submitted':'Latest frame submitted'],
    ['Terrain',stream?(num(stream.active)+' visible cells · '+num(stream.triangles)+' triangles'):'Authored Ridge'],
    ['Foliage',flora?num(flora.impostors)+' impostors · '+num(flora.staticDraws)+' batches':'No separate foliage counter'],
    ['Meadow',grass?num(grass.primaryBlades)+' blades · '+grass.workers+' workers':'No separate meadow counter'],
    ['Clouds',backend.clouds?backend.clouds.preset+' · '+backend.clouds.screen?.join(' × ')+' · '+backend.clouds.integration+(backend.clouds.skyHistory?'':' · current sky'):'Authored Ridge'],
    ['Water',water?'FFT · world tick '+water.tick:backend.ocean?.name??'Reference water']]
  const nodes=[]
  for(const [label,data] of known){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=data;nodes.push(dt,dd)}
  $('data-values').replaceChildren(...nodes)
  telemetryRows=known;syncTelemetry()
}
reflectMode()
pickPage(value.get('menu')??'flight')
state('welcome')
dialog.addEventListener('cancel',e=>e.preventDefault())
for(const b of $('menu-nav').querySelectorAll('[data-page]'))b.addEventListener('click',()=>pickPage(b.dataset.page))
async function wasm(signal){
  const response=await fetch(new URL('../graph/graph.wasm',import.meta.url),{signal});if(!response.ok)throw Error('Missing Resident frame graph')
  return await response.arrayBuffer()
}
function canvas(){
  const c=document.createElement('canvas');c.width=width;c.height=height;c.tabIndex=0;c.setAttribute('aria-label','Cloudsurf rendered flight; Escape opens menu')
  $('render-surface').replaceChildren(c);return c
}
async function scene(view,signal){
  current?.dispose();current=null
  const graph=await createResidentGraph(await wasm(signal))
  if(expanded()){
    status('Preparing the 20 × 20 km coastal terrain…')
    const {expandedBackend}=await import('../showcase/native.mjs')
    current=await expandedBackend(view,{residentGraph:graph,region:region(),site:terrainSite(),cloudPreset:cloudPreset(),cloudQA,flora:flora(),workerCount:meadowWorkers(),heat:true,signal,onProgress:status})
  }else{
    status('Preparing the full authored Ridge…')
    current=await nativeBackend(view,{residentGraph:graph})
  }
  signal?.throwIfAborted()
  current.setRenderLane($('system').value)
  return current
}
async function runLive(job,record,span=null){
  const signal=job.controller.signal,view=canvas(),gate=job.gate
  const {backend,pilot,replay,opening}=await prepareLive(()=>scene(view,signal),backend=>{
    const replay=record?replayer(record,backend.heightAt,backend.domain):null
    const coast=Boolean(backend.domain?.convective),useGround=coast&&$('launch-mode').value==='ground'
    const pad=useGround?region().watershed?.pads[0]:null
    const x=pad?.x??2200,z=pad?.z??1540
    const start=useGround?{...backend.domain.start,x,z,y:backend.heightAt(x,z)+backend.domain.environment.groundClearance,yaw:.1,pitch:0,bank:0,speed:0}:undefined
    const pilot=replay?.pilot??createPilot({heightAt:backend.heightAt,domain:backend.domain,start,...(coast?{profile:PITCH_PROFILE}:null)})
    if(span)replay.advance(span.fromTick)
    return {replay,pilot}
  },signal,status)
  const trace=frameTrace(),recorder=replay?null:createRecorder({start:pilot.start,environment:pilot.environment,domain:backend.domain,profile:pilot.profile})
  const marker=document.createElement('i');marker.className='flight-aim';marker.hidden=true
  marker.setAttribute('aria-hidden','true');$('render-surface').append(marker)
  const controls=record?null:liveControls(view,{profile:pilot.profile,pitchMode:()=>selectedPitch})
  const heatReadout=document.createElement('aside');heatReadout.className='heat-readout';heatReadout.hidden=true
  const legend=document.createElement('small'),heatValue=document.createElement('strong')
  legend.textContent='4 red · 14 orange · 28 amber · 43 yellow · 55+ white (m/s)'
  heatReadout.append(heatValue,legend);$('render-surface').append(heatReadout)
  const limit=span?.toTick??record?.ticks??MAX_TICKS
  const unlock=pauseControls({gate,document,canvas:view,controls,onPause(){
    trace.discontinuity('manual pause',pilot.tick);prevPaint=null
    heatReadout.hidden=true;marker.hidden=true;status('Simulation held at '+(pilot.tick/SIM_HZ).toFixed(2)+' s.')
    pickPage('flight');state('paused')
  }})
  const lockChange=()=>unlock.pointer()
  document.addEventListener('pointerlockchange',lockChange)
  let renderer=$('system').value,frames=0,prevPaint=null
  job.input=unlock
  job.visibility=()=>{
    unlock.visibility();prevPaint=null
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
  if(gate.paused){status('Loaded · waiting for Resume.');state('paused')}else state('flight',{focus:!document.hidden})
  try{
    while(pilot.tick<limit){
      const frame=await gate.next(signal)
      if(!gate.permit(frame.version))continue
      if(pendingMode&&pendingMode!==renderer){renderer=pendingMode;backend.setRenderLane(renderer);trace.discontinuity('renderer switch',pilot.tick);prevPaint=null}
      pendingMode=null
      const step=gate.ticks(frame,limit-pilot.tick)
      if(replay)replay.advance(pilot.tick+step)
      else for(let i=0;i<step;i++){
        const input=controls.packet();pilot.step(input);recorder.record(input)
      }
      const pose=pilot.pose(),clock=pilot.environment.skyStart+pilot.tick/SIM_HZ
      const heatWind=controls?.heat&&thermalProfile(pilot.profile)?pilot.wind:undefined
      const render=await backend.frame(pose,clock,{worldTick:pilot.tick,heatWind,presentPermit:()=>gate.permit(frame.version),...(backend.interactiveSupported?{interactive:true}:{})})
      if(!gate.permit(frame.version)||signal.aborted)continue
      heatReadout.hidden=!heatWind
      if(heatWind){
        const wind=heatWind.vertical(...pose.slice(0,3))
        heatValue.textContent='THERMAL VISION  /  '+wind.toFixed(1)+' m/s here'+(render?.heat?.refilling?' · mapping nearby air':'')
      }
      const {submitted=true,backpressure=false,cpuEncodeMs=null}=render??{}
      const p=pilot.snapshot(),aim=p.rightLook||p.grounded?null:projectAim(pose,p.aimYaw,p.aimPitch,view.width/view.height)
      marker.hidden=!aim
      if(aim){const fit=coveredAim(aim,view.width,view.height,$('render-surface').clientWidth,$('render-surface').clientHeight)
        marker.style.left=fit.x*100+'%';marker.style.top=fit.y*100+'%';marker.classList.toggle('at-edge',fit.edge)}
      const interval=prevPaint===null?null:frame.timestamp-prevPaint
      prevPaint=frame.timestamp
      trace.record(frame.timestamp,{tick:p.tick,position:p.position,renderer,submitted,backpressure,cpuEncodeMs,gpuMs:null,
        solver:{water:pilot.environment.water,skySeconds:clock,showcase:Boolean(backend.domain),stream:render?.stream??null,flora:render?.flora??null,grass:render?.grass??null,lighting:render?.lighting??null,meadowPreparation:render?.grassPreparation??null,ocean:render?.water??null,thermalVision:render?.heat??null}})
      if(frames++%12===0){
        $('flight-mode').textContent=span?'BOOKMARK REPLAY':record?'INPUT REPLAY':p.grounded?'ON FOOT':'FREE FLIGHT'
        $('flight-meta').textContent=Math.round(p.position[1]).toLocaleString()+' m  /  '+(p.airSpeed*3.6).toFixed(0)+' km/h'+(p.grounded?' ground':' air')
        updateJetpack(p)
        if(showTelemetry||!telemetryRows)renderTelemetry({renderer,backend,view,draw:render,interval})
      }
    }
  }catch(e){if(e.name!=='AbortError')throw e;trace.discontinuity('user stop',pilot.tick)}
  finally{
    document.removeEventListener('pointerlockchange',lockChange)
    controls?.dispose();marker.remove();heatReadout.remove();job.input=null;job.visibility=null
    const saved=record??recorder.export()
    if(saved.ticks>0){
      report={kind:'resident-wingsuit-review/1',scope:record?'Input replay diagnostics':'Live input diagnostics',recording:saved,
        bookmarkReplay:span,opening,playbackThroughTick:pilot.tick,final:pilot.snapshot(),environment:saved.environment,clouds:backend.clouds??null,ocean:backend.ocean??null,adapter:backend.adapter,browser:navigator.userAgent,
        diagnostics:trace.export(pilot.tick)}
      const found=selectBookmark(report,saved)
      if(found)marked={tape:saved,span:found}
      status((record?'Replay':'Flight')+' ended at '+(pilot.tick/SIM_HZ).toFixed(1)+' s · '+trace.lateCount+' late / backpressure marks · evidence ready')
    }else status('Flight ended before the first simulation tick.')
  }
}
async function start(kind){
  if(operation)return
  if(kind==='bookmark'&&!marked)return
  if(expanded()&&(kind==='pair'||kind==='replay'&&!loaded)||!expanded()&&['review','engine'].includes(kind))return
  const isLive=['free','replay','bookmark'].includes(kind),controller=new AbortController()
  const job={kind,controller,gate:isLive?flightGate():null,input:null,visibility:null}
  operation=job;buttons.forEach(id=>$(id).disabled=true);$('bookmark').disabled=true
  $('stop').disabled=false;$('system').disabled=!isLive;$('save').disabled=true
  report=null;status(isLive?'Preparing launch assets…':'Preparing controlled rendering lanes…');state('loading')
  clearPictures?.();clearPictures=null;$('comparison').hidden=true;$('comparison').replaceChildren()
  try{
    if(kind==='review'||kind==='engine'){
      current?.dispose();current=null
      const {reviewExpanded,displayReview}=await import('../showcase/review.mjs')
      const output=await reviewExpanded({canvas,region:region(),site:terrainSite(),cloudPreset:cloudPreset(),flora:flora(),workerCount:meadowWorkers(),fft:__RESIDENT_FFT__,
        signal:controller.signal,progress:status,engineProof:kind==='engine'})
      report=output.receipt
      $('comparison').hidden=false;clearPictures=displayReview(output,$('comparison'))
      status(report.proof.passed?'Both frame graphs matched the coast captures. Save the untimed receipt.':
        'Comparison complete with differences: '+report.proof.failures.slice(0,3).join('; '))
    }else if(kind==='pair'){
      const probe=await scene(canvas(),controller.signal),path=buildFlightPath(loaded??authored,probe.heightAt)
      probe.dispose();current=null
      report=await pairedFlight({path,official:loaded===null,canvas,signal:controller.signal,progress:status})
      status(report.decision.eligible?'Qualified flight A/B complete. Save the evidence.':report.proof.passed?'Recorded poses matched. No qualified timing for this mode.':'Parity failed. No timing claim. Save the evidence.')
    }else if(kind==='bookmark')await runLive(job,marked.tape,marked.span)
    else await runLive(job,kind==='replay'?(loaded??authored):null)
  }catch(error){
    status(error.name==='AbortError'&&!/timed tab|timing discarded/i.test(error.message)?'Stopped.':error.message)
    if(error.name!=='AbortError')console.error(error)
    current?.dispose();current=null
  }finally{
    operation=null;buttons.forEach(id=>$(id).disabled=false);$('system').disabled=false;$('stop').disabled=true;$('save').disabled=!report;$('bookmark').disabled=!marked
    reflectMode({keepStatus:true});pickPage(isLive?'flight':'benchmark');state(!isLive&&report?'review':'welcome')
  }
}
for(const id of ['free','replay','pair','bookmark','review','engine'])$(id).onclick=()=>start(id)
$('terrain-site').onchange=$('world').onchange=$('cloud').onchange=$('flora').onchange=$('meadow-workers').onchange=()=>{loaded=null;marked=null;$('bookmark').disabled=true;$('load').value='';current?.dispose();current=null;reflectMode()}
$('system').onchange=()=>{if(operation)pendingMode=$('system').value;else current?.setRenderLane($('system').value)}
$('stop').onclick=()=>operation?.controller.abort(new DOMException('User stopped','AbortError'))
function resume(){
  const job=operation
  if(!job?.input||!job.gate.paused)return
  job.input.resume();state('flight',{focus:!document.hidden})
}
$('resume').onclick=resume
$('hud-menu').onclick=()=>operation?.input?.pause()
$('hud-tech').onclick=toggleTelemetry
document.addEventListener('visibilitychange',()=>{
  const job=operation
  if(job?.visibility)job.visibility()
  else job?.gate?.setHidden(document.hidden)
})
addEventListener('keydown',e=>{
  if(e.repeat)return
  const job=operation
  if((e.code==='KeyH'||e.key?.toLowerCase()==='h')&&job?.input&&!(e.ctrlKey||e.altKey||e.metaKey)&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){
    e.preventDefault();toggleTelemetry();return
  }
  if(e.key!=='Escape')return
  if(job?.input)job.input.key(e)
  else if(job?.gate){e.preventDefault();job.gate.pause();status('Loading continues. Flight will wait for Resume.')}
})
$('load').onchange=async()=>{
  try{
    const file=$('load').files[0]
    if(!file){loaded=null;if(expanded())$('replay').disabled=true;return}
    if(file.size>24*1024*1024)throw Error('This flight export is too large')
    const raw=JSON.parse(await file.text())
    loaded=validateTape(raw.recording??raw,expanded()?rangeDomain():undefined);$('replay').disabled=false
    const span=selectBookmark(raw,loaded);marked=span?{tape:loaded,span}:null
    $('bookmark').disabled=!marked
    $('replay').textContent='Replay loaded flight'
    status('Loaded '+(loaded.ticks/SIM_HZ).toFixed(1)+' s of actual controls; Replay uses the selected renderer.')
  }catch(e){loaded=null;if(expanded())$('replay').disabled=true;status(e.message)}
}
$('save').onclick=()=>{
  if(!report)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(report)+'\n'],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=report.kind==='resident-expanded-visual-review/1'?'resident-coast-visual-review.json':'resident-wingsuit-evidence.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
