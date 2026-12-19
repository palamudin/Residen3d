// Metres in the published low-poly GLB. The eye is in front of the skull
// joint. In glide the neck brings the head upright relative to flight while
// the torso goes prone. Keep the eye and first-person mesh on the same rig.
export const PILOT_EYE=Object.freeze([0,1.5722450723,-.2667156069])
export const PILOT_SKULL=Object.freeze([0,1.5216399969,-.0767800226])
export const PILOT_NECK=Object.freeze([0,1.4239199037,-.0540950078])
const torso=[0,1.06,-.06]
const add=(a,b)=>a.map((v,i)=>v+b[i])
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const bindEyeOffset=sub(PILOT_EYE,PILOT_SKULL)
const eyeFromSkull=[0,.032,-.090]
const jointFit=sub(bindEyeOffset,eyeFromSkull)
const prone=([x,y,z])=>[x,z,-y]
const liftHead=([x,y,z])=>[x,-z,y]
const walkSkull=add(sub(PILOT_SKULL,torso),add(jointFit,[0,.105,0]))
const glideSkull=add(prone(sub(add(PILOT_NECK,liftHead(sub(PILOT_SKULL,PILOT_NECK))),torso)),add(jointFit,[0,.16,-.025]))

function rotated([x,y,z,w],[a,b,c]){
  const dx=2*(y*c-z*b),dy=2*(z*a-x*c),dz=2*(x*b-y*a)
  return [a+w*dx+y*dz-z*dy,b+w*dy+z*dx-x*dz,c+w*dz+x*dy-y*dx]
}
export function mountPilotEye(reference,unrolled,airframe,head,airborne){
  const skullOffset=airborne?glideSkull:walkSkull
  // Reference is the neutral spawn eye. Keep the torso pivot fixed there
  // while the stunt rotates the torso and freelook rotates only the skull.
  const center=sub(reference,rotated(unrolled,add(skullOffset,eyeFromSkull)))
  const skull=add(center,rotated(airframe,skullOffset))
  const modelCenter=airborne?prone(torso):torso
  return {eye:add(skull,rotated(head,eyeFromSkull)),skull,
    modelOrigin:sub(center,rotated(airframe,modelCenter)),referenceEye:reference}
}
