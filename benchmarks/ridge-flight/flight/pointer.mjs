import {defaultSensitivity} from './sensitivity.mjs'

// Radians per unit of relative movement. Steering moves a target bearing.
// The flight solver decides how the airframe follows it. View is a direct
// neck rotation. Neither conversion depends on time or the display rate.
const flightX=.00166,flightY=.00150,walkX=.00198,walkY=.00150,viewX=.001575,viewY=.001295
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))

export function directPointer(readBasis,sensitivity=defaultSensitivity){
  if(typeof readBasis!=='function')throw Error('Live pointer needs the pilot orientation')
  const basis={},preview={yaw:null,pitch:null,headYaw:null,headPitch:null}
  let changed=false
  function clear(){
    preview.yaw=preview.pitch=preview.headYaw=preview.headPitch=null
    changed=false
  }
  return {
    preview,clear,
    move(x,y,looking,invert){
      if(!Number.isFinite(x)||!Number.isFinite(y)||(!x&&!y))return
      if(!changed){readBasis(basis);changed=true}
      const {grounded,yaw,aimYaw,aimPitch,headYaw,headPitch}=basis
      if(looking){
        const limit=grounded?1.65:2.74
        if(x)preview.headYaw=clamp((preview.headYaw??headYaw)-x*viewX*sensitivity.view,-limit,limit)
        if(y)preview.headPitch=clamp((preview.headPitch??headPitch)+(invert===2?y:-y)*viewY*sensitivity.view,grounded?-.86:-1.44,.86)
      }else if(grounded){
        if(x)preview.yaw=wrap((preview.yaw??yaw)-x*walkX*sensitivity.mouse)
        if(y)preview.pitch=clamp((preview.pitch??aimPitch)+(invert===2?y:-y)*walkY*sensitivity.mouse,-.78,.72)
      }else{
        if(x){
          const offset=wrap((preview.yaw??aimYaw)-yaw)-x*flightX*sensitivity.mouse
          preview.yaw=wrap(yaw+clamp(offset,-1.35,1.35))
        }
        if(y)preview.pitch=clamp((preview.pitch??aimPitch)+(invert?-y:y)*flightY*sensitivity.mouse,-1.09,.72)
      }
    },
    // Absolute angles, with null for no change. A button transition between
    // steps can leave a steering target AND an independent head target.
    record(control){
      control[4]=preview.yaw;control[5]=preview.pitch
      control[6]=preview.headYaw;control[7]=preview.headPitch
      clear()
    }
  }
}

// A raw update and the next pointermove may contain the same samples.
// Use exactly one event stream, consuming either its children or its parent.
export function pointerStream(doc,move,signal){
  const stream='onpointerrawupdate' in doc?'pointerrawupdate':'onpointermove' in doc?'pointermove':'mousemove'
  doc.addEventListener(stream,e=>{
    const samples=e.getCoalescedEvents?.()
    if(samples?.length){
      for(let i=0;i<samples.length;i++)move(samples[i])
    }else move(e)
  },{signal,passive:true})
  return stream
}

export async function lockMouse(canvas,active){
  try{
    await canvas.requestPointerLock({unadjustedMovement:true})
  }catch(error){
    if(!active()||!['NotSupportedError','TypeError'].includes(error.name))return
    try{await canvas.requestPointerLock()}catch{/* Unlocked dragging remains available. */}
  }
}
