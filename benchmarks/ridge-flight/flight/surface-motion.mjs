// World contact and walkability use the same terrain height as the flying
// pilot and the rendered mesh. These are game tuning, not human biomechanics.
export const FOOT=Object.freeze({runSpeed:6.6,accel:15.7,brake:23.5,jumpSpeed:4.25,jumpStart:2.5,
  stepRise:.19,stepDrop:.24,maxGrade:.78,dropGrade:1.10,walkEye:.37,jetKick:5.6,groundJet:54,
  rechargeDelay:4.2,rechargeRate:.19,bobHeight:.028,bobSway:.016,stepSpacing:1.04})
const limit=(v,a,b)=>Math.min(b,Math.max(a,v))
const sat=x=>limit(x,0,1)
function slopeGate(rise,run){
  if(run<.000001)return true
  return rise<=FOOT.stepRise&&rise>=-FOOT.stepDrop&&rise/run<=FOOT.maxGrade&&rise/run>=-FOOT.dropGrade
}
export function moveOnGround(at,domain,dt,field,heading,longitudinal,lateral){
  const c=Math.cos(heading),s=Math.sin(heading),m=Math.hypot(longitudinal,lateral),n=Math.max(1,m)
  const target=[(-s*longitudinal-c*lateral)*FOOT.runSpeed/n,(-c*longitudinal+s*lateral)*FOOT.runSpeed/n]
  const dx=target[0]-at.vx,dz=target[1]-at.vz,need=Math.hypot(dx,dz)
  const scale=need>0?Math.min(1,dt*(m>0?FOOT.accel:FOOT.brake)/need):0
  let vx=at.vx+dx*scale,vz=at.vz+dz*scale,x=limit(at.x+vx*dt,...domain.x),z=limit(at.z+vz*dt,...domain.z)
  const from=field(at.x,at.z),next=field(x,z),rise=next-from,run=Math.hypot(x-at.x,z-at.z)
  if(slopeGate(rise,run))return {x,z,y:next,vx,vz,distance:run,walkable:true}
  // A sharp downward ledge lets momentum carry into flight. A wall or steep
  // cut uses the feasible axis as a sliding surface; it cannot teleport up.
  if(rise<0&&(rise<-FOOT.stepDrop||rise/Math.max(.000001,run)<-FOOT.dropGrade))
    return {x,z,y:from,vx,vz,distance:run,walkable:false}
  const east=field(x,at.z),north=field(at.x,z)
  const canX=slopeGate(east-from,Math.abs(x-at.x)),canZ=slopeGate(north-from,Math.abs(z-at.z))
  if(canX&&(!canZ||Math.abs(vx)>=Math.abs(vz)))return {x,z:at.z,y:east,vx,vz:0,distance:Math.abs(x-at.x),walkable:true}
  if(canZ)return {x:at.x,z,y:north,vx:0,vz,distance:Math.abs(z-at.z),walkable:true}
  return {x:at.x,z:at.z,y:from,vx:0,vz:0,distance:0,walkable:true}
}
export function meetTerrain(at,target,v,field){
  let {x,y,z}=target,ground=field(x,z)
  // Take the post-move floor. Near-vertical heightfield obstacles cannot
  // immediately displace the pilot upward; keep any workable slide axis.
  if(ground>at.y+.30&&y<ground){
    const xFloor=field(x,at.z),zFloor=field(at.x,z)
    const xOk=xFloor<=at.y+.30||y>=xFloor,zOk=zFloor<=at.y+.30||y>=zFloor
    if(xOk&&(!zOk||Math.abs(v.x)>=Math.abs(v.z))){z=at.z;ground=xFloor;v.z*=.26}
    else if(zOk){x=at.x;ground=zFloor;v.x*=.26}
    else{x=at.x;z=at.z;ground=field(x,z);v.x*=.32;v.z*=.32}
  }
  const contact=y<=ground+.000001
  const landed=contact&&v.y<=0
  if(contact)y=Math.max(y,ground)
  if(landed){
    v.y=0
    const speed=Math.hypot(v.x,v.z),carry=Math.min(.72,FOOT.runSpeed*1.12/Math.max(.001,speed))
    v.x*=carry;v.z*=carry
  }
  return {x,y,z,contact,landed}
}
export function strideCamera(phase,speed,yaw){
  const a=sat((speed-.28)/(FOOT.runSpeed-.28))
  const height=(.38-.62*Math.cos(phase*2))*FOOT.bobHeight*a*a
  const side=Math.sin(phase)*FOOT.bobSway*a
  return {x:Math.cos(yaw)*side,z:-Math.sin(yaw)*side,height,roll:Math.sin(phase)*.006*a}
}

function random(n){
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
export function flightTurbulence(seed){
  const tau=Math.PI*2,phase=Array.from({length:6},(_,i)=>tau*random(seed^Math.imul(i+1,0x9e3779b1)))
  const omega=tau/80
  return (x,y,z,t,agl)=>{
    const s=sat((agl-8)/57),gain=s*s*(3-2*s)
    // Three zero-mean horizontal gust bands, coherent over world space.
    // No separate camera shake and no second vertical term over thermal wind.
    const a=11*t*omega+x*.016+z*.019+y*.004,b=23*t*omega-x*.024+z*.027-y*.006,c=41*t*omega+x*.041-z*.035+y*.007
    return [gain*(1.39*Math.sin(a+phase[0])+.91*Math.sin(b+phase[1])+.53*Math.sin(c+phase[2])),
      gain*(1.42*Math.sin(a+phase[3])+.87*Math.sin(b+phase[4])+.55*Math.sin(c+phase[5]))]
  }
}
