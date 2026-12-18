import {nativeBackend} from '../native.js'
import {createResidentGraph} from '../graph/bridge.mjs'
import {poses,frames,fps,width,height} from '../route.js'
import {createRidgeFire} from './fire-scene.mjs'
import createGround from 'resident-world-ground'
const $=id=>document.getElementById(id)
const withMud=typeof createGround==='function'
$('mud').toggleAttribute('hidden',!withMud)
let cancel=null,current=null,route=null,last=null
const stat=text=>{$('status').textContent=text}
const bytes=async(url)=>{
  const response=await fetch(url)
  if(!response.ok)throw Error('Required pinned world asset absent: '+url)
  return response.arrayBuffer()
}
async function start(view){
  if(cancel)return
  const abort=new AbortController()
  cancel=abort
  for(const n of ['beach','mud','flight','system'])$(n).disabled=true
  $('stop').disabled=false
  try{
    if(!current){
      $('viewport').replaceChildren()
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      $('viewport').append(canvas)
      stat('Preparing original Ridge, two High RealFire emitters'+(withMud?', and full-size author Mud':'')+' on one WebGPU device')
      route??=poses(await bytes(new URL('../ridge-route-1.f64le',import.meta.url)))
      const residentGraph=await createResidentGraph(await bytes(new URL('../graph/graph.wasm',import.meta.url)))
      current=await nativeBackend(canvas,{residentGraph,worldEffect:probe=>createRidgeFire(probe,createGround),
        worldDeviceLimits:withMud?{maxStorageBufferBindingSize:268435452,maxBufferSize:268435452,maxStorageBuffersPerShaderStage:12}:null})
    }
    current.setWorldGraph($('system').value)
    const anchor=current.world.anchors.map(a=>a.kind+'['+a.index+']').join(', ')
    const check=()=>{if(abort.signal.aborted||document.hidden)throw new DOMException('Stopped','AbortError')}
    if(view!=='flight'){
      check()
      const isMud=view==='mud'
      stat(isMud?'Untimed Meadow preview · original author Mud fields':'Untimed Beach preview · fire anchors '+anchor)
      const p=isMud?500:1800
      last={pose:p,seconds:p/fps,worldTick:48}
      await current.frame(route(last.pose),last.seconds,{worldTick:last.worldTick,worldSignal:cancel?.signal,worldProgress:({current,wanted})=>stat('Preparing saved fire state · tick '+current+'/'+wanted+' · not timed')})
      check()
      stat(isMud?'Meadow preview · authored/deforming slab · no timing collected':'Beach preview · authored tree and solid/water depth · no timing collected')
    }else{
      for(let i=0;i<frames;i++){
        check()
        await new Promise(resolve=>requestAnimationFrame(resolve))
        check()
        if(i%120===0)stat('Full flight · '+(i+1)+'/'+frames+' · shared deterministic simulation clock')
        last={pose:i,seconds:i/fps,worldTick:Math.max(1,i)}
        await current.frame(route(last.pose),last.seconds,{worldTick:last.worldTick,worldSignal:cancel?.signal,worldProgress:({current,wanted})=>stat('Preparing saved fire state · tick '+current+'/'+wanted+' · not timed')})
      }
      stat('Full integration flight complete · no timing collected')
    }
  }catch(e){
    if(e.name!=='AbortError')console.error(e)
    current?.dispose();current=null;last=null
    stat(e.name==='AbortError'?'Stopped':e.message)
  }finally{
    for(const n of ['beach','mud','flight','system'])$(n).disabled=false
    $('stop').disabled=true
    cancel=null
  }
}
$('beach').onclick=()=>start('beach')
$('mud').onclick=()=>start('mud')
$('flight').onclick=()=>start('flight')
$('system').onchange=async()=>{
  if(!current||!last||cancel)return
  const lock=new AbortController()
  cancel=lock
  for(const n of ['beach','mud','flight','system'])$(n).disabled=true
  try {
    current.setWorldGraph($('system').value)
    // Same device, tree batches, exact camera and exact frozen live fire buffers.
    // Only the frame graph owner and its fresh temporal history change.
    await current.frame(route(last.pose),last.seconds,{worldTick:last.worldTick,worldSignal:cancel?.signal,worldProgress:({current,wanted})=>stat('Preparing saved fire state · tick '+current+'/'+wanted+' · not timed')})
    stat('Same loaded world and fire tick '+last.worldTick+' · graph switched · untimed')
  }catch(e){current?.dispose();current=null;last=null;stat(e.message)}
  finally{
    for(const n of ['beach','mud','flight','system'])$(n).disabled=false
    cancel=null
  }
}
$('stop').onclick=()=>cancel?.abort()
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel?.abort()})
