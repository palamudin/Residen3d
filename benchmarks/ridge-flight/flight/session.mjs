const stopped=()=>new DOMException('Stopped','AbortError')

// Loading is unrelated. This gate owns only the real-time delivery and
// accrual of fixed simulation intervals after the scene has been staged.
export function flightGate({step=1/120,budget=12,request=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id)}={}){
  let loaded=false,paused=false,hidden=false,last=null,debt=0,epoch=0,waiting=null
  const running=()=>loaded&&!paused&&!hidden
  function invalidate(){
    last=null;debt=0;epoch++
    if(waiting?.raf!==undefined){
      cancel(waiting.raf);waiting.raf=undefined
    }
    arm()
  }
  function arm(){
    if(!waiting||!running()||waiting.raf!==undefined)return
    const job=waiting,version=epoch
    job.raf=request(timestamp=>{
      if(waiting!==job||version!==epoch||!running())return
      waiting=null
      job.signal.removeEventListener('abort',job.abort)
      job.resolve({timestamp,version})
    })
  }
  function set(prior,next,assign){if(next!==prior){assign(next);invalidate()}}
  return {
    get paused(){return paused},
    get hidden(){return hidden},
    get running(){return running()},
    ready(){set(loaded,true,x=>{loaded=x})},
    pause(){set(paused,true,x=>{paused=x})},
    resume(){set(paused,false,x=>{paused=x})},
    setHidden(value){set(hidden,Boolean(value),x=>{hidden=x})},
    permit(version){return running()&&version===epoch},
    next(signal){
      if(signal.aborted)return Promise.reject(stopped())
      if(waiting)throw Error('Flight clock can only have one presentation consumer')
      return new Promise((resolve,reject)=>{
        const abort=()=>{
          if(!waiting)return
          if(waiting.raf!==undefined)cancel(waiting.raf)
          waiting=null;reject(stopped())
        }
        waiting={signal,resolve,reject,raf:undefined,abort}
        signal.addEventListener('abort',abort,{once:true})
        arm()
      })
    },
    ticks(frame,remaining){
      if(!this.permit(frame.version))return 0
      const now=frame.timestamp
      if(last!==null)debt+=Math.max(0,now-last)/1000
      last=now
      const n=Math.max(0,Math.min(budget,remaining,Math.floor(debt/step)))
      debt-=n*step
      return n
    }
  }
}

export function pauseControls({gate,document,canvas,controls,onPause,onChange}){
  let captured=document.pointerLockElement===canvas,expected=false
  const sync=()=>{
    controls?.setActive(gate.running)
    if(!gate.running&&document.pointerLockElement===canvas&&!expected){
      expected=true;document.exitPointerLock()
    }
    onChange?.()
  }
  const pause=()=>{
    if(gate.paused)return
    gate.pause();sync();onPause?.()
  }
  return {
    pause,sync,
    resume(){gate.resume();sync()},
    visibility(){gate.setHidden(document.hidden);sync()},
    pointer(){
      const active=document.pointerLockElement===canvas
      if(captured&&!active&&!expected&&!document.hidden)pause()
      captured=active
      if(!active)expected=false
      if(active&&!gate.running)sync()
    },
    key(event){
      if(event.key!=='Escape'&&event.code!=='Escape')return false
      event.preventDefault()
      // Both a pointer-lock escape and a keydown may arrive. Pause is
      // idempotent; resuming always needs the explicit menu control.
      pause()
      return true
    }
  }
}
export function coveredAim(aim,viewW,viewH,areaW,areaH){
  if(!areaW||!areaH)return aim
  const scale=Math.max(areaW/viewW,areaH/viewH)
  const x=.5+(aim.x-.5)*viewW*scale/areaW,y=.5+(aim.y-.5)*viewH*scale/areaH
  return {x:Math.max(.025,Math.min(.975,x)),y:Math.max(.035,Math.min(.965,y)),edge:aim.edge||x<.025||x>.975||y<.035||y>.965}
}


// Navigation never advances the simulation. The first Escape exits setup
// even if a native form control is focused; a paused submenu returns to its
// own pause controls, not to title or live input.
export function deskEscape(screen,page,operation){
  if(!operation&&(screen==='welcome'||screen==='review'))return 'title'
  if(screen==='paused'&&page!=='flight')return 'pause-home'
  return null
}
