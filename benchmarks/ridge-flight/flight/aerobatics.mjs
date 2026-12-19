// Game-only suit maneuvers. The tape carries command edges and the actual
// continuous hold, not OS repeat events, event times, or rendered poses.
export const MANEUVER=Object.freeze({left:1,right:2,dive:3,rise:4,reset:5})
export const STUNT_LABELS=Object.freeze(['','Left barrel roll','Right barrel roll','Forward flip','Backflip'])
const {left,right,dive,rise,reset}=MANEUVER
const keyAction=Object.freeze({KeyA:left,ArrowLeft:left,KeyD:right,ArrowRight:right,
  KeyW:dive,ArrowUp:dive,KeyS:rise,ArrowDown:rise})
const side=k=>k===left||k===right
const sign=k=>k===left||k===rise?1:-1
const TAU=Math.PI*2
// Measure from the first key-down, and require a real release between taps.
// A held directional key still cannot arm an aerobatic input.
const TAP_HOLD_MAX_MS=220,DOUBLE_TAP_MAX_MS=380,DOUBLE_TAP_MIN_MS=28
const smooth=t=>t*t*(3-2*t)
const ease=t=>t*t*t*(10+t*(-15+6*t))
const cap=t=>Math.max(0,Math.min(1,t))
export const validStuntWord=value=>{
  if(!Number.isInteger(value)||value<0||value>36)return false
  const edge=value&7,hold=value>>3
  return edge<=reset&&hold<=rise&&(edge===0||hold===0||edge===hold)
}

export function stuntGestures(){
  let tap=null,latch=null,pending=0
  return {
    press(code,time){
      const kind=keyAction[code]
      if(!kind||!Number.isFinite(time))return
      if(tap?.kind===kind&&tap.released&&time-tap.start>=DOUBLE_TAP_MIN_MS&&time-tap.start<=DOUBLE_TAP_MAX_MS){
        if(pending!==reset){latch={kind,code};pending=kind}
        tap=null
      }else tap={kind,code,start:time,released:false}
    },
    release(code,time){
      if(latch?.code===code)latch=null
      if(tap?.code===code){
        if(Number.isFinite(time)&&time-tap.start<=TAP_HOLD_MAX_MS)tap.released=true
        else tap=null
      }
    },
    ground(){tap=latch=null;pending=0},
    cancel(){tap=latch=null;pending=reset},
    next(){
      const value=pending+(pending===reset?0:(latch?.kind??0)*8)
      pending=0
      return value
    }
  }
}

export function createManeuvers({carryMomentum=false}={}){
  let kind=0,phase='idle',step=0,turn=0,poseSign=1,kept=false,follow=0,
    unwindFrom=0,unwindTo=0,releaseFrom=0,previousEdge=0,denial=null,carryTicks=0,carryDecay=0,loopWeight=1
  function idle(){
    kind=step=turn=follow=0
    phase='idle'
    kept=false;carryTicks=carryDecay=0;loopWeight=1
  }
  function interrupt(){
    kept=false
    if(phase==='spin'&&turn){
      if(carryMomentum){releaseFrom=follow;carryDecay=0}
      unwindFrom=turn;unwindTo=Math.round(turn/TAU)*TAU;step=0;phase='unwind'
    }else if((phase==='hold'||phase==='release')&&follow){
      releaseFrom=follow;step=0;phase='settle'
    }else if(phase==='hold'||phase==='release'||phase==='spin')idle()
  }
  // On a landing or lost input, stop applying stunt forces right away.
  // Finish or reverse only the short visual recovery toward the nearest
  // upright rotation; never snap a camera out from underneath the pilot.
  return {
    interrupt,
    step(word,grounded,clearance,speed,commandPitch,commandStrafe){
      denial=null
      const rawEdge=word&7,rawHold=word>>3,edge=rawEdge===previousEdge?0:rawEdge
      previousEdge=rawEdge
      // A still-held direction must not fight an opposing key. Returning to
      // it later does not restore a latch already lost in this maneuver.
      const matching=rawHold===left?commandStrafe>0:rawHold===right?commandStrafe<0:
        rawHold===rise?commandPitch>0:rawHold===dive?commandPitch<0:false
      const hold=matching?rawHold:0
      if(grounded||edge===reset)interrupt()
      const attempted=phase==='idle'&&!grounded&&edge>=left&&edge<=rise
      if(attempted){
        if(clearance<=8)denial='Climb above 8 m before a trick'
        else if(speed<12)denial='Gain airspeed before a trick'
      }
      const fresh=attempted&&!denial
      if(fresh){
        kind=edge;phase='spin';step=carryTicks=carryDecay=0;loopWeight=1;kept=hold===kind
      }
      if(phase==='spin'){
        if(!fresh&&(hold!==kind||edge!==0)){
          if(carryMomentum&&kept){releaseFrom=follow;carryDecay=0}
          kept=false
        }
        const lateral=side(kind),n=lateral?96:110
        turn=sign(kind)*TAU*ease(++step/n)
        if(carryMomentum){
          // Blend the held exit into the last part of the rotation. Keep
          // the same ramp clock after crossing 360°, not a second ramp.
          const lead=lateral?43:47,duration=lateral?57:86
          if(kept&&step>n-lead)follow=smooth(cap(++carryTicks/duration))
          else if(!kept&&follow>0)follow=releaseFrom*(1-smooth(cap(++carryDecay/32)))
          loopWeight=1-smooth(cap((step-(n-lead))/lead))
        }
        if(step===n){
          poseSign=-poseSign;turn=0;step=0
          if(kept&&hold===kind){phase='hold';if(!carryMomentum)follow=0}
          else if(carryMomentum&&follow>0){phase='release';step=carryDecay}
          else idle()
        }
      }else if(phase==='hold'){
        if(hold!==kind||edge!==0){releaseFrom=follow;phase='release';step=0}
        else follow=carryMomentum?smooth(cap(++carryTicks/(side(kind)?57:86))):smooth(cap(++step/(side(kind)?36:102)))
      }else if(phase==='release'||phase==='settle'){
        follow=releaseFrom*(1-smooth(++step/32))
        if(step===32)idle()
      }else if(phase==='unwind'){
        turn=unwindFrom+(unwindTo-unwindFrom)*ease(++step/30)
        if(carryMomentum)follow=releaseFrom*(1-smooth(step/30))
        if(step===30){if(unwindTo)poseSign=-poseSign;idle()}
      }
    },
    get denial(){return denial},
    get spinning(){return phase==='spin'},
    get loopWeight(){return loopWeight},
    get roll(){return side(kind)?turn:0},
    get flip(){return side(kind)?0:turn},
    get tilt(){return phase==='settle'||carryMomentum&&phase==='unwind'?0:this.cameraTilt},
    get carve(){return phase==='settle'||carryMomentum&&phase==='unwind'?0:this.cameraCarve},
    get cameraTilt(){return kind&&!side(kind)?sign(kind)*follow:0},
    get cameraCarve(){return side(kind)?sign(kind)*follow:0},
    get poseSign(){return poseSign},
    get active(){return phase!=='idle'},
    snapshot(){return {kind,phase,rotation:turn,follow,tag:phase==='hold'?
      side(kind)?'Hard turn':kind===dive?'Dive':'Nose up':phase==='spin'?STUNT_LABELS[kind]:''}}
  }
}
