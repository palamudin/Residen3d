import {quaternion} from './controller.mjs'

const stopped=()=>new DOMException('Title scenery stopped','AbortError')

export function titleShot(backend){
  const d=backend.domain,base=d.start
  const ridge=String(d.id).includes('/ridge-authored-in-cloudsurf/')
  const x=ridge?100:base.x,z=ridge?215:base.z,y=Math.max(ridge?485:base.y,backend.heightAt(x,z)+175)
  const yaw=ridge?.06:base.yaw,pitch=-.195
  return seconds=>({pose:[x,y,z,...quaternion(yaw+.020*Math.sin(seconds*.113),pitch,0),53.13010419938223],
    clock:d.environment.skyStart+seconds,worldTick:0})
}

// One owner for the title's renderer, one serialized draw at a time. A free
// flight can acquire it even during load; a different scene must dispose it
// first. Settings and hidden tabs stop presentation, not resource preparation.
export function titleStage({build,open,draw,onStatus=()=>{},
  request=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id)}){
  let owned=null,retiring=Promise.resolve(),animate=false,epoch=0
  const change=(e,kind,error=null)=>{if(owned===e)onStatus(kind,error)}
  function cut(e){
    epoch++
    if(!e)return
    if(e.raf!==null){cancel(e.raf);e.raf=null}
    e.last=null
  }
  const valid=(e,stamp)=>owned===e&&animate&&!e.failed&&epoch===stamp
  function arm(e){
    if(!e||e.raf!==null||e.frame||!e.framed||!e.resource?.backend.interactiveSupported||!valid(e,epoch))return
    const ticket=epoch
    e.raf=request(now=>{
      e.raf=null
      if(!valid(e,ticket))return
      if(e.last!==null&&now-e.last<84){arm(e);return}
      if(e.last!==null)e.time+=Math.min(.16,Math.max(0,now-e.last)/1000)
      e.last=now
      e.frame=Promise.resolve().then(()=>{
        if(valid(e,ticket))return draw(e.resource,e.time,()=>valid(e,ticket))
      }).catch(error=>{
        if(owned===e&&!e.controller.signal.aborted){e.failed=true;change(e,'still',error)}
      }).finally(()=>{e.frame=null;arm(e)})
    })
  }
  function dispose(e){
    if(e.disposal)return e.disposal
    e.controller.abort(stopped())
    e.disposal=(async()=>{
      await e.ready.catch(()=>{})
      await e.frame
      e.resource?.backend.dispose()
    })()
    return e.disposal
  }
  function retire(){
    const e=owned
    if(e){owned=null;cut(e);retiring=dispose(e)}
    return retiring
  }
  return {
    ensure(key,options){
      if(owned?.key===key)return owned.ready
      const prior=retire(),controller=new AbortController()
      const e={key,controller,raf:null,frame:null,last:null,time:0,framed:false,failed:false,
        ready:null,resource:null,claimed:false,disposal:null}
      owned=e;change(e,'warming')
      e.ready=(async()=>{
        await prior
        controller.signal.throwIfAborted()
        const resource=await build(options,controller.signal)
        e.resource=resource
        controller.signal.throwIfAborted()
        // If Start arrived during initialization, prepare the real flight
        // opening directly instead of first rendering the title station.
        if(!e.claimed){
          await open(resource,controller.signal)
          controller.signal.throwIfAborted()
          e.framed=true;change(e,'ready');arm(e)
        }
        return resource
      })().catch(error=>{
        e.failed=true
        if(!controller.signal.aborted)change(e,'unavailable',error)
        throw error
      })
      // The visible menu remains usable even if preparation fails. The
      // explicit Start path may then retry with the usual launch diagnostics.
      e.ready.catch(()=>{})
      return e.ready
    },
    setAnimation(value){
      value=Boolean(value)
      if(animate!==value){animate=value;cut(owned)}
      if(animate)arm(owned)
    },
    release:retire,
    async take(key,signal){
      const e=owned
      if(!e||e.key!==key){await retire();signal.throwIfAborted();return null}
      owned=null;cut(e);e.claimed=true
      const abort=()=>e.controller.abort(signal.reason??stopped())
      signal.addEventListener('abort',abort,{once:true})
      if(signal.aborted)abort()
      try{
        const resource=await e.ready
        await e.frame
        signal.throwIfAborted()
        if(e.failed)throw Error('Title scenery cannot be reused')
        resource.backend.reset?.()
        return {...resource,release(){
          signal.removeEventListener('abort',abort)
          return dispose(e)
        }}
      }catch(error){
        signal.removeEventListener('abort',abort)
        await dispose(e)
        signal.throwIfAborted()
        return null
      }
    }
  }
}

export const TITLE_ACTIONS=Object.freeze(['free','thermals','coast','settings'])
export function titleKey(event,selected){
  if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return null
  const key=event.key
  if(key==='ArrowDown'||key==='ArrowRight'||key==='ArrowUp'||key==='ArrowLeft'){
    const step=key==='ArrowDown'||key==='ArrowRight'?1:-1
    return {select:TITLE_ACTIONS[(TITLE_ACTIONS.indexOf(selected)+step+TITLE_ACTIONS.length)%TITLE_ACTIONS.length]}
  }
  if(key==='Home'||key==='End')return {select:key==='Home'?'free':'settings'}
  if(['Escape','Tab','Shift','Control','Alt','Meta','CapsLock','ContextMenu'].includes(key)||key?.startsWith('F')&&/^F\d+$/.test(key))return null
  if((key==='Enter'||key===' ')&&event.target?.closest?.('button'))return null
  return key?.length===1||key==='Enter'?{launch:selected}:null
}
