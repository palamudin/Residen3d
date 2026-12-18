import {IDLE,GROUND_IDLE,PITCH_IDLE,PITCH_PROFILE,surfaceProfile} from './controller.mjs'
import {pitchCode} from './pitch-mode.mjs'
const keyset=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Space'])
const q=x=>Math.round(Math.max(-1,Math.min(1,x))*127)
const cap=x=>Math.max(-4,Math.min(4,x))
export function liveControls(canvas,{profile,pitchMode}={}){
  const held=new Set(), release=new AbortController(),opt={signal:release.signal}
  let active=true,aimYaw=0,aimPitch=0,lookYaw=0,lookPitch=0,dragging=false,looking=false
  const current=surfaceProfile(profile),remappable=profile===PITCH_PROFILE,neutral=remappable?PITCH_IDLE:current?GROUND_IDLE:IDLE
  const control=[...neutral], locked=()=>document.pointerLockElement===canvas
  const armed=()=>active&&!document.hidden&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName??'')
  const clear=()=>{held.clear();aimYaw=aimPitch=lookYaw=lookPitch=0;dragging=false;looking=false}
  addEventListener('keydown',e=>{if(armed()&&keyset.has(e.code)){if(!e.repeat||held.has(e.code))held.add(e.code);e.preventDefault();}},opt)
  addEventListener('keyup',e=>held.delete(e.code),opt)
  addEventListener('blur',clear,opt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()},opt)
  document.addEventListener('pointerlockchange',()=>{if(!locked())clear()},opt)
  const enterLook=()=>{looking=true;aimYaw=aimPitch=0}
  const leaveLook=()=>{looking=false;lookYaw=lookPitch=0}
  addEventListener('contextmenu',e=>{if(locked()||e.target===canvas)e.preventDefault()},opt)
  canvas.addEventListener('pointerdown',e=>{
    if(!active)return
    canvas.focus()
    if(e.button===2){enterLook();e.preventDefault();}
    if(e.button===0){
      dragging=true;canvas.setPointerCapture(e.pointerId)
      if(e.pointerType==='mouse'&&!locked()&&canvas.requestPointerLock){
        try{canvas.requestPointerLock()?.catch(()=>{})}catch{/* Drag remains available. */}
      }
    }
  },opt)
  document.addEventListener('mousedown',e=>{if(locked()&&e.button===2){enterLook();e.preventDefault()}},opt)
  document.addEventListener('mouseup',e=>{if(e.button===2)leaveLook();if(e.button===0)dragging=false},opt)
  document.addEventListener('mousemove',e=>{
    if(!active||!locked()&&!dragging&&!looking)return
    const x=e.movementX??0,y=e.movementY??0
    if(looking){lookYaw=cap(lookYaw-x*.105);lookPitch=cap(lookPitch-y*.111)}
    else{aimYaw=cap(aimYaw-x*.071);aimPitch=cap(aimPitch-y*.082)}
  },opt)
  canvas.addEventListener('lostpointercapture',()=>{dragging=false},opt)
  const any=(...keys)=>Number(keys.some(key=>held.has(key)))
  return {
    setActive(value){active=Boolean(value);if(!active)clear()},
    get heat(){return active&&Boolean(any('ControlLeft','ControlRight'))},
    packet(){
      if(!active)return neutral
      control[0]=q(any('KeyS','ArrowDown')-any('KeyW','ArrowUp'));control[1]=q(any('KeyA','ArrowLeft')-any('KeyD','ArrowRight'));
      control[2]=any('ShiftLeft','ShiftRight');control[3]=!current&&held.has('Space')?3:any('KeyQ')+2*any('KeyE');if(current)control[9]=any('Space');if(remappable)control[10]=pitchCode(pitchMode?.())
      control[4]=looking?0:q(aimYaw);control[5]=looking?0:q(aimPitch);
      control[6]=looking?q(lookYaw):0;control[7]=looking?q(lookPitch):0;control[8]=+looking;
      // Consume normalized deltas once; event batching does not reweight
      // motion and a queued delta cannot outlive entering or leaving RMB.
      aimYaw-=control[4]/127;aimPitch-=control[5]/127
      lookYaw-=control[6]/127;lookPitch-=control[7]/127
      return control
    },
    dispose(){if(locked())document.exitPointerLock();clear();release.abort()}
  }
}
