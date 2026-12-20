import {FIT,optimum,forces,trimAtSpeed} from './aero.mjs'
import {createWind} from './wind.mjs'
import {integrateVelocity} from './integrator.mjs'
import {createManeuvers,validStuntWord} from './aerobatics.mjs'
import {mountPilotEye} from './pilot-eye.mjs'
import {FOOT,moveOnGround,meetTerrain,strideCamera,flightTurbulence} from './surface-motion.mjs'
// Fixed-tick gameplay flight with the paper's air-relative lift/drag split.
// Wind-driven pockets and the short thruster tune a game, not a flight trainer.
export const SIM_HZ=120
export const DT=1/SIM_HZ
export const LEGACY_PROFILE='ridge-wing-flight/v3'
export const PROFILE='ridge-wing-flight/v4'
export const SURF_PROFILE='ridge-wing-flight/v5'
export const GROUND_PROFILE='ridge-wing-flight/v6'
export const AIR_RECHARGE_PROFILE='ridge-wing-flight/v7'
export const PITCH_PROFILE='ridge-wing-flight/v8'
export const RIDGE_PITCH_PROFILE='ridge-wing-flight/ridge-pitch-v1'
export const STUNT_PROFILE='ridge-wing-flight/v9'
export const RIDGE_STUNT_PROFILE='ridge-wing-flight/ridge-pitch-v2'
export const BOOST_PROFILE='ridge-wing-flight/v10'
export const RIDGE_BOOST_PROFILE='ridge-wing-flight/ridge-pitch-v3'
export const FLOW_PROFILE='ridge-wing-flight/v11'
export const RIDGE_FLOW_PROFILE='ridge-wing-flight/ridge-pitch-v4'
export const PACK_PROFILE='ridge-wing-flight/v12'
export const RIDGE_PACK_PROFILE='ridge-wing-flight/ridge-pitch-v5'
// Direct pointer profiles store angles in radians. Older recordings retain
// their signed axis values, original integration and validation rules.
export const POINTER_PROFILE='ridge-wing-flight/v13'
export const RIDGE_POINTER_PROFILE='ridge-wing-flight/ridge-pitch-v6'
export const pointerProfile=p=>p===POINTER_PROFILE||p===RIDGE_POINTER_PROFILE
const packProfile=p=>p===PACK_PROFILE||p===RIDGE_PACK_PROFILE||pointerProfile(p)
const flowProfile=p=>p===FLOW_PROFILE||p===RIDGE_FLOW_PROFILE||packProfile(p)
export const directionalProfile=p=>p===BOOST_PROFILE||p===RIDGE_BOOST_PROFILE||flowProfile(p)
export const stuntProfile=p=>p===STUNT_PROFILE||p===RIDGE_STUNT_PROFILE||directionalProfile(p)
export const pitchProfile=p=>p===PITCH_PROFILE||p===RIDGE_PITCH_PROFILE||stuntProfile(p)
export const surfaceProfile=p=>p===GROUND_PROFILE||p===AIR_RECHARGE_PROFILE||p===PITCH_PROFILE||p===STUNT_PROFILE||p===BOOST_PROFILE||p===FLOW_PROFILE||p===PACK_PROFILE||p===POINTER_PROFILE
export const thermalProfile=p=>p===SURF_PROFILE||surfaceProfile(p)
export const validProfile=p=>p===PROFILE||p===LEGACY_PROFILE||pitchProfile(p)||thermalProfile(p)
export const packetLength=p=>stuntProfile(p)?12:pitchProfile(p)?11:surfaceProfile(p)?10:9
export const RIDGE_REV='30f8c61b7792fc2c0132566a1474a122bf1fc036'
export const MAX_TICKS=SIM_HZ*300
const trim=optimum()
export const RECHARGE=Object.freeze({capacitySeconds:2.4,pulseSeconds:.8,
  waitTicks:222,airRate:.40,groundRate:.50,minPulseSeconds:.035})
const VERTICAL_PACK=43
const boostCapacity=RECHARGE.capacitySeconds,boostPulse=RECHARGE.pulseSeconds
export const DEFAULT_ENV=Object.freeze({seed:519,windSpeed:8.2,windYaw:.82,thermalStrength:1,groundClearance:1.25,
  skyStart:0,water:'original Ridge sea',hydrology:'original deterministic Ridge visual state; no tracked ground water or custom patches'})
export const DEFAULT_START=Object.freeze({x:0,y:187,z:0,yaw:0,pitch:0,bank:0,speed:trim.V,fuel:1})
export const RIDGE_DOMAIN=Object.freeze({id:RIDGE_REV,start:DEFAULT_START,environment:DEFAULT_ENV,x:[-860,850],y:[1,330],z:[-2900,380]})
export const IDLE=Object.freeze([0,0,0,0,0,0,0,0,0])
export const GROUND_IDLE=Object.freeze([...IDLE,0])
export const PITCH_IDLE=Object.freeze([...GROUND_IDLE,0])
export const STUNT_IDLE=Object.freeze([...PITCH_IDLE,0])
export const POINTER_IDLE=Object.freeze([0,0,0,0,null,null,null,null,0,0,0,0])
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const mix=(a,b,t)=>a+(b-a)*t
const mod=(x,n)=>((x%n)+n)%n
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const flag=(k,n)=>k===0||k===n
export function validateEnvironment(input,domain=RIDGE_DOMAIN){
  const e={...domain.environment,...input}
  const bounded=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
  if(!Number.isSafeInteger(e.seed)||!bounded(e.seed,0,2147483647)||!bounded(e.windSpeed,0,35)||
     !bounded(e.windYaw,-Math.PI*2,Math.PI*2)||!bounded(e.thermalStrength,0,2)||
     !bounded(e.groundClearance,.25,4)||!bounded(e.skyStart,0,600))throw Error('Unsupported recorded flight environment')
  if(e.water!==domain.environment.water||e.hydrology!==domain.environment.hydrology)throw Error('This recording requires a different authored hydrology profile')
  return Object.freeze(Object.fromEntries(Object.keys(DEFAULT_ENV).map(k=>[k,e[k]])))
}
export function validateStart(input,domain=RIDGE_DOMAIN,profile=PROFILE){
  const s={...domain.start,...input}
  const bounded=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
  if(!bounded(s.x,...domain.x)||!bounded(s.z,...domain.z)||!bounded(s.y,...domain.y)||!bounded(s.yaw,-Math.PI*2,Math.PI*2)||
    !bounded(s.pitch,-.86,.65)||!bounded(s.bank,-.9,.9)||!bounded(s.speed,surfaceProfile(profile)?0:12,75)||!bounded(s.fuel,0,1))throw Error('Unsupported wingsuit start state')
  return Object.freeze(Object.fromEntries(Object.keys(DEFAULT_START).map(k=>[k,s[k]])))
}
// [pitch, strafe (v3: bank), boost, brake bits, aim yaw/pitch, look yaw/pitch, right-look].
export function inputPacket(input,profile=PROFILE){
  if(!input||input.length!==packetLength(profile)||surfaceProfile(profile)&&!flag(input[9],1)||pitchProfile(profile)&&(!flag(input[9],1)||![0,1,2].includes(input[10]))||!flag(input[2],1)||!flag(input[8],1)||!Number.isInteger(input[3])||input[3]<0||input[3]>3)throw Error('Invalid boost, camera or airbrake command')
  if(stuntProfile(profile)&&!validStuntWord(input[11]))throw Error('Invalid aerobatic command')
  if(pointerProfile(profile)){
    const target=(v,lo,hi)=>v===null||Number.isFinite(v)&&v>=lo&&v<=hi
    if(!target(input[4],-Math.PI,Math.PI)||!target(input[5],-1.09,.72)||
       !target(input[6],-2.74,2.74)||!target(input[7],-1.44,.86))throw Error('Invalid pointer angle')
  }else{
    if(input[8]&&(input[4]||input[5])||!input[8]&&(input[6]||input[7]))throw Error('Aim and right-drag view inputs cannot both control an aircraft tick')
    for(const i of [4,5,6,7])if(!Number.isInteger(input[i])||Math.abs(input[i])>127)throw Error('Invalid flight command axis')
  }
  for(const i of [0,1])if(!Number.isInteger(input[i])||Math.abs(input[i])>127)throw Error('Invalid flight command axis')
  return input
}
export function quaternion(yaw,pitch,roll){
  const x=pitch*.5,y=yaw*.5,z=roll*.5
  const [c1,c2,c3]=[Math.cos(x),Math.cos(y),Math.cos(z)], [s1,s2,s3]=[Math.sin(x),Math.sin(y),Math.sin(z)]
  return [s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3-s1*s2*c3,c1*c2*c3+s1*s2*s3]
}
function rotationProduct(p,q){
  const [x,y,z,w]=p,[a,b,c,d]=q
  return [x*d+w*a+y*c-z*b,y*d+w*b+z*a-x*c,z*d+w*c+x*b-y*a,w*d-x*a-y*b-z*c]
}
// Build the live view around world up first, then pitch and bank locally.
function mountedView(yaw,pitch,bank){
  return rotationProduct(quaternion(yaw,0,0),quaternion(0,pitch,bank))
}
export function createPilot({heightAt,domain=RIDGE_DOMAIN,environment=domain.environment,start=domain.start,profile=PROFILE}={}){
  if(!validProfile(profile))throw Error('Unsupported flight controller')
  const legacy=profile===LEGACY_PROFILE,walk=surfaceProfile(profile),surf=thermalProfile(profile),modeled=pitchProfile(profile),quick=profile===PITCH_PROFILE||profile===AIR_RECHARGE_PROFILE||profile===STUNT_PROFILE||directionalProfile(profile)
  if(surf&&!domain.convective)throw Error('This flight needs a compatible coast thermals profile')
  if(typeof heightAt!=='function')throw Error('Flight needs the same authoritative surface height lookup')
  const env=validateEnvironment(environment,domain),origin=validateStart(start,domain,profile),initial=trimAtSpeed(walk?Math.max(.1,origin.speed):origin.speed)
  const upper=(x,z)=>{const y=heightAt(x,z);return Number.isFinite(y)?Math.max(0,y):0}
  const wind=createWind(env,upper,domain.thermal,surf?domain.convective:null)
  const groundField=(x,z)=>upper(x,z)+env.groundClearance
  const pointer=pointerProfile(profile),directional=directionalProfile(profile),carryMomentum=flowProfile(profile),heldPack=packProfile(profile),booster=surf?domain.convective.boostThrust:24.5
  const gust=walk?flightTurbulence(env.seed):null
  let airX=wind.x,airZ=wind.z
  let tick=0,x=origin.x,y=Math.max(origin.y,upper(origin.x,origin.z)+env.groundClearance),z=origin.z
  let yaw=origin.yaw,pitch=origin.pitch,bank=origin.bank
  let grounded=walk&&origin.speed<.1&&origin.y<=groundField(x,z)+.02
  const v=grounded?{x:0,y:0,z:0}:{x:-Math.sin(yaw)*initial.horizontalSpeed+airX,z:-Math.cos(yaw)*initial.horizontalSpeed+airZ,y:-initial.sink}
  const acceleration={x:0,y:0,z:0}
  let fuelSeconds=origin.fuel*boostCapacity,pulseLeft=0,wasHeld=false
  let groundJet=false,packBlocked=false,wasSpace=false,spaceFromGround=false,chargeCooldown=0,chargeTicks=0,landings=0,jumps=0,liftOffs=0,stride=0,groundPitch=origin.pitch
  let gustSpeed=0,eyeLift=grounded?FOOT.walkEye:0
  if(grounded)y=groundField(x,z)
  function charging(burn){
    if(!walk)return
    if(quick){
      if(burn>0)chargeTicks=RECHARGE.waitTicks
      else if(chargeTicks>0)chargeTicks--
      else fuelSeconds=Math.min(boostCapacity,fuelSeconds+(grounded?RECHARGE.groundRate:RECHARGE.airRate)*DT)
      chargeCooldown=chargeTicks/SIM_HZ
      return
    }
    if(burn>0)chargeCooldown=FOOT.rechargeDelay
    else if(chargeCooldown>0)chargeCooldown=Math.max(0,chargeCooldown-DT)
    else fuelSeconds=Math.min(boostCapacity,fuelSeconds+FOOT.rechargeRate*DT)
  }
  let leftBrake=0,rightBrake=0,rollRate=0,yawRate=0,headYaw=0,headPitch=0,aimYaw=origin.yaw,aimEngaged=false,rightLook=false
  let updraft=0,boosting=false,contact=false,contactTicks=0,boostTicks=0,pulses=0,updraftTicks=0,positiveThermalTicks=0,minHeight=y,maxHeight=y
  let airSpeed=origin.speed,flightPitch=-Math.asin(initial.s)
  let aimPitch=flightPitch+pitch*.43,strafeSpeed=0,viewYaw=yaw,viewPitch=aimPitch
  const stunts=stuntProfile(profile)?createManeuvers({carryMomentum}):null
  let wingContacts=0,wasCarving=false,strideInput=0,pitchInput=0,wingTuck=0,stuntMessage=null,stuntMessageUntil=0
  // Visual envelope only. Fixed ticks keep the fold continuous through a
  // paused frame or abrupt release; neither cloth nor camera feeds the solver.
  function updateWingTuck(target){
    wingTuck=mix(wingTuck,target,1-Math.exp(-DT*(target>wingTuck?15:8)))
    if(wingTuck<.0001)wingTuck=0
  }
  const thrustNose=(tilt=stunts?.tilt??0)=>{
    const nose=clamp(aimPitch+.45*pitch,-1.29,1.17)
    return tilt?mix(nose,Math.sign(tilt)*1.48,Math.abs(tilt)):nose
  }
  // Camera-only head compliance. The fast response tracks gust/load; the
  // slow response recentres so steady wind does not become a permanent tilt.
  const headMotion=stunts?{r:0,p:0,y:0,cr:0,cp:0,cy:0}:null
  function updateHeadMotion(rest){
    if(!headMotion)return
    const h=headMotion
    const gx=airX-wind.x,gz=airZ-wind.z
    const side=gx*Math.cos(yaw)-gz*Math.sin(yaw)
    const fore=-gx*Math.sin(yaw)-gz*Math.cos(yaw)
    const r=rest?0:clamp(side*.026,-.13,.13)
    const p=rest?0:clamp(fore*.019-acceleration.y*.0035,-.10,.10)
    const y=rest?0:clamp(side*.010,-.052,.052)
    h.r=mix(h.r,r,.32);h.p=mix(h.p,p,.32);h.y=mix(h.y,y,.32)
    h.cr=mix(h.cr,r,.073);h.cp=mix(h.cp,p,.073);h.cy=mix(h.cy,y,.073)
  }
  function stuntView(body,steady){
    if(!stunts||steady)return body
    const roll=stunts.roll,flip=stunts.flip
    const q=roll||flip?rotationProduct(body,quaternion(0,flip,roll)):body
    return stunts.poseSign<0?q.map(x=>-x):q
  }
  function pilotMount(steady=false){
    const airborne=!grounded,nose=airborne?thrustNose():0
    const neutral=mountedView(yaw,nose,airborne?bank:0)
    const bob=airborne||steady?{x:0,z:0,height:0}:strideCamera(stride,Math.hypot(v.x,v.z),yaw)
    return {airborne,nose,neutral,airframe:stuntView(neutral,false),
      reference:[x+bob.x,walk?y+eyeLift+bob.height:y,z+bob.z]}
  }
  function wingTouches(x,y,z,nose,roll){
    const root=rotationProduct(quaternion(yaw,0,0),quaternion(0,nose,roll))
    const [qx,qy,qz,qw]=root,half=1.09
    const tipX=half*(1-2*(qy*qy+qz*qz)),tipY=half*2*(qx*qy+qz*qw),tipZ=half*2*(qx*qz-qy*qw)
    return y+tipY<=upper(x+tipX,z+tipZ)+.08||y-tipY<=upper(x-tipX,z-tipZ)+.08
  }
  return Object.freeze({
    start:origin,environment:env,profile,wind,
    get tick(){return tick},
    get grounded(){return grounded},
    readPointer(out){
      out.grounded=grounded;out.yaw=yaw;out.aimYaw=aimYaw
      out.aimPitch=grounded?groundPitch:aimPitch;out.headYaw=headYaw;out.headPitch=headPitch
    },
    step(input){
      const [elevate,lean,boost,brakeBits,ax,ay,lx,ly,look,space=0,mode=0,gesture=0]=inputPacket(input,profile)
      const aimX=pointer?0:ax,aimY=pointer?0:ay,lookX=pointer?0:lx,lookY=pointer?0:ly
      rightLook=Boolean(look)
      if(pointer){
        if(grounded){
          if(ax!==null)yaw=ax
          if(ay!==null)groundPitch=clamp(ay,-.78,.72)
        }else{
          if(ax!==null){aimYaw=ax;aimEngaged=true}
          if(ay!==null)aimPitch=ay
        }
        if(lx!==null)headYaw=grounded?clamp(lx,-1.65,1.65):lx
        if(ly!==null)headPitch=grounded?clamp(ly,-.86,.86):ly
      }
      if(heldPack&&!boost){packBlocked=false;groundJet=false}
      if(directional){strideInput=mix(strideInput,lean/127,.16);pitchInput=mix(pitchInput,elevate/127,.16)}
      const fromGround=grounded,lookSign=mode===2?-1:1
      stunts?.step(gesture,fromGround,y-groundField(x,z),airSpeed,elevate,lean)
      if(stunts?.denial){stuntMessage=stunts.denial;stuntMessageUntil=tick+2*SIM_HZ}
      else if(grounded||stunts?.active)stuntMessageUntil=0
      const spinning=Boolean(stunts?.spinning),carve=stunts?.carve??0,tilt=stunts?.tilt??0
      const maneuverPitch=Boolean(spinning&&stunts.flip||tilt)
      if(walk){
        const jumpEdge=space===1&&!wasSpace
        wasSpace=Boolean(space)
        if(!space)spaceFromGround=false
        if(grounded){
          if(aimX)yaw=angle(yaw+aimX/127*3.35*DT)
          if(aimY)groundPitch=clamp(groundPitch+aimY/127*2.2*DT*lookSign,-.78,.72)
          aimYaw=yaw;aimPitch=groundPitch
          const canLift=boost===1&&!wasHeld&&(heldPack?!packBlocked&&fuelSeconds>=.23:
            (quick?fuelSeconds>=RECHARGE.minPulseSeconds:fuelSeconds>.045)&&
            (!directional||booster*Math.sin(groundPitch)>FIT.g+1))
          const canJump=jumpEdge&&Math.hypot(v.x,v.z)>=FOOT.jumpStart
          if(canLift||canJump){
            if(canLift){
              pulseLeft=Math.min(heldPack?boostCapacity:boostPulse,fuelSeconds);pulses++;liftOffs++
              groundJet=heldPack||!directional;v.y=directional?0:FOOT.jetKick
              if(heldPack)wasHeld=true // Don't count a second ignition on this same tick.
            }
            else{v.y=FOOT.jumpSpeed;jumps++}
            grounded=false;spaceFromGround=Boolean(space)
            aimPitch=heldPack&&canLift?clamp(Math.max(.30,groundPitch),.30,.72):clamp(groundPitch,-.58,directional?.72:.42);flightPitch=clamp(aimPitch,-.43,.30)
            pitch=0;stride=0
          }else{
            spaceFromGround=Boolean(space)
            if(rightLook){headYaw=clamp(headYaw+(lookX/127)*1.8*DT,-1.65,1.65);headPitch=clamp(headPitch+(lookY/127)*1.4*DT*lookSign,-.86,.86)}
            else{headYaw*=.948;headPitch*=.948}
            const ground=moveOnGround({x,z,vx:v.x,vz:v.z},domain,DT,groundField,yaw,-elevate/127,lean/127)
            x=ground.x;y=ground.y;z=ground.z
            v.x=ground.vx;v.z=ground.vz;v.y=0
            grounded=ground.walkable
            if(grounded)stride=mod(stride+ground.distance/FOOT.stepSpacing*Math.PI,Math.PI*2)
            else{stride=0;flightPitch=-.08}
            viewYaw=yaw;viewPitch=groundPitch
            eyeLift=mix(eyeLift,grounded?FOOT.walkEye:0,1-Math.exp(-7.2*DT))
            airSpeed=Math.hypot(v.x,v.z);gustSpeed=0;updraft=0;contact=false;boosting=false
            leftBrake=rightBrake=rollRate=yawRate=strafeSpeed=bank=pitch=0
            wasCarving=false
            if(directional)updateWingTuck(0)
            wasHeld=boost===1;charging(0);updateHeadMotion(true);tick++
            minHeight=Math.min(minHeight,y);maxHeight=Math.max(maxHeight,y)
            return
          }
        }
        const [gx,gz]=gust(x,y,z,tick*DT,Math.max(0,y-groundField(x,z)))
        airX=wind.x+gx;airZ=wind.z+gz;gustSpeed=Math.hypot(gx,gz)
      }
      const airbrakes=walk&&space&&!spaceFromGround?3:brakeBits
      if(legacy){
        if(aimX){aimYaw=angle((aimEngaged?aimYaw:yaw)+(aimX/127)*1.45*DT);aimEngaged=true}
        if(lean&&!rightLook&&aimEngaged)aimYaw=angle(aimYaw+(lean/127)*.86*DT)
        pitch=clamp(pitch+((elevate/127)*.66+(aimY/127)*.91)*DT,-.86,.65)
      }else{
        // Mouse specifies a persistent world bearing and glide angle. A/D
        // never feeds either target; holding RMB sends only head deltas.
        if(aimX){
          aimYaw=angle(yaw+clamp(angle(aimYaw-yaw)+(aimX/127)*2.8*DT,-1.35,1.35))
          aimEngaged=true
        }
        // The packet keeps the old mouse convention because on foot and
        // in RMB free-look a push still raises the view. Plane input instead
        // follows a yoke: pushing forward lowers the nose. A takeoff tick
        // consumes the input only once, in its original ground state.
        // Flight-only keeps all freelook and walking camera directions;
        // All also inverts the FPS/ground aim and RMB freelook.
        const aim=modeled&&fromGround?0:mode===0?aimY:-aimY
        const keys=modeled&&(fromGround||maneuverPitch)?0:elevate
        if(aim||keys)aimPitch=clamp(aimPitch+((aim/127)*2.2+(keys/127)*.72)*DT,-1.09,directional?.72:.42)
        const liftDemand=clamp((aimPitch-flightPitch)*1.55+(keys/127)*.23,-.86,.65)
        pitch=mix(pitch,liftDemand,1-Math.exp(-4.8*DT))
      }
      leftBrake=mix(leftBrake,(airbrakes&1)?1:0,DT*7.5)
      rightBrake=mix(rightBrake,(airbrakes&2)?1:0,DT*7.5)
      const brake=(leftBrake+rightBrake)*.5,differential=leftBrake-rightBrake
      if(directional){
        const rolling=spinning||stunts?.roll||stunts?.flip
        const overlap=carryMomentum?Math.max(Math.abs(carve),Math.abs(tilt)):0
        updateWingTuck(rolling?1-.65*overlap:carryMomentum?Math.max(0,-tilt)*.65:0)
      }
      const sideXBody=Math.cos(yaw),sideZBody=-Math.sin(yaw)
      let sideForce=legacy?0:clamp((-(lean/127)*6.6-strafeSpeed)*2.5,-7.6,7.6)
      if(spinning||carve)sideForce=clamp((-(lean/127)*6.6*(spinning?0:1-Math.abs(carve))-strafeSpeed)*2.5,-7.6,7.6)
      const stableHeading=!walk||Math.hypot(v.x,v.z)>8&&Math.hypot(v.x-airX,v.z-airZ)>5
      const airTrack=stableHeading?Math.atan2(-(v.x-airX-strafeSpeed*sideXBody),-(v.z-airZ-strafeSpeed*sideZBody)):yaw
      if(carve){
        const target=angle(yaw+Math.sign(carve)*(0.25+0.75*Math.abs(carve)))
        aimYaw=angle(aimYaw+angle(target-aimYaw)*Math.abs(carve)*.25)
      }else if(wasCarving&&(pointer?ax===null:!aimX)){
        // Holding A/D aims the bank. On release retain the new actual
        // heading; do not keep steering toward a synthetic yaw target.
        aimYaw=airTrack
      }
      wasCarving=Boolean(carve)
      const error=angle(aimYaw-airTrack)
      const steer=legacy?(aimEngaged?clamp(angle(aimYaw-yaw)*.9,-.55,.55):0):
        clamp(error*3.5-Math.sin(bank)*.48,-.67,.67)
      let bankCommand=clamp((legacy?(lean/127)*.82:0)+differential*.22+steer,-.88,.88)
      if(carve)bankCommand=mix(bankCommand,Math.sign(carve)*1.07,carryMomentum?Math.sqrt(Math.abs(carve)):Math.abs(carve))
      rollRate+=((bankCommand-bank)*14.4-rollRate*4.9)*DT
      const hardLimit=carve||stunts&&Math.abs(bank)>.92?1.14:.92
      bank=clamp(bank+rollRate*DT,-hardLimit,hardLimit)
      // RMB camera motion has no effect on force, desired heading or trim.
      // Releasing blends to body view rather than steering toward the offset.
      if(rightLook){
        const neckYaw=directional?2.74:1.65
        headYaw=clamp(headYaw+(lookX/127)*1.8*DT,-neckYaw,neckYaw)
        headPitch=clamp(headPitch+(lookY/127)*1.4*DT*lookSign,directional?-1.44:-.86,.86)
      }else{headYaw*=.948;headPitch*=.948;}
      if(heldPack&&!boost)pulseLeft=0
      if(boost===1&&!wasHeld&&pulseLeft<=0&&(heldPack?!packBlocked&&fuelSeconds>=RECHARGE.minPulseSeconds:quick?fuelSeconds>=RECHARGE.minPulseSeconds:fuelSeconds>1e-9)){
        pulseLeft=Math.min(heldPack?boostCapacity:boostPulse,fuelSeconds);pulses++;if(walk)groundJet=false
      }
      wasHeld=boost===1
      const burn=walk&&pulseLeft<1e-9?0:Math.min(DT,pulseLeft,fuelSeconds)
      fuelSeconds=Math.max(0,fuelSeconds-burn);pulseLeft=Math.max(0,pulseLeft-burn)
      if(heldPack&&fuelSeconds<1e-9)fuelSeconds=0
      if(walk&&pulseLeft<1e-9)pulseLeft=0
      if(heldPack&&boost&&pulseLeft===0){packBlocked=true;groundJet=false}
      boosting=burn>1e-9
      if(boosting)boostTicks++
      charging(burn)
      updraft=wind.vertical(x,y,z)
      if(updraft>3)updraftTicks++
      // The independent lateral command is still integrated into world
      // momentum. Key-induced sideslip is not mistaken for a yaw request.
      const rx=legacy?v.x-airX:v.x-airX-strafeSpeed*sideXBody,ry=v.y-updraft,
        rz=legacy?v.z-airZ:v.z-airZ-strafeSpeed*sideZBody
      airSpeed=Math.max(.001,Math.hypot(rx,ry,rz))
      const dx=rx/airSpeed,dy=ry/airSpeed,dz=rz/airSpeed
      const h=Math.max(.000001,Math.hypot(dx,dz)),turnDirection=stableHeading?Math.atan2(-rx,-rz):yaw
      yawRate+=(differential*1.9-yawRate*4.1)*DT
      yaw=angle(yaw+clamp(angle(turnDirection-yaw)*2.2+yawRate,-1.9,1.9)*DT)
      // Air-relative unit lift direction, then bank about the air velocity.
      const ux=-dx*dy/h,uy=h,uz=-dz*dy/h,sideX=-dz/h,sideZ=dx/h
      const forceBank=spinning?bank+stunts.roll:bank
      // Unfurl into the driven bank near the end of a held roll. Retain
      // the existing momentum, and blend lift away from the old inverted
      // wing while the visual rotation finishes.
      const rollExit=carryMomentum&&spinning&&carve?1-stunts.loopWeight:0
      const cb=rollExit?mix(Math.cos(forceBank),Math.cos(bank),rollExit):Math.cos(forceBank)
      const sb=rollExit?mix(Math.sin(forceBank),Math.sin(bank),rollExit):Math.sin(forceBank)
      const lX=ux*cb-sideX*sb,lY=uy*cb,lZ=uz*cb-sideZ*sb
      let cL=clamp(trim.liftArea+pitch*.34,.045,.61)
      let extraDrag=0,liftScale=1
      const flipping=spinning&&stunts.flip
      if(flipping){
        // Lift follows the wing through an overturn and drops for a
        // broadside suit. Extra profile drag spends air-relative energy.
        const broadside=Math.sin(stunts.flip)
        liftScale=Math.cos(stunts.flip)*(.35+.65*Math.abs(Math.cos(stunts.flip)))
        extraDrag=.16*broadside*broadside
      }
      if(tilt&&(!flipping||carryMomentum)){
        const weight=Math.abs(tilt)
        // High incidence stalls the wing. A flared, upright suit offers
        // more drag to the forward air than the tucked downward dive.
        const flare=tilt>0?Math.sin(weight*Math.PI):0
        const poiseLift=mix(cL,tilt>0?.11:.048,weight)+.43*flare*flare
        const poiseDrag=(tilt>0?.54:.15)*weight*weight
        if(carryMomentum&&flipping){
          const entry=1-stunts.loopWeight
          cL=mix(cL,poiseLift,entry);liftScale=mix(liftScale,1,entry);extraDrag=mix(extraDrag,poiseDrag,entry)
        }else{cL=poiseLift;extraDrag=poiseDrag}
      }else if(carve&&!flipping){
        // A coordinated turn increases the aerodynamic load as bank
        // builds. The centripetal force is still lift, not a forced yaw.
        cL=Math.min(.78,cL*(1+.9*Math.abs(carve)))
      }
      const {lift,induced,parasite}=forces(airSpeed,cL)
      const l=liftScale===1?lift/FIT.mass:lift*liftScale/FIT.mass
      let drag=(induced+parasite+FIT.density*airSpeed*airSpeed*.059*brake)/FIT.mass
      if(extraDrag)drag+=FIT.density*airSpeed*airSpeed*extraDrag/FIT.mass
      // Unequal wing drag adds a real side force in addition to the yaw/roll
      // moments, not a camera-only kick or a velocity multiplier.
      const lateral=FIT.density*airSpeed*airSpeed*.012*differential/FIT.mass
      const fX=-Math.sin(yaw),fZ=-Math.cos(yaw)
      let thrust=(walk&&groundJet?FOOT.groundJet:surf?domain.convective.boostThrust:14)*(burn/DT)
      let thrustForward=.62,thrustUp=.7846018
      if(directional&&thrust){
        thrust=booster*(burn/DT)
        const direction=thrustNose(tilt)+(stunts?.flip??0)
        thrustForward=Math.cos(direction);thrustUp=Math.sin(direction)
        if(heldPack&&groundJet){
          const near=clamp(1-Math.max(0,y-groundField(x,z))/11,0,1)
          // Arcade ground-pressure assist: strongest at contact, fading
          // continuously by 11 m AGL. Ordinary in-air thrust is unchanged.
          const cushion=near*near*(3-2*near)
          thrustUp=mix(thrustUp,Math.max(thrustUp,1.55),cushion)
          thrustForward*=1-.20*cushion
          if(near===0)groundJet=false
        }
      }else if(thrust&&tilt>0){
        const jetPitch=mix(Math.atan2(thrustUp,thrustForward),1.48,tilt)
        thrustForward=Math.cos(jetPitch);thrustUp=Math.sin(jetPitch)
        // Use the short lift nozzle only when fully flared. Fuel, recharge,
        // edge-triggered Shift and pulse length are unchanged.
        if(!groundJet)thrust=mix(thrust,VERTICAL_PACK*(burn/DT),tilt*tilt)
      }
      acceleration.x=l*lX-drag*dx+thrust*fX*thrustForward-lateral*sideX
      acceleration.y=l*lY-drag*dy-FIT.g+thrust*thrustUp
      acceleration.z=l*lZ-drag*dz+thrust*fZ*thrustForward-lateral*sideZ
      if(!legacy){acceleration.x+=sideForce*sideXBody;acceleration.z+=sideForce*sideZBody;strafeSpeed+=sideForce*DT}
      integrateVelocity(v,acceleration,DT)
      if(!boosting&&updraft>3&&v.y>.2)positiveThermalTicks++
      flightPitch=Math.asin(clamp(dy,-1,1))
      const nx=clamp(x+v.x*DT,...domain.x),nz=clamp(z+v.z*DT,...domain.z),laneFloor=upper(nx,nz)+env.groundClearance
      const ny=clamp(y+v.y*DT,Math.max(1.25,domain.y[0]),domain.y[1])
      if(walk){
        const hit=meetTerrain({x,y,z},{x:nx,y:ny,z:nz},v,groundField)
        x=hit.x;y=hit.y;z=hit.z;contact=hit.contact
        if(hit.landed){
          grounded=true;landings++;groundPitch=clamp(viewPitch,-.70,.62)
          spaceFromGround=Boolean(space);pulseLeft=0;groundJet=false;stride=0
          if(heldPack&&boost)packBlocked=true
        }
      }else{
        if(laneFloor>y+1.2){v.x*=.43;v.z*=.43;v.y=Math.max(0,v.y);contact=true}
        else{x=nx;z=nz;y=Math.max(ny,laneFloor);contact=ny<laneFloor;if(contact){v.y=Math.max(0,v.y);v.x*=.97;v.z*=.97;}}
      }
      if(!contact&&(spinning||carve||tilt)&&wingTouches(x,y,z,viewPitch+stunts.flip,forceBank)){
        wingContacts++;contact=true;v.x*=.82;v.z*=.82;v.y=Math.max(-3.4,v.y)
      }
      if(contact){
        contactTicks++;if(!legacy)strafeSpeed*=laneFloor>y+1.2?.43:.97
        stunts?.interrupt()
      }
      if(!legacy){
        const nextYaw=angle(yaw+clamp(angle(aimYaw-yaw)*.60,-.44,.44))
        const nextPitch=clamp(flightPitch+pitch*.43+clamp((aimPitch-flightPitch)*.56,-.29,.29),-1.35,1)
        const follow=1-Math.exp(-5.9*DT)
        viewYaw=angle(viewYaw+angle(nextYaw-viewYaw)*follow);viewPitch=mix(viewPitch,nextPitch,follow)
      }
      if(walk)eyeLift=mix(eyeLift,grounded?FOOT.walkEye:0,1-Math.exp(-7.2*DT))
      if(y>=domain.y[1])v.y=Math.min(v.y,0)
      minHeight=Math.min(minHeight,y);maxHeight=Math.max(maxHeight,y)
      updateHeadMotion(grounded||contact)
      tick++
    },
    pose(steady=false,liveView=false,followTrick=!steady,preview=null){
      // The display may refresh between solver steps. Use any newer input
      // immediately without committing a pose or advancing the recorder.
      const neckYaw=preview?.headYaw??headYaw,neckPitch=preview?.headPitch??headPitch
      const head=(liveView?mountedView:quaternion)(neckYaw,neckPitch,0)
      if(grounded){
        const bob=liveView&&steady?{x:0,z:0,height:0,roll:0}:strideCamera(stride,Math.hypot(v.x,v.z),yaw),poise=stunts?.cameraTilt??0
        const heading=preview?.yaw??yaw,tilt=preview?.pitch??groundPitch
        const groundView=poise?mix(tilt,Math.sign(poise)*(steady?.73:1.49),Math.abs(poise)):tilt
        const body=(liveView?mountedView:quaternion)(heading,groundView,bob.roll)
        const orientation=liveView&&!stunts?.active?mountedView(heading+neckYaw,clamp(groundView+neckPitch,-1.,1.05),bob.roll):rotationProduct(stuntView(body,!followTrick),head)
        const reference=[x+bob.x,y+eyeLift+bob.height,z+bob.z]
        if(!liveView)return [...reference,...orientation,53.13010419938223]
        const mount=pilotMount(steady)
        const {eye}=mountPilotEye(reference,mount.neutral,mount.airframe,orientation,false)
        return [...eye,...orientation,53.13010419938223]
      }
      const poise=stunts?.cameraTilt??0,carve=stunts?.cameraCarve??0
      const dynamic=liveView&&!steady
      // The live eye is attached to the moving suit, not the mouse aim ray.
      // Keep enough lead to see the turn coming; free look is applied last.
      const cameraYaw=dynamic?angle(yaw+angle(viewYaw-yaw)*.62):viewYaw
      const trackPitch=dynamic?mix(viewPitch,clamp(flightPitch+pitch*.55,-1.35,1),.54):viewPitch
      const cameraPitch=poise?mix(trackPitch,Math.sign(poise)*(steady?.73:1.49),Math.abs(poise)):trackPitch
      const visualBank=liveView?bank*(steady?.18:.62+.30*Math.abs(carve)):
        bank*(carve&&!steady?.23+.52*Math.abs(carve):.23)
      const body=legacy&&!liveView?quaternion(yaw,clamp(flightPitch+pitch*.43,-1.35,1),-bank*.75):(liveView?mountedView:quaternion)(cameraYaw,cameraPitch,visualBank)
      const mount=liveView?pilotMount():null
      let mounted=stuntView(body,!followTrick)
      if(dynamic&&headMotion){
        // Local buffeting rides with the suit through the inversion. Taper
        // during the fastest turns so the stunt remains easy to read.
        const h=headMotion,w=stunts?.spinning ? .28 : 1
        mounted=rotationProduct(mounted,quaternion((h.y-h.cy)*w,(h.p-h.cp)*w,(h.r-h.cr)*w))
      }
      const orientation=rotationProduct(mounted,head)
      const eye=mount?mountPilotEye(mount.reference,mount.neutral,mount.airframe,orientation,true).eye:[x,walk?y+eyeLift:y,z]
      return [...eye,...orientation,53.13010419938223]},

    // Visual body packet deliberately excludes neck/free-look offsets.
    // A live overlay can use the same axis as thrust without feeding pose back into flight.
    stuntNotice(){return tick<stuntMessageUntil?stuntMessage:null},
    showFlyer(){return rightLook||Math.abs(headYaw)>.08||Math.abs(headPitch)>.08},
    flyerState(steady=false){
      const {airborne,nose,neutral,airframe,reference}=pilotMount(steady)
      const mounted=mountPilotEye(reference,neutral,airframe,airframe,airborne)
      return {orientation:airframe,airborne,pitch:nose,bank,strafe:strideInput,modelOrigin:mounted.modelOrigin,referenceEye:mounted.referenceEye,
        pitchInput,seconds:tick*DT,gust:gustSpeed,airspeed:airSpeed,boosting,
        wingTuck:grounded?0:wingTuck,wingFlare:grounded?0:(leftBrake+rightBrake)*.5,
        groundStride:stride,groundSpeed:grounded?Math.hypot(v.x,v.z):0}
    },
    snapshot(){return {tick,seconds:tick*DT,position:[x,y,z],yaw,pitch,bank,velocity:[v.x,v.y,v.z],airSpeed,aimYaw,...(!legacy&&{aimPitch,strafeSpeed}),aimEngaged,rightLook,head:[headYaw,headPitch],airbrakes:[leftBrake,rightBrake],rollRate,yawRate,
      ...(directional?{directionalBoost:true}:null),
      fuel:fuelSeconds/boostCapacity,updraft,boosting,contact,contactTicks,boostTicks,pulses,updraftTicks,positiveThermalTicks,minHeight,maxHeight,
      ...(stunts?{aerobatics:stunts.snapshot(),wingContacts}:null),
      ...(walk?{grounded,groundSpeed:grounded?Math.hypot(v.x,v.z):0,jumps,liftOffs,landings,chargeCooldown,gustSpeed,stride:grounded?stride:0}:null),
      ...(quick?{jetpack:{...(heldPack?{continuous:true,launchMinimum:.23}:null),needsRelease:heldPack?packBlocked:wasHeld,remainingPulse:pulseLeft,availablePulse:Math.min(heldPack?boostCapacity:boostPulse,fuelSeconds),
        minimumPulse:RECHARGE.minPulseSeconds,fullPulse:boostPulse,cells:fuelSeconds/boostPulse}}:null)}}
  })
}

// Project the *same* world aim ray used by the physics into the actual
// camera (including roll/inertia). Plain values keep the HUD deterministic.
export function projectAim(pose,aimYaw,aimPitch,aspect=16/9){
  if(!Number.isFinite(aimPitch))return null
  const [,,,x,y,z,w,fov]=pose,c=Math.cos(aimPitch)
  const dir=[-Math.sin(aimYaw)*c,Math.sin(aimPitch),-Math.cos(aimYaw)*c,0]
  const [rx,ry,rz]=rotationProduct(rotationProduct([-x,-y,-z,w],dir),[x,y,z,w])
  const f=1/Math.tan(fov*Math.PI/360),depth=Math.max(.025,-rz)
  const nx=rx*f/(depth*aspect),ny=ry*f/depth
  return {x:.5+.5*clamp(nx,-.94,.94),y:.5-.5*clamp(ny,-.90,.90),edge:rz>=0||Math.abs(nx)>.94||Math.abs(ny)>.90}
}
