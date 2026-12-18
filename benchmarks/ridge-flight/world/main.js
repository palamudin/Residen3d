import {nativeBackend} from '../native.js'
import {createResidentGraph} from '../graph/bridge.mjs'
import {poses,frames,fps,width,height} from '../route.js'
import {createRidgeFire} from './fire-scene.mjs'
import {showFrozenFrame} from './author-view.mjs'
const $=id=>document.getElementById(id)
let cancel=null,current=null,route=null,last=null
const stat=text=>{$('status').textContent=text}
const buttons=['beach','flight','system','visual','history']
const appliedVisual=()=>$('visual').value==='world'
const handleView=async(check)=>{
  const count=await showFrozenFrame(current,last,$('system').value,appliedVisual(),$('history').value,check)
  const [x,y,z,,,,,fov]=last.pose
  stat(last.name+' · 1920×1080 · eye '+[x,y,z].map(v=>v.toFixed(3)).join(', ')+
    ' · FOV '+fov.toFixed(2)+'° · sky '+last.seconds.toFixed(3)+'s · exposure 1 · '+count+
    (count===1?' frame':' identical frames')+' · '+(appliedVisual()?'with RealFire':'author Ridge only')+' · untimed')
}
const bytes=async(url)=>{
  const response=await fetch(url)
  if(!response.ok)throw Error('Required pinned world asset absent: '+url)
  return response.arrayBuffer()
}
async function start(full){
  if(cancel)return
  const abort=new AbortController()
  cancel=abort
  for(const n of buttons)$(n).disabled=true
  $('stop').disabled=false
  try{
    if(!current){
      $('viewport').replaceChildren()
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      $('viewport').append(canvas)
      stat('Preparing original Ridge and two High RealFire emitters on one WebGPU device')
      route??=poses(await bytes(new URL('../ridge-route-1.f64le',import.meta.url)))
      const residentGraph=await createResidentGraph(await bytes(new URL('../graph/graph.wasm',import.meta.url)))
      current=await nativeBackend(canvas,{residentGraph,worldEffect:createRidgeFire})
    }
    const check=()=>{if(abort.signal.aborted||document.hidden)throw new DOMException('Stopped','AbortError')}
    if(!full){
      check()
      stat('Preparing the exact authored Beach camera and time')
      last={...current.getAuthorBeach(),worldTick:48}
      await handleView(check)
    }else{
      current.setWorldGraph($('system').value)
      current.setWorldVisual(appliedVisual())
      for(let i=0;i<frames;i++){
        check()
        await new Promise(resolve=>requestAnimationFrame(resolve))
        check()
        if(i%120===0)stat('Full flight · '+(i+1)+'/'+frames+' · shared deterministic simulation clock')
        last={name:'Flight pose '+i,pose:route(i),seconds:i/fps,worldTick:Math.max(1,i)}
        await current.frame(last.pose,last.seconds,{worldTick:last.worldTick})
      }
      stat('Full integration flight complete · no timing collected')
    }
  }catch(e){
    if(e.name!=='AbortError')console.error(e)
    current?.dispose();current=null;last=null
    stat(e.name==='AbortError'?'Stopped':e.message)
  }finally{
    for(const n of buttons)$(n).disabled=false
    $('stop').disabled=true
    cancel=null
  }
}
$('beach').onclick=()=>start(false)
$('flight').onclick=()=>start(true)
const compare=async()=>{
  if(!current||!last||cancel)return
  const lock=new AbortController()
  cancel=lock
  for(const n of buttons)$(n).disabled=true
  try {
    const check=()=>{if(lock.signal.aborted||document.hidden)throw new DOMException('Stopped','AbortError')}
    await handleView(check)
  }catch(e){current?.dispose();current=null;last=null;stat(e.message)}
  finally{
    for(const n of buttons)$(n).disabled=false
    cancel=null
  }
}
for(const id of ['system','visual','history'])$(id).onchange=compare
$('stop').onclick=()=>cancel?.abort()
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel?.abort()})
