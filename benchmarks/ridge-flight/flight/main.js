import {nativeBackend} from '../native.js'
import {createResidentGraph} from '../graph/bridge.mjs'
import {width,height} from '../route.js'
import {createPilot,projectAim,MAX_TICKS,DT,SIM_HZ,SURF_PROFILE} from './controller.mjs'
import {createRecorder,replayer,validateTape,selectBookmark} from './tape.mjs'
import {frameTrace} from './trace.mjs'
import {liveControls} from './live-input.mjs'
import {buildFlightPath,pairedFlight,paint} from './paired.mjs'
import authored from './ridge-flight-controls.json'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'

const $=id=>document.getElementById(id)
let operation=null,current=null,report=null,loaded=null,marked=null,pendingMode=null,clearPictures=null
const status=message=>{$('status').textContent=message}
const buttons=['free','replay','pair','load','world','cloud','flora','review','engine','meadow-workers','terrain-site']
const originalRegion=createRegion()
let watershedRegion=null,rockyRegion=null
const rock=()=>$('world').value==='rocky'
const watershed=()=>rock()||$('world').value==='watershed'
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
const expanded=()=>$('world').value!=='ridge'
const value=new URLSearchParams(location.search),rangeFlag=value.get('showcase')==='1',threeFlag=value.get('three')==='1'
$('world').value=rangeFlag?(value.get('terrain')==='original'?'range':value.get('terrain')==='rocky'?'rocky':'watershed'):'ridge'
if(rock())$('terrain-site').value='rock'
if(['ridge','lake','road','thermal'].includes(value.get('site')))$('terrain-site').value=value.get('site')
if(rangeFlag&&value.get('flora')!=='0')$('flora').value='on'
function reflectMode(){
  $('pair').disabled=expanded();$('replay').disabled=expanded()&&!loaded
  $('review').hidden=!expanded()
  $('engine').hidden=!expanded()||!threeFlag
  $('cloud-options').hidden=$('flora-options').hidden=!expanded()
  $('worker-options').hidden=!expanded()||!flora()
  $('terrain-stations').hidden=!expanded()
  for(const id of ['lake','road']){const e=$('terrain-site').querySelector('[value='+id+']');e.hidden=e.disabled=!watershed()}
  const rockOption=$('terrain-site').querySelector('[value=rock]');rockOption.hidden=rockOption.disabled=!rock()
  if((!watershed()&&['lake','road'].includes($('terrain-site').value))||(!rock()&&$('terrain-site').value==='rock'))$('terrain-site').value='ridge'
  $('system').options[0].textContent=expanded()?'JS frame graph':'Original Ridge JS'
  $('pair').title=expanded()?'Expanded terrain does not qualify for performance timing yet.':''
  if(expanded())status((rock()?'Rock relief terrain · same watershed structure':watershed()?'Watershed terrain · choose a launch station':'Original 20 km coast')+' · Free Flight or Compare coast visuals (untimed)'+(__RESIDENT_FFT__?' · native FFT':' · reference water'))
}
reflectMode()
async function wasm(){
  const response=await fetch(new URL('../graph/graph.wasm',import.meta.url));if(!response.ok)throw Error('Missing Resident frame graph')
  return await response.arrayBuffer()
}
function canvas(){
  const c=document.createElement('canvas');c.width=width;c.height=height;c.tabIndex=0
  $('viewport').replaceChildren(c);return c
}
async function scene(view,signal){
  current?.dispose();current=null
  const graph=await createResidentGraph(await wasm())
  if(expanded()){
    status('Preparing the 20 × 20 km coastal terrain…')
    const {expandedBackend}=await import('../showcase/native.mjs')
    current=await expandedBackend(view,{residentGraph:graph,region:region(),site:terrainSite(),cloudPreset:cloudPreset(),flora:flora(),workerCount:meadowWorkers(),heat:true,signal,onProgress:status})
  }else{
    status('Preparing the full authored Ridge')
    current=await nativeBackend(view,{residentGraph:graph})
  }
  current.setRenderLane($('system').value)
  return current
}
async function runLive(signal,record,span=null){
  const view=canvas(),backend=await scene(view,signal)
  await backend.prepareFlight?.()
  const trace=frameTrace(),replay=record?replayer(record,backend.heightAt,backend.domain):null
  const pilot=replay?.pilot??createPilot({heightAt:backend.heightAt,domain:backend.domain,...(backend.domain?.convective?{profile:SURF_PROFILE}:null)})
  const recorder=replay?null:createRecorder({start:pilot.start,environment:pilot.environment,domain:backend.domain,profile:pilot.profile})
  const marker=document.createElement('i');marker.className='flight-aim';marker.hidden=true
  marker.setAttribute('aria-hidden','true');$('viewport').append(marker)
  const controls=record?null:liveControls(view)
  const heatReadout=document.createElement('aside');heatReadout.className='heat-readout';heatReadout.hidden=true
  const legend=document.createElement('small'),heatValue=document.createElement('strong')
  legend.textContent='4 red · 14 orange · 28 amber · 43 yellow · 55+ white (m/s)'
  heatReadout.append(heatValue,legend);$('viewport').append(heatReadout)
  const limit=span?.toTick??record?.ticks??MAX_TICKS
  if(span)replay.advance(span.fromTick)
  let debt=0,last=null,renderer=$('system').value,frames=0
  view.focus();pendingMode=null
  if(span)trace.discontinuity('bookmark start: previous controller inputs replayed; fresh GPU history',pilot.tick)
  try{
    while(pilot.tick<limit){
      const timestamp=await paint(signal)
      if(pendingMode&&pendingMode!==renderer){renderer=pendingMode;backend.setRenderLane(renderer);trace.discontinuity('renderer switch',pilot.tick)}
      pendingMode=null
      if(last!==null)debt+=(timestamp-last)/1000
      last=timestamp
      // No tick is silently dropped. A busy loop can catch up in bounded
      // bursts; recorded controls and physics ticks remain complete.
      const step=Math.min(12,Math.floor(debt/DT),limit-pilot.tick)
      debt-=step*DT
      if(replay)replay.advance(pilot.tick+step)
      else for(let i=0;i<step;i++){
        const input=controls.packet();pilot.step(input);recorder.record(input)
      }
      const pose=pilot.pose(),clock=pilot.environment.skyStart+pilot.tick/SIM_HZ
      const heatWind=controls?.heat&&pilot.profile===SURF_PROFILE?pilot.wind:undefined
      const render=await backend.frame(pose,clock,{worldTick:pilot.tick,heatWind,...(backend.interactiveSupported?{interactive:true}:{})})
      heatReadout.hidden=!heatWind
      if(heatWind){
        const wind=heatWind.vertical(...pose.slice(0,3))
        heatValue.textContent='THERMAL VISION  /  '+wind.toFixed(1)+' m/s here'+(render?.heat?.refilling?' · mapping nearby air':'')
      }
      const {submitted=true,backpressure=false,cpuEncodeMs=null}=render??{}
      const state=pilot.snapshot(),aim=state.rightLook?null:projectAim(pose,state.aimYaw,state.aimPitch)
      marker.hidden=!aim
      if(aim){marker.style.left=aim.x*100+'%';marker.style.top=aim.y*100+'%';marker.classList.toggle('at-edge',aim.edge)}
      trace.record(timestamp,{tick:state.tick,position:state.position,renderer,submitted,backpressure,cpuEncodeMs,gpuMs:null,
        solver:{water:pilot.environment.water,skySeconds:clock,showcase:Boolean(backend.domain),stream:render?.stream??null,flora:render?.flora??null,grass:render?.grass??null,lighting:render?.lighting??null,meadowPreparation:render?.grassPreparation??null,ocean:render?.water??null,thermalVision:render?.heat??null}})
      if(frames++%20===0)status((span?'Fresh-history bookmark':record?'Replay':'Free Flight')+' · '+renderer+' · '+state.seconds.toFixed(1)+'s · '+state.position[1].toFixed(1)+' m · '+(state.airSpeed*3.6).toFixed(0)+' km/h air · boost '+Math.round(state.fuel*100)+'%'+(state.rightLook?' · freelook':'')+' · '+trace.lateCount+' markers'+(render?.stream?' · '+render.stream.active+' terrain cells':'')+(render?.flora?' · '+render.flora.impostors.toLocaleString()+' impostors · '+render.flora.staticDraws+' static foliage batches':'')+(backend.interactiveSupported?'':' · software rendering, no timing qualification'))
    }
  }catch(e){if(e.name!=='AbortError')throw e;trace.discontinuity('user stop or tab hidden',pilot.tick)}
  finally{
    controls?.dispose();marker.remove();heatReadout.remove()
    const saved=record??recorder.export()
    if(saved.ticks>0){
      report={kind:'resident-wingsuit-review/1',scope:record?'Input replay diagnostics':'Live input diagnostics',recording:saved,
        bookmarkReplay:span,playbackThroughTick:pilot.tick,final:pilot.snapshot(),environment:saved.environment,clouds:backend.clouds??null,ocean:backend.ocean??null,adapter:backend.adapter,browser:navigator.userAgent,
        diagnostics:trace.export(pilot.tick)}
      const found=selectBookmark(report,saved)
      if(found)marked={tape:saved,span:found}
      status((record?'Replay':'Free Flight')+' stopped at '+pilot.tick+' ticks · '+trace.lateCount+' late / backpressure markers · evidence ready')
    }
  }
}
async function start(kind){
  if(operation)return
  if(kind==='bookmark'&&!marked)return
  if(expanded()&&(kind==='pair'||kind==='replay'&&!loaded)||!expanded()&&['review','engine'].includes(kind))return
  const job=new AbortController();operation=job;buttons.forEach(id=>$(id).disabled=true);$('bookmark').disabled=true
  $('stop').disabled=false;$('system').disabled=kind==='pair'||['review','engine'].includes(kind);$('save').disabled=true
  report=null
  clearPictures?.();clearPictures=null;$('comparison').hidden=true;$('comparison').replaceChildren()
  try{
    if(kind==='review'||kind==='engine'){
      current?.dispose();current=null
      const {reviewExpanded,displayReview}=await import('../showcase/review.mjs')
      const output=await reviewExpanded({canvas,region:region(),site:terrainSite(),cloudPreset:cloudPreset(),flora:flora(),workerCount:meadowWorkers(),fft:__RESIDENT_FFT__,
        signal:job.signal,progress:status,engineProof:kind==='engine'})
      report=output.receipt
      $('comparison').hidden=false
      clearPictures=displayReview(output,$('comparison'))
      status(report.proof.passed?'Both frame graphs matched the coast captures. Save the untimed receipt.':
        'Comparison complete with differences: '+report.proof.failures.slice(0,3).join('; '))
    }else if(kind==='pair'){
      const probe=await scene(canvas())
      const path=buildFlightPath(loaded??authored,probe.heightAt)
      probe.dispose();current=null
      report=await pairedFlight({path,official:loaded===null,canvas,signal:job.signal,progress:status})
      status(report.decision.eligible?'Qualified flight A/B complete. Save the evidence.':report.proof.passed?'Recorded poses matched. No qualified timing for this mode.':'Parity failed. No timing claim. Save the evidence.')
    }else if(kind==='bookmark')await runLive(job.signal,marked.tape,marked.span)
    else await runLive(job.signal,kind==='replay'?(loaded??authored):null)
  }catch(error){
    status(error.name==='AbortError'?'Stopped':error.message)
    if(error.name!=='AbortError')console.error(error)
    current?.dispose();current=null
  }finally{
    operation=null;buttons.forEach(id=>$(id).disabled=false);$('pair').disabled=expanded();$('replay').disabled=expanded()&&!loaded;$('system').disabled=false;$('stop').disabled=true;$('save').disabled=!report;$('bookmark').disabled=!marked
  }
}
for(const id of ['free','replay','pair','bookmark','review','engine'])$(id).onclick=()=>start(id)
$('terrain-site').onchange=$('world').onchange=$('cloud').onchange=$('flora').onchange=$('meadow-workers').onchange=()=>{loaded=null;marked=null;$('bookmark').disabled=true;$('load').value='';current?.dispose();current=null;reflectMode();if(!expanded())status('Original Ridge ready.')}
$('system').onchange=()=>{if(operation)pendingMode=$('system').value;else current?.setRenderLane($('system').value)}
$('stop').onclick=()=>operation?.abort('User stopped')
document.addEventListener('visibilitychange',()=>{if(document.hidden)operation?.abort('Tab hidden')})
$('load').onchange=async()=>{
  try{
    const file=$('load').files[0]
    if(!file){loaded=null;if(expanded())$('replay').disabled=true;return}
    if(file.size>24*1024*1024)throw Error('This flight export is too large')
    const raw=JSON.parse(await file.text())
    loaded=validateTape(raw.recording??raw,expanded()?rangeDomain():undefined);$('replay').disabled=false
    const span=selectBookmark(raw,loaded);marked=span?{tape:loaded,span}:null
    $('bookmark').disabled=!marked
    status('Loaded '+(loaded.ticks/SIM_HZ).toFixed(1)+' s of actual controls; Replay uses the selected renderer.')
  }catch(e){loaded=null;if(expanded())$('replay').disabled=true;status(e.message)}
}
$('save').onclick=()=>{
  if(!report)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(report)+'\n'],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=report.kind==='resident-expanded-visual-review/1'?'resident-coast-visual-review.json':'resident-wingsuit-evidence.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
