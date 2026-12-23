// Free Drive only. Follow a braking envelope with a crawl over the last
// metre. The pilot still owns steering, and may call for stronger braking.
function approachRoadEnd(car,road,gravel,input){
 const dir=car.direction,left=dir>0?road.lengthMeters-car.s:car.s;
 if(!input.pilot||left>300||car.gear<1||car.wrecked||car.crashing||
    car.impactBlend||Math.cos(car.yaw)*dir<.65)return input;
 if(left===0){
  input.throttle=input.wheelAngle=input.steer=0;input.brake=.2;
  return input
 }
 const stop=gravel?3.9:5.35;
 const target=Math.sqrt(1.44+2*stop*Math.max(0,left-1));
 const error=target-car.speed;
 if(error<2.6){
  const resistance=9.81*dir*(road(car.s).grade||0)+(gravel?.91:.21)+.00082*car.speed**2;
  const demand=3.8*error+resistance-stop*Math.min(1,Math.max(0,left-1));
  input.throttle=Math.min(input.throttle,Math.max(0,demand/10.8));
  input.brake=Math.max(input.brake,Math.min(.87,-demand/(gravel?7.5:11)));
 }
 return input
}

// Count 120 Hz ticks on this particular rigid body. Reset/recovery replaces
// the body, so it cannot inherit a pending turn from an earlier arrival.
function turnAtRoadEnd(car,road,gravel){
 const body=car.rigid;
 if(!body)return false;
 const out=car.direction,end=out>0?road.lengthMeters:0;
 // A parked tyre can creep a few microns on a cambered road. Require
 // exact contact to arm, then tolerate only that small settling motion.
 if(car.s!==end&&(!body.endTicks||Math.abs(car.s-end)>.0005)){
  if(body.endTicks)body.endTicks=0;
  return false
 }
 if(car.gear<1||Math.cos(car.yaw)*out<.72||
    car.wrecked||car.crashing||car.impactBlend||car.impact||car.grounded!==4||
    car.tumbleRoll||car.tumblePitch||car.lift||
    Math.abs(car.roll)>.12||Math.abs(car.pitch)>.15||Math.abs(car.yawRate)>.7||
    Math.abs(car.speed)>.03){
  body.endTicks=0;return false
 }
 // Arm only on crossing from inside, never on a spawn at the boundary.
 if(!body.endTicks){
  if((car.s-car.prevS)*out>0)body.endTicks=30;
  return false
 }
 car.s=end;
 if(--body.endTicks)return false;
 // Keep structure, wheel pressures, alignment offsets, driver settings and
 // all road history. Rebuild just the resting body in the new orientation.
 const lane=Math.max(0,(road(end).width||5.02)-1.1);
 car.x=car.prevX=Math.min(lane,Math.max(-lane,car.x));
 car.direction=-out;car.prevS=car.s;
 car.yaw=car.course=car.prevYaw=out>0?Math.PI:0;
 car.speed=car.longSpeed=car.vLat=car.turn=car.yawRate=car.ax=car.ay=0;
 car.steer=car.stick=car.counter=car.slide=car.slip=car.frontSlip=car.rearSlip=0;
 car.throttle=car.brake=car.reverseHold=car.shiftTime=0;
 car.gear=1;car.top=18;car.limiter=false;
 for(const w of car.wheels){
  w.steer=w.set;w.spin=w.slip=w.scrub=w.watts=w.sideSpeed=0
 }
 car.rigid=null;car.settle(gravel);
 return true
}
