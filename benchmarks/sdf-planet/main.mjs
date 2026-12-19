import {tour,fly,RADIUS,DURATION,SHOTS} from './camera.mjs'
import {adaptiveAltitude,createRenderer,usesCheckerboard,valleyWeight} from './gpu.mjs'
import {runSurvey} from './bench.mjs'

const $=id=>document.getElementById(id)
const world=$('world'),held=new Set(),labels=['Basalt valley','The arch','High country','Planetary limb','Low orbit','Return to the valley']
const pad=n=>String(n).padStart(2,'0')
const query=new URLSearchParams(location.search)
if(['adaptive','checker'].includes(query.get('pixels')))$('pixels').value=query.get('pixels')
if(query.get('view')==='decisions')$('debug').value='5'
let pixelsReady=false,loadingPixels=false,pixelError=''
let time=SHOTS.find(s=>s.name.toLowerCase()===query.get('shot')?.toLowerCase())?.time??0
let camera=tour(time),free=false,playing=false,dirty=true,frame=0,previous=0,pointer=null
let renderer,controller,result,fatal=false,stamp=-1

function fail(e){
  fatal=true
  controller?.abort()
  document.querySelector('dialog[open]')?.close()
  $('notice').textContent=e.message||String(e)
  $('notice').hidden=false
  $('hud').inert=true
}
function config(){
  return {quality:+$('quality').value,debug:+$('debug').value,seed:17,detail:+$('detail').value,
    rocks:$('rocks').checked,snow:+$('snow').value,shadows:$('shadows').checked,fast:$('fast').checked,
    reuse:$('reuse').checked,pixels:pixelsReady?$('pixels').value:'full'}
}
async function prepareSampling(){
  if(!renderer||pixelsReady||loadingPixels||$('pixels').value==='full')return
  loadingPixels=$('run').disabled=$('save').disabled=true
  try{
    await renderer.preparePixels()
    pixelsReady=true
  }catch(e){
    pixelError='Checkerboard unavailable. '+e.message
    $('pixels').value='full'
    $('pixels').disabled=true
  }finally{
    loadingPixels=$('run').disabled=$('save').disabled=false
    dirty=true
  }
}
function resize(){
  if(controller)return
  const h=+$('res').value
  const factor=Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight)
  world.width=h?Math.round(h*16/9):Math.max(1,Math.round(innerWidth*factor))
  world.height=h||Math.max(1,Math.round(innerHeight*factor))
  dirty=true
}
function setPlay(value){
  playing=value
  $('symbol').setAttribute('d',value?'M6 5h4v14H6zM14 5h4v14h-4z':'M7 4 20 12 7 20Z')
  $('play').setAttribute('aria-label',value?'Pause flight':'Play flight')
  previous=0
  if(value)free=false
}
function jump(t){
  setPlay(false)
  free=false
  time=t%DURATION
  camera=tour(time)
  dirty=true
}
const index=()=>SHOTS.findLastIndex(s=>time>=s.time)
const buttons=SHOTS.map((s,i)=>{
  const btn=document.createElement('button')
  btn.textContent=s.name
  btn.title=labels[i]
  btn.onclick=()=>jump(s.time)
  $('shots').append(btn)
  return btn
})
function hud(){
  const work=renderer.pixelStats()
  $('legend').hidden=$('debug').value!=='5'
  $('classes').hidden=!work
  $('fullLabel').hidden=!!work
  if($('settings').open){
    const {pixels,debug}=config()
    const active=work?'Checkerboard · '+(work.bytes/1048576).toFixed(1)+' MiB active.':
      usesCheckerboard({pixels,debug,camera})?'Full trace · GPU limits exceeded.':'Full trace.'
    const policy=pixels==='adaptive'?' Adaptive uses checkerboard at '+adaptiveAltitude+' m and above.':
      pixels==='checker'?' Reuses similar colors at all altitudes.':''
    $('pixelStatus').textContent=pixelError||(loadingPixels?'Preparing GPU pipelines…':active+policy)
    const stats=renderer.cacheStats()
    const mode=!$('reuse').checked?'Direct evaluation':valleyWeight(camera.eye)?'Valley map':'Outside the valley'
    $('mapStatus').textContent=mode+' · '+
      stats.bytes/1048576+' MiB allocated · '+stats.builds+(stats.builds===1?' build':' builds')+
      ($('debug').value==='4'?' · Green shows cached surface samples.':'')
  }
  const [x,y,z]=camera.eye,h=Math.hypot(x,y+RADIUS,z)-RADIUS
  const i=index()
  $('alt').textContent=h>1000?(h/1000).toFixed(1)+' km':h.toFixed(1)+' m'
  $('place').textContent=free?'Free flight':labels[i]
  $('number').textContent=free?'Manual':pad(i+1)+' / '+pad(SHOTS.length)
  buttons.forEach((b,j)=>{if(!free&&j===i)b.setAttribute('aria-current','true')
    else b.removeAttribute('aria-current')})
  $('elapsed').textContent='00:'+pad(Math.floor(time))
  $('time').value=time
  $('time').style.setProperty('--pct',time/DURATION*100+'%')
}
function travel(dt,options){
  if(playing)setPlay(false)
  free=true
  camera=fly(camera,dt,options)
  dirty=true
}
function tick(now){
  if(fatal)return
  const dt=previous?Math.min(.1,(now-previous)*.001):0
  previous=now
  if(!controller){
    if(playing){
      time=(time+dt)%DURATION
      camera=tour(time)
      dirty=true
    }
    if(held.size){
      const axis=(a,b)=>Number(held.has(a))-Number(held.has(b))
      travel(dt,{forward:axis('w','s'),right:axis('d','a'),up:axis('e','q'),boost:held.has('shift')})
    }
    if(dirty){
      try{
        renderer.draw({...config(),frame:++frame,time,camera,onTiming:(ms,id)=>{
          if(id>stamp&&!controller){stamp=id;$('ms').textContent=ms.toFixed(2)+' ms'}
        }})
        hud()
        dirty=false
      }catch(e){fail(e);return}
    }
  }
  requestAnimationFrame(tick)
}

function save(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='residen3d-'+name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function showReport(data){
  const value=v=>v==null?'—':v.toFixed(2)+' ms'
  $('results').replaceChildren()
  for(const entry of [data,...data.stations]){
    const row=$('results').insertRow()
    for(const cell of [entry.name??'Full route',value(entry.gpu.p50),value(entry.gpu.p95)])row.insertCell().textContent=cell
  }
  $('coverage').textContent=data.gpu.count+' / '+data.frames+' GPU timestamps · '+value(data.cpu.p50)+' median CPU submission. '+
    (data.settings.reuse?'Terrain reuse on':'Terrain reuse off')+' · '+data.mapBuilds+
    (data.mapBuilds===1?' map build':' map builds')+' during timing. '+
    data.checkerFrames+' / '+data.frames+' checkerboard views.'
  $('state').textContent=data.gpu.available?'':'This adapter does not expose GPU timestamps.'
  $('report').hidden=$('download').hidden=false
}
async function measure(){
  if(controller){controller.abort();return}
  controller=new AbortController()
  setPlay(false)
  $('report').hidden=$('download').hidden=true
  $('run').textContent='Cancel run'
  $('progress').hidden=false
  $('progress').value=0
  $('state').textContent='Warming up…'
  const settings={...config(),debug:0,width:1920,height:1080}
  try{
    world.width=settings.width
    world.height=settings.height
    result=await runSurvey({renderer,settings,signal:controller.signal,
      drawFrame:params=>renderer.draw({...settings,...params}),
      onProgress:(n,total)=>{
        $('progress').value=n
        if(n)$('state').textContent=n+' / '+total+' views'
      }})
    showReport(result)
  }catch(e){
    $('state').textContent=e.message
  }finally{
    controller=null
    $('run').textContent='Run benchmark'
    $('progress').hidden=true
    resize()
  }
}

function dialogOpen(){return !!document.querySelector('dialog[open]')}
for(const [button,panel] of [['bench','survey'],['tune','settings'],['help','keys']]){
  const dialog=$(panel)
  $(button).onclick=()=>{
    setPlay(false)
    held.clear()
    dialog.showModal()
    if(panel==='settings')hud()
  }
  dialog.querySelector('.close').onclick=()=>dialog.close()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
}
$('survey').onclose=()=>controller?.abort()
$('run').onclick=measure
$('download').onclick=()=>save(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),'planet-survey.json')
$('save').onclick=async()=>{
  setPlay(false)
  try{save(await renderer.capture(),'planet-'+(free?'flight':SHOTS[index()].name.toLowerCase())+'.png')}
  catch(e){fail(e)}
}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('full').hidden=!document.fullscreenEnabled
$('play').onclick=()=>setPlay(!playing)
$('time').oninput=()=>jump(+$('time').value)
function settingsChanged(){
  prepareSampling()
  $('oct').textContent=$('detail').value
  $('height').textContent=$('snow').value+' m'
  dirty=true
}
$('settings').oninput=settingsChanged
$('res').onchange=resize
$('reset').onclick=()=>{
  for(const input of $('settings').querySelectorAll('input,select')){
    if(input.type==='checkbox')input.checked=input.defaultChecked
    else if(input.tagName==='SELECT')input.selectedIndex=0
    else input.value=input.defaultValue
  }
  settingsChanged()
  resize()
}
addEventListener('resize',resize)
addEventListener('blur',()=>{held.clear();pointer=null})
document.addEventListener('visibilitychange',()=>{previous=0;held.clear()})
addEventListener('keydown',e=>{
  if(dialogOpen()||controller||e.altKey||e.ctrlKey||e.metaKey||fatal)return
  const k=e.key.toLowerCase()
  if(['w','a','s','d','q','e'].includes(k)){
    held.add(k)
    if(e.shiftKey)held.add('shift')
  }else if(k==='shift'&&held.size)held.add(k)
  else if(k==='h'&&!e.repeat)$('hud').hidden=!$('hud').hidden
  else if(k===' '){e.preventDefault();if(!e.repeat)setPlay(!playing)}
  else if(k==='arrowleft'||k==='arrowright'){
    if(e.target===$('time'))return
    jump(SHOTS[(index()+(k==='arrowleft'?-1:1)+SHOTS.length)%SHOTS.length].time)
  }
})
addEventListener('keyup',e=>{
  held.delete(e.key.toLowerCase())
  if(held.size===1)held.delete('shift')
})
world.onpointerdown=e=>{
  if(controller||fatal)return
  world.setPointerCapture(e.pointerId)
  pointer=[e.clientX,e.clientY]
}
world.onlostpointercapture=()=>{pointer=null}
world.onpointermove=e=>{
  if(!pointer||controller||fatal)return
  travel(0,{yaw:(e.clientX-pointer[0])*.003,pitch:(pointer[1]-e.clientY)*.003})
  pointer=[e.clientX,e.clientY]
}
world.onwheel=e=>{
  if(!controller&&!fatal&&!e.ctrlKey)travel(.08,{forward:-Math.sign(e.deltaY),boost:e.shiftKey})
}
$('hud').inert=true
try{
  resize()
  settingsChanged()
  renderer=await createRenderer(world,fail)
  await prepareSampling()
  if(!fatal){
    $('device').textContent=[renderer.adapter.vendor,renderer.adapter.architecture,renderer.timestamps?'GPU timestamps':'CPU timing only'].filter(Boolean).join(' · ')
    $('stats').hidden=!renderer.timestamps
    $('hud').inert=false
    tick(performance.now())
    if(!fatal)$('notice').hidden=true
  }
}catch(e){fail(e)}
