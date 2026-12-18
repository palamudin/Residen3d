import {FIT,optimum,forces,trimAtSpeed} from './aero.mjs'
import {createWind} from './wind.mjs'
import {integrateVelocity} from './integrator.mjs'
// Fixed-tick gameplay flight with the paper's air-relative lift/drag split.
// Wind-driven pockets and the short thruster tune a game, not a flight trainer.
export const SIM_HZ=120
export const DT=1/SIM_HZ
export const LEGACY_PROFILE='ridge-wing-flight/v3'
export const PROFILE='ridge-wing-flight/v4'
export const SURF_PROFILE='ridge-wing-flight/v5'
export const validProfile=p=>p===PROFILE||p===LEGACY_PROFILE||p===SURF_PROFILE
export const RIDGE_REV='30f8c61b7792fc2c0132566a1474a122bf1fc036'
export const MAX_TICKS=SIM_HZ*300
const trim=optimum()
const boostCapacity=2.4,boostPulse=.8
export const DEFAULT_ENV=Object.freeze({seed:519,windSpeed:8.2,windYaw:.82,thermalStrength:1,groundClearance:1.25,
  skyStart:0,water:'original Ridge sea',hydrology:'original deterministic Ridge visual state; no tracked ground water or custom patches'})
export const DEFAULT_START=Object.freeze({x:0,y:187,z:0,yaw:0,pitch:0,bank:0,speed:trim.V,fuel:1})
export const RIDGE_DOMAIN=Object.freeze({id:RIDGE_REV,start:DEFAULT_START,environment:DEFAULT_ENV,x:[-860,850],y:[1,330],z:[-2900,380]})
export const IDLE=Object.freeze([0,0,0,0,0,0,0,0,0])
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
export function validateStart(input,domain=RIDGE_DOMAIN){
  const s={...domain.start,...input}
  const bounded=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
  if(!bounded(s.x,...domain.x)||!bounded(s.z,...domain.z)||!bounded(s.y,...domain.y)||!bounded(s.yaw,-Math.PI*2,Math.PI*2)||
    !bounded(s.pitch,-.86,.65)||!bounded(s.bank,-.9,.9)||!bounded(s.speed,12,75)||!bounded(s.fuel,0,1))throw Error('Unsupported wingsuit start state')
  return Object.freeze(Object.fromEntries(Object.keys(DEFAULT_START).map(k=>[k,s[k]])))
}
// [pitch, strafe (v3: bank), boost, brake bits, aim yaw/pitch, look yaw/pitch, right-look].
export function inputPacket(input){
  if(!input||input.length!==9||!flag(input[2],1)||!flag(input[8],1)||!Number.isInteger(input[3])||input[3]<0||input[3]>3)throw Error('Invalid boost, camera or airbrake command')
  if(input[8]&&(input[4]||input[5])||!input[8]&&(input[6]||input[7]))throw Error('Aim and right-drag view inputs cannot both control an aircraft tick')
  for(const i of [0,1,4,5,6,7])if(!Number.isInteger(input[i])||Math.abs(input[i])>127)throw Error('Invalid flight command axis')
  return input
}
function quaternion(yaw,pitch,roll){
  const x=pitch*.5,y=yaw*.5,z=roll*.5
  const [c1,c2,c3]=[Math.cos(x),Math.cos(y),Math.cos(z)], [s1,s2,s3]=[Math.sin(x),Math.sin(y),Math.sin(z)]
  return [s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3-s1*s2*c3,c1*c2*c3+s1*s2*s3]
}
function rotationProduct(p,q){
  const [x,y,z,w]=p,[a,b,c,d]=q
  return [x*d+w*a+y*c-z*b,y*d+w*b+z*a-x*c,z*d+w*c+x*b-y*a,w*d-x*a-y*b-z*c]
}
export function createPilot({heightAt,domain=RIDGE_DOMAIN,environment=domain.environment,start=domain.start,profile=PROFILE}={}){
  if(!validProfile(profile))throw Error('Unsupported flight controller')
  const legacy=profile===LEGACY_PROFILE,surf=profile===SURF_PROFILE
  if(surf&&!domain.convective)throw Error('This flight needs a compatible coast thermals profile')
  if(typeof heightAt!=='function')throw Error('Flight needs the same authoritative surface height lookup')
  const env=validateEnvironment(environment,domain),origin=validateStart(start,domain),initial=trimAtSpeed(origin.speed)
  const upper=(x,z)=>{const y=heightAt(x,z);return Number.isFinite(y)?Math.max(0,y):0}
  const wind=createWind(env,upper,domain.thermal,surf?domain.convective:null),airX=wind.x,airZ=wind.z
  let tick=0,x=origin.x,y=Math.max(origin.y,upper(origin.x,origin.z)+env.groundClearance),z=origin.z
  let yaw=origin.yaw,pitch=origin.pitch,bank=origin.bank
  const v={x:-Math.sin(yaw)*initial.horizontalSpeed+airX,z:-Math.cos(yaw)*initial.horizontalSpeed+airZ,y:-initial.sink}
  const acceleration={x:0,y:0,z:0}
  let fuelSeconds=origin.fuel*boostCapacity,pulseLeft=0,wasHeld=false
  let leftBrake=0,rightBrake=0,rollRate=0,yawRate=0,headYaw=0,headPitch=0,aimYaw=origin.yaw,aimEngaged=false,rightLook=false
  let updraft=0,boosting=false,contact=false,contactTicks=0,boostTicks=0,pulses=0,updraftTicks=0,positiveThermalTicks=0,minHeight=y,maxHeight=y
  let airSpeed=origin.speed,flightPitch=-Math.asin(initial.s)
  let aimPitch=flightPitch+pitch*.43,strafeSpeed=0,viewYaw=yaw,viewPitch=aimPitch
  return Object.freeze({
    start:origin,environment:env,profile,wind,
    get tick(){return tick},
    step(input){
      const [elevate,lean,boost,airbrakes,aimX,aimY,lookX,lookY,look]=inputPacket(input)
      rightLook=Boolean(look)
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
        if(aimY||elevate)aimPitch=clamp(aimPitch+((aimY/127)*2.2+(elevate/127)*.72)*DT,-1.09,.42)
        const liftDemand=clamp((aimPitch-flightPitch)*1.55+(elevate/127)*.23,-.86,.65)
        pitch=mix(pitch,liftDemand,1-Math.exp(-4.8*DT))
      }
      leftBrake=mix(leftBrake,(airbrakes&1)?1:0,DT*7.5)
      rightBrake=mix(rightBrake,(airbrakes&2)?1:0,DT*7.5)
      const brake=(leftBrake+rightBrake)*.5,differential=leftBrake-rightBrake
      const sideXBody=Math.cos(yaw),sideZBody=-Math.sin(yaw)
      const sideForce=legacy?0:clamp((-(lean/127)*6.6-strafeSpeed)*2.5,-7.6,7.6)
      const airTrack=Math.atan2(-(v.x-airX-strafeSpeed*sideXBody),-(v.z-airZ-strafeSpeed*sideZBody))
      const error=angle(aimYaw-airTrack)
      const steer=legacy?(aimEngaged?clamp(angle(aimYaw-yaw)*.9,-.55,.55):0):
        clamp(error*3.5-Math.sin(bank)*.48,-.67,.67)
      const bankCommand=clamp((legacy?(lean/127)*.82:0)+differential*.22+steer,-.88,.88)
      rollRate+=((bankCommand-bank)*14.4-rollRate*4.9)*DT
      bank=clamp(bank+rollRate*DT,-.92,.92)
      // RMB camera motion has no effect on force, desired heading or trim.
      // Releasing blends to body view rather than steering toward the offset.
      if(rightLook){
        headYaw=clamp(headYaw+(lookX/127)*1.8*DT,-1.65,1.65)
        headPitch=clamp(headPitch+(lookY/127)*1.4*DT,-.86,.86)
      }else{headYaw*=.948;headPitch*=.948;}
      if(boost===1&&!wasHeld&&pulseLeft<=0&&fuelSeconds>1e-9){pulseLeft=Math.min(boostPulse,fuelSeconds);pulses++}
      wasHeld=boost===1
      const burn=Math.min(DT,pulseLeft,fuelSeconds)
      fuelSeconds=Math.max(0,fuelSeconds-burn);pulseLeft=Math.max(0,pulseLeft-burn)
      boosting=burn>1e-9
      if(boosting)boostTicks++
      updraft=wind.vertical(x,y,z)
      if(updraft>3)updraftTicks++
      // The independent lateral command is still integrated into world
      // momentum. Key-induced sideslip is not mistaken for a yaw request.
      const rx=legacy?v.x-airX:v.x-airX-strafeSpeed*sideXBody,ry=v.y-updraft,
        rz=legacy?v.z-airZ:v.z-airZ-strafeSpeed*sideZBody
      airSpeed=Math.max(.001,Math.hypot(rx,ry,rz))
      const dx=rx/airSpeed,dy=ry/airSpeed,dz=rz/airSpeed
      const h=Math.max(.000001,Math.hypot(dx,dz)),turnDirection=Math.atan2(-rx,-rz)
      yawRate+=(differential*1.9-yawRate*4.1)*DT
      yaw=angle(yaw+clamp(angle(turnDirection-yaw)*2.2+yawRate,-1.9,1.9)*DT)
      // Air-relative unit lift direction, then bank about the air velocity.
      const ux=-dx*dy/h,uy=h,uz=-dz*dy/h,sideX=-dz/h,sideZ=dx/h
      const cb=Math.cos(bank),sb=Math.sin(bank)
      const lX=ux*cb-sideX*sb,lY=uy*cb,lZ=uz*cb-sideZ*sb
      const cL=clamp(trim.liftArea+pitch*.34,.045,.61)
      const {lift,induced,parasite}=forces(airSpeed,cL)
      const l=lift/FIT.mass,drag=(induced+parasite+FIT.density*airSpeed*airSpeed*.059*brake)/FIT.mass
      // Unequal wing drag adds a real side force in addition to the yaw/roll
      // moments, not a camera-only kick or a velocity multiplier.
      const lateral=FIT.density*airSpeed*airSpeed*.012*differential/FIT.mass
      const thrust=(surf?domain.convective.boostThrust:14)*(burn/DT),fX=-Math.sin(yaw),fZ=-Math.cos(yaw)
      acceleration.x=l*lX-drag*dx+thrust*fX*.62-lateral*sideX
      acceleration.y=l*lY-drag*dy-FIT.g+thrust*.7846018
      acceleration.z=l*lZ-drag*dz+thrust*fZ*.62-lateral*sideZ
      if(!legacy){acceleration.x+=sideForce*sideXBody;acceleration.z+=sideForce*sideZBody;strafeSpeed+=sideForce*DT}
      integrateVelocity(v,acceleration,DT)
      if(!boosting&&updraft>3&&v.y>.2)positiveThermalTicks++
      flightPitch=Math.asin(clamp(dy,-1,1))
      const nx=clamp(x+v.x*DT,...domain.x),nz=clamp(z+v.z*DT,...domain.z),laneFloor=upper(nx,nz)+env.groundClearance
      const ny=clamp(y+v.y*DT,Math.max(1.25,domain.y[0]),domain.y[1])
      if(laneFloor>y+1.2){v.x*=.43;v.z*=.43;v.y=Math.max(0,v.y);contact=true}
      else{x=nx;z=nz;y=Math.max(ny,laneFloor);contact=ny<laneFloor;if(contact){v.y=Math.max(0,v.y);v.x*=.97;v.z*=.97;}}
      if(contact){contactTicks++;if(!legacy)strafeSpeed*=laneFloor>y+1.2?.43:.97}
      if(!legacy){
        const nextYaw=angle(yaw+clamp(angle(aimYaw-yaw)*.60,-.44,.44))
        const nextPitch=clamp(flightPitch+pitch*.43+clamp((aimPitch-flightPitch)*.56,-.29,.29),-1.35,1)
        const follow=1-Math.exp(-5.9*DT)
        viewYaw=angle(viewYaw+angle(nextYaw-viewYaw)*follow);viewPitch=mix(viewPitch,nextPitch,follow)
      }
      if(y>=domain.y[1])v.y=Math.min(v.y,0)
      minHeight=Math.min(minHeight,y);maxHeight=Math.max(maxHeight,y)
      tick++
    },
    pose(){const body=legacy?quaternion(yaw,clamp(flightPitch+pitch*.43,-1.35,1),-bank*.75):quaternion(viewYaw,viewPitch,bank*.23),head=quaternion(headYaw,headPitch,0);
      return [x,y,z,...rotationProduct(body,head),53.13010419938223]},
    snapshot(){return {tick,seconds:tick*DT,position:[x,y,z],yaw,pitch,bank,velocity:[v.x,v.y,v.z],airSpeed,aimYaw,...(!legacy&&{aimPitch,strafeSpeed}),aimEngaged,rightLook,head:[headYaw,headPitch],airbrakes:[leftBrake,rightBrake],rollRate,yawRate,
      fuel:fuelSeconds/boostCapacity,updraft,boosting,contact,contactTicks,boostTicks,pulses,updraftTicks,positiveThermalTicks,minHeight,maxHeight}}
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
