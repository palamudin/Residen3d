// The demo only commands pedals and steering wheel angle. It observes the
// same velocity, yaw rate, grip and road shape available to the player.
function autopilot(car,road,gravel,dt){
  const {min,max,abs,sqrt,atan,atan2,sin,cos}=Math;
  const end=road.lengthMeters,dir=car.direction===-1?-1:1,origin=dir===1?0:end;
  const stride=2;
  if(autopilot.track!==road){
    autopilot.track=road;
    autopilot.speed=[];
  }
  const index=(dir<0?2:0)+(gravel?1:0);
  let plan=autopilot.speed[index];
  const lateral=gravel?5.55:7.45;
  if(!plan){
    const n=Math.ceil(end/stride);
    plan=new Float32Array(n+1);
    const cruise=gravel?42:52,brake=gravel?4.45:5.65;
    let limit=cruise*cruise;
    // Work backwards in travel coordinates. Reserve some grip for steering
    // while braking and reduce the available deceleration on descents.
    for(let j=n;j>=0;j--){
      const sample=road(origin+dir*min(end,j*stride));
      const turn=abs(sample.curvature);
      const load=min(1,limit*turn/lateral);
      const decel=max(.6,brake*sqrt(1-.74*load*load)+9.81*dir*(sample.grade||0));
      limit=min(limit+2*decel*stride,lateral/max(.0001,turn),cruise*cruise);
      plan[j]=sqrt(limit);
    }
    autopilot.speed[index]=plan;
  }
  const v=max(0,car.speed),travel=dir*(car.s-origin);
  const heading=atan2(dir*sin(car.course),dir*cos(car.course));
  const q=min(plan.length-1,(travel+v*.34)/stride);
  const j=min(q|0,plan.length-2);
  const reserve=min(1,sqrt(max(.55,car.grip-.34*car.depth)/(gravel?.91:.96)));
  const aligned=max(0,1-max(0,abs(heading)-.08)*1.9);
  const pace=min(4+50*aligned*aligned,reserve*(plan[j]+(q-j)*(plan[j+1]-plan[j])));
  const preview=v*(.074+dt+v*(gravel?.009:.0066));
  const look=road(origin+dir*min(end,travel+preview));
  const effort=2.7*(pace-v)+9.81*dir*(look.grade||0)+v*v*.0008+(gravel?1.05:.29);

  // Share the tyre budget. Ease both pedals during a catch.
  const pull=car.gear===1?10.8:car.gear===2?8.5:car.gear===3?6.6:car.gear===4?5.1:car.gear===6?3.9:4.4;
  const corner=min(1,abs(v*v*look.curvature)/lateral);
  const margin=min(1,max(.3,1.38-6.4*abs(car.slide)))*sqrt(1-.58*corner*corner);
  const power=(gravel?5.95:8.9)*car.grip*margin;
  const throttle=max(0,min(1,power/pull,effort/pull));
  const brake=max(0,min(.8*margin,-effort/(gravel?7.3:10.8)));

  // Preview the bend then correct the velocity heading and cross-track error.
  // The nose and velocity point in different directions in a slide.
  const omega=max(1.45,2.52-.027*v),v0=max(4,v);
  const apex=.81*Math.tanh(63*look.curvature);
  const correction=heading*(2*omega)+dir*(car.x-apex)*omega*omega/v0;
  const curvature=dir*look.curvature-correction/v0;
  const demand=curvature*v;
  const blend=min(1,max(0,(v-4)/6));
  const tyreSlip=(gravel?.012:.006)*max(-lateral*1.3,min(lateral*1.3,demand*v));
  const slipError=tyreSlip-1.365*curvature-car.slide;
  const damping=.160*(demand-car.yawRate)+.93*slipError;
  const normal=atan(2.73*curvature)+blend*damping;
  // As the rear breaks away, steer into the front contact velocity.
  // The driver can only request a wheel angle, never impose a heading.
  const slide=min(1,max(0,(abs(car.slide)-.085)*7.5))*blend;
  const caster=atan2(car.vLat+1.365*car.yawRate,max(2,car.longSpeed));
  const catchAngle=caster+tyreSlip*.78+.10*(demand-car.yawRate);
  const wheelAngle=max(-1,min(1,normal+slide*(catchAngle-normal)));
  const steer=min(1,max(-1,demand/max(.10,car.lock(gravel))));
  return {throttle,brake,steer,wheelAngle,auto:true,pilot:true,maneuver:v<6&&abs(heading)>.52};
}
