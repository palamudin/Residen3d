function lens(pos,forward,right,up,scaleX,scaleY,shadow=false,n=.085){
 const m=new Float32Array(16),far=6900;
 for(let j=0;j<3;j++){
  m[4*j]=right[j]*scaleX;m[4*j+1]=up[j]*scaleY;
  m[4*j+2]=forward[j]*(shadow?1/400:far/(far-n));m[4*j+3]=shadow?0:forward[j]
 }
 for(let j=0;j<4;j++)m[12+j]=-m[j]*pos[0]-m[4+j]*pos[1]-m[8+j]*pos[2];
 m[14]+=shadow?.5:-far*n/(far-n);
 m[15]+=shadow?1:0;return m
}
const crashViews=new WeakMap();
// Rack angle in radians, before Ackermann geometry splits the two
// road wheels. The 9:1 ratio also turns the column during a slide catch.
function steeringRotation(car){return (car.steer||0)*9}
function drivingLens(mode,speed){
 const v=lim(Math.abs(speed)/55);
 switch(mode){
  case 1:case 2:return .577+v*.056;
  case 3:return .465;
  case 5:return .685;
  case 6:return .634;
  case 7:return Math.tan(33*Math.PI/180);
  default:return .423+v*.052
 }
}
// A world-space gimbal. Only the optional subject lock samples the car
// after takeoff. The sight line and camera position are independent.
function initDrone(car,cam,gravel,time){
 const {center,f,x}=rig(car,{mode:2},gravel,time);
 const eye=Vadd(Vadd(center,Vmul(f,-14)),Vmul(x,4.4));
 eye[1]=Math.max(center[1]+6.2,ground(eye[0],eye[2])+3.5);
 const aim=Vnorm(Vsub(Vadd(center,Vmul(f,4.7)),eye));
 return {eye,aim,fov:60,yaw:Math.atan2(aim[0],-aim[2]),pitch:Math.asin(aim[1]),
  velocity:[0,0,0],turn:[0,0],lock:false,back:false}
}
// Fixed world viewpoints change the gimbal alone. The player keeps both
// camera marks, the vehicle state and the selected surface and sunlight.
function overlook(dr,index){
 const [x,y,z,aim,fov]=[
  [-2714,ground(-2714,6173)+5,6173,at(road(12897),0,4),42],
  [-2778,ground(-2778,6204)+24,6204,at(road(12894),0,24),47],
  [...at(road(13160),-38,0).map((a,i)=>i===1?road(13160).p[1]+185:a),at(road(13070),0,20),60]
 ][index];
 dr.eye=[x,y,z];dr.aim=Vnorm(Vsub(aim,dr.eye));
 dr.yaw=Math.atan2(dr.aim[0],-dr.aim[2]);dr.pitch=Math.asin(dr.aim[1]);
 dr.fov=fov;dr.velocity.fill(0);dr.turn.fill(0);dr.lock=false;dr.back=false;dr.shot=null
}
// Two marks live only for this flight. Lock changes the gimbal, never
// the dolly path. Use the shorter arc across north and ease both ends.
function markDrone(dr,index){
 dr.shot=null;dr.turn.fill(0);dr.velocity.fill(0);
 if(!dr.marks)dr.marks=[];
 dr.marks[index]={eye:dr.eye.slice(),yaw:dr.yaw,pitch:dr.pitch,fov:dr.fov}
}
function playDrone(dr){
 if(dr.shot){dr.shot=null;return true}
 if(!dr.marks?.[0]||!dr.marks[1])return false;
 const [a,b]=dr.marks,da=b.yaw-a.yaw;
 dr.shot={a,b,elapsed:0,arc:Math.atan2(Math.sin(da),Math.cos(da))};
 dr.velocity.fill(0);dr.turn.fill(0);
 stepDrone(dr,0,{});return true
}
function stepDrone(dr,dt,k){
 const step=lim(dt,0,.1);
 dr.back=!!k.back;
 if(k.forward||k.right||k.up||k.yaw||k.pitch||k.dx||k.dy)dr.shot=null;
 if(dr.shot){
  const {a,b,arc}=dr.shot;
  const t=Math.min(1,(dr.shot.elapsed+=step)/10);
  const w=t*t*t*(10+t*(6*t-15));
  for(let i=0;i<3;i++)dr.eye[i]=a.eye[i]+(b.eye[i]-a.eye[i])*w;
  dr.fov=a.fov+(b.fov-a.fov)*w;
  if(!dr.lock){
   dr.yaw=a.yaw+arc*w;
   dr.pitch=a.pitch+(b.pitch-a.pitch)*w
  }
  if(t===1)dr.shot=null
 }
 // Integrate the continuous damper over the frame. Flight distance
 // stays consistent across frame rates, including a fast fly-through.
 function advance(a,i,v,t){
  const delta=(v-a[i])*(-Math.expm1(-t*step));
  a[i]+=delta;
  if(Math.abs(a[i])<.0001&&v===0)a[i]=0;
  return v*step-delta/t
 }
 const turn=dr.fov/60;
 if(!dr.lock){
  const yaw=advance(dr.turn,0,(k.yaw||0)*1.24,12);
  const pitch=advance(dr.turn,1,(k.pitch||0)*.94,12);
  dr.yaw+=turn*(yaw+.0032*(k.dx||0));
  dr.pitch=lim(dr.pitch+turn*(pitch-.0032*(k.dy||0)),-1.563,1.563)
 }else dr.turn.fill(0);
 const a=dr.yaw,cs=Math.cos(a),sn=Math.sin(a),cp=Math.cos(dr.pitch);
 dr.aim=[sn*cp,Math.sin(dr.pitch),-cs*cp];
 const forward=k.forward||0,side=k.right||0,up=k.up||0;
 const speed=(k.fast?58:8.6)/Math.max(1,Math.hypot(forward,side,up));
 const direction=[sn*forward+cs*side,up,sn*side-cs*forward];
 for(let i=0;i<3;i++)dr.eye[i]+=advance(dr.velocity,i,direction[i]*speed,7.8);
 const floor=ground(dr.eye[0],dr.eye[2])+.49;
 if(dr.eye[1]<floor){
  dr.eye[1]=floor;dr.velocity[1]=Math.max(0,dr.velocity[1])
 }
}
function droneRig(dr,center){
 if(dr.lock){
  const v=Vsub(center,dr.eye);
  if(Math.hypot(...v)>.06){
   if(Math.hypot(v[0],v[2])>.001)dr.yaw=Math.atan2(v[0],-v[2]);
   dr.pitch=lim(Math.atan2(v[1],Math.hypot(v[0],v[2])),-1.569,1.569);
   const r=Math.cos(dr.pitch);
   dr.aim=[Math.sin(dr.yaw)*r,Math.sin(dr.pitch),-Math.cos(dr.yaw)*r]
  }
 }
 const aim=dr.back?Vmul(dr.aim,-1):dr.aim;
 const right=Vnorm(cross3(aim,[0,1,0]));
 return {eye:dr.eye.slice(),aim,right,top:cross3(right,aim),angle:Math.tan(dr.fov*Math.PI/360),inCar:false}
}
function rig(car,cam,gravel,time){
 const t=road(car.s);
 const up=Vnorm(cross3(t.right,t.d)), fr=Vnorm(Vadd(Vmul(t.d,Math.cos(car.yaw)),Vmul(t.right,Math.sin(car.yaw))));
 const side=Vnorm(cross3(fr,up));
 // Apply full rotations about the local lateral and pitched forward axes.
 // Use the same centre of mass as the tyre and rigid impact solver.
 const pitch=car.pitch+(car.tumblePitch||0),roll=car.roll+(car.tumbleRoll||0);
 const f=Vadd(Vmul(fr,Math.cos(pitch)),Vmul(up,Math.sin(pitch)));
 const x=Vsub(Vmul(side,Math.cos(roll)),Vmul(cross3(side,f),Math.sin(roll))),y=cross3(x,f);
 const riseY=(car.heave||0)+(car.lift||0);
 const base=at(t,car.x,.035-.012*Math.abs(car.x));
 const pivot=car.comHeight??.56,center=Vadd(base,[0,pivot+riseY,0]);
 const p=Vsub(center,Vmul(y,pivot));
 if(cam.drone)return {...droneRig(cam.drone,center),p,x,y,f,base,center};
 const v=lim(Math.abs(car.speed)/55),w=gravel?.019:.004;
 const wobble=(w*v*Math.sin(time*55)+car.impact*.092*Math.sin(time*72));
 // Project the horizon lead onto the signed road axis. It shortens through
 // a skid or a U-turn, and follows the lower road when facing downhill.
 function rise(bearing){
  const look=(8+9*v)*Math.cos(bearing);
  const ahead=road(car.s+look);
  return lim(ahead.p[1]-t.p[1]-t.grade*look,-1.65,1.65)
 }
 // Check the boom as well as the eye. A cut bank can sit between them.
 function clearBoom(eye,focus,view,impact){
  // At a switchback the nearest terrain profile can change abruptly.
  // Preview the moving boom, then let it lower gradually after the bank.
  const last=view.eye,step=view.step;
  const anticipate=last&&step>0&&impact>0;
  const dx=anticipate?lim((eye[0]-last[0])/step,-38,38):0;
  const dz=anticipate?lim((eye[2]-last[2])/step,-38,38):0;
  for(let k=0;k<=(anticipate?4:0);k++){
   const ahead=k*.043;
   for(let j=2;j<=6;j++){
    const u=j/6;
    const terrain=ground(lerp(focus[0],eye[0],u)+ahead*dx,lerp(focus[2],eye[2],u)+ahead*dz);
    eye[1]=Math.max(eye[1],focus[1]+(terrain+.22+.8*u-focus[1])/u-ahead*15)
   }
  }
  if(last&&step>0)eye[1]=Math.max(eye[1],last[1]-step*12);
  view.eye=eye
 }
 let eye,aim,angle=drivingLens(cam.mode,car.speed);
 const manual=cam.fov>0&&!cam.rear&&!cam.mirror&&!cam.inspect?Math.tan(lim(cam.fov,30,90)*Math.PI/360):0;
 const chase=!cam.mode||cam.mode===3||cam.mode===4;
 if(cam.mirror){
  // A rigid rear mount keeps the glass aligned with the cabin in a roll.
  eye=Vadd(p,Vadd(Vmul(f,-2.38),Vmul(y,1.37)));
  aim=Vnorm(Vadd(Vmul(f,-1),Vmul(y,-.119)));angle=.493
 }else if(cam.rear){
  // Tailgate camera. Keep the road horizon readable in slides or a roll.
  eye=Vadd(center,Vadd(Vmul(fr,-2.46),Vmul(up,1.10)));
  eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.28);
  aim=Vnorm(Vadd(Vmul(fr,-1),Vmul(up,-.145)));angle=.493
 }else if(cam.inspect){
  const orbit=cam.orbit||0,elev=cam.raise||0,rad=6.35*(cam.zoom||1);
  // Frozen, car-relative orbit remains usable even when the wreck is inverted.
  const heading=Vadd(Vmul(side,Math.sin(orbit)),Vmul(fr,-Math.cos(orbit)));
  angle=.352;
  const target=Vadd(center,Vmul(y,.13));
  eye=Vadd(target,Vadd(Vmul(heading,rad*Math.cos(elev)),Vmul(up,rad*Math.sin(elev))));
  eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.23);
  aim=Vnorm(Vsub(target,eye))
 }else if(chase){
  // Keep the selected chase boom and lens. Collisions may require terrain
  // clearance and a turn-rate limit, but never a cut to a different shot.
  const impact=car.impactBlend??+car.crashing;
  let view=crashViews.get(car);
  if(!view||view.body!==car.rigid||view.mode!==cam.mode||time<view.stamp){
   view={body:car.rigid,mode:cam.mode,time:0,stamp:time};
   crashViews.set(car,view)
  }
  view.step=lim(time-view.stamp,0,.15);view.stamp=time;
  const orbit=cam.orbit||0,high=cam.mode===3,back=cam.mode===4;
  const zoom=cam.zoom||1;
  // Signed speed changes branch when a spin crosses 90 degrees. sin(2a)
  // stays continuous there as well as through the +/-pi wrapping point.
  const drift=.5*Math.sin(2*(car.yaw-(car.course??car.yaw)))*smooth(.6,4,Math.abs(car.speed));
  const follow=back?.46:.66+.34*Math.abs(drift);
  const bearing=orbit+(back?PI:0)+car.yaw-follow*drift;
  let offset=Vnorm(Vadd(Vmul(t.d,Math.cos(bearing)),Vmul(t.right,Math.sin(bearing))));
  const normal=Math.atan2(offset[0],-offset[2]);
  const distance=(high?11.6:7.45)*zoom;
  let a=normal,radius=distance*Math.hypot(offset[0],offset[2]);
  let height=(high?5.36:2.09)*zoom+(cam.raise||0)+wobble-distance*offset[1];
  angle=drivingLens(high?3:0,car.speed);
  if(view.lastA!=null&&(impact>0||view.catching||car.impact>0&&!orbit)){
   const step=axangle(a-view.lastA),limit=5.2*view.step;
   view.catching=Math.abs(step)>limit+.00001;
   a=view.lastA+lim(step,-limit,limit)
  }
  view.lastA=a;
  eye=Vadd(center,[-radius*Math.sin(a),height,radius*Math.cos(a)]);
  clearBoom(eye,center,view,impact);
  const lead=(back?1:lerp(3.15,0,lim(Math.abs(orbit)*1.3)));
  const target=Vadd(center,Vmul([Math.sin(a),offset[1],-Math.cos(a)],lead));
  target[1]+=(.30+(high?.47:0)+.16*rise(bearing)*(1-lim(Math.abs(orbit)*1.3)));
  aim=Vnorm(Vsub(target,eye))
 }else if(cam.mode===7){
  const height=1.173,seat=-.135,tilt=.108;
  let advance=0;
  if(manual>angle){
   // Keep the steering hub at its original screen height. In cabin space
   // the pitched lens sees (drop - tilt*reach)/(reach + tilt*drop).
   // Invert that slope for the wider lens, stopping clear of the column.
   const reach=.331-seat,drop=height-.877;
   const slope=(drop-tilt*reach)/(reach+tilt*drop)*manual/angle;
   advance=lim(reach-drop*(1-tilt*slope)/(slope+tilt),0,.12)
  }
  eye=Vadd(p,Vadd(Vmul(x,-.38),Vadd(Vmul(y,height+wobble*.09),Vmul(f,seat+advance))));
  aim=Vnorm(Vadd(f,Vmul(y,-tilt)));
 }else if(cam.mode===6){
  eye=Vadd(p,Vadd(Vmul(x,1.39),Vadd(Vmul(y,.45+wobble*.24),Vmul(f,-.42))));
  aim=Vnorm(Vadd(Vmul(f,-1),Vadd(Vmul(x,-.11),Vmul(y,-.318))));
 }else if(cam.mode===5){
  eye=Vadd(p,Vadd(Vmul(x,1.29),Vadd(Vmul(y,.41+wobble*.23),Vmul(f,.55))));
  aim=Vnorm(Vadd(f,Vadd(Vmul(x,.062),Vmul(y,-.239))));
 }else if(cam.mode===1||cam.mode===2){
  const hood=cam.mode===1;
  eye=Vadd(p,Vadd(Vmul(y,(hood?1.31:.51)+wobble),Vmul(f,hood?1.065:2.54)));
  aim=Vnorm(Vadd(f,Vmul(y,(hood?-.083:-.02)+rise(car.yaw)*.026)));
 }
 if(!cam.inspect&&!cam.rear&&(cam.mode===5||cam.mode===6)){
  const hubs=car.structure.hubs,a=cam.mode===5?3:9;
  eye=Vadd(eye,Vadd(Vmul(x,hubs[a]),Vadd(Vmul(y,hubs[a+1]),Vmul(f,hubs[a+2]))))
 }
 if(manual)angle=manual;
 const inCar=cam.mode===7&&!cam.rear&&!cam.inspect;
 const mounted=cam.mirror||!cam.rear&&!cam.inspect&&!chase;
 const right=Vnorm(cross3(aim,mounted?y:[0,1,0])),top=cross3(right,aim);
 return {eye,aim,right,top,angle,p,x,y,f,base,center,inCar}
}
// Project the same slab bounds used by wakeFS. A box crossing the eye
// plane can extend to infinity on either side of an axis. Retain that
// side unless every corner stays in the opposite half-space.
function wakeScissor(c,w,h){
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,near=Infinity;
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
 for(let i=0;i<8;i++){
  const x=(i&1?c[136]+.01:c[132]-.01)-c[32];
  const y=(i&2?c[137]+.01:c[133]-.01)-c[33];
  const z=(i&4?c[138]+.01:c[134]-.01)-c[34];
  const u=x*c[40]+y*c[41]+z*c[42],v=x*c[44]+y*c[45]+z*c[46];
  const d=x*c[36]+y*c[37]+z*c[38];
  near=Math.min(near,d);
  l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,v);t=Math.max(t,v);
  if(d<=0)continue;
  left=Math.min(left,u/d);right=Math.max(right,u/d);
  bottom=Math.min(bottom,v/d);top=Math.max(top,v/d)
 }
 if(left===Infinity)return null;
 if(near<=0){
  if(l<0)left=-Infinity;
  if(r>0)right=Infinity;
  if(b<0)bottom=-Infinity;
  if(t>0)top=Infinity
 }
 const kx=w*.5/(c[39]*c[43]),ky=h*.5/c[39];
 const x=Math.max(0,Math.floor(w*.5+left*kx)-1),y=Math.max(0,Math.floor(h*.5-top*ky)-1);
 const X=Math.min(w,Math.ceil(w*.5+right*kx)+1),Y=Math.min(h,Math.ceil(h*.5-bottom*ky)+1);
 return X>x&&Y>y?[x,y,X-x,Y-y]:null
}
// Material leaves a loaded tyre on the physics clock. The air samples are
// Lagrangian field sources, never faces. Only solid chips have a draw list.
class Spray{
 constructor(){
  this.buf=new Float32Array(8*448);
  this.field=new Float32Array(8*1152);
  this.stride=new Float32Array(16);
  this.air=[];this.bits=[];this.clear()
 }
 clear(){
  this.air.length=this.bits.length=0;this.stride.fill(0);
  this.chassisJ=0;this.seed=218;this.flow=0;this.motion=null
 }
 rand(){
  this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
  return this.seed/4294967296
 }
 release(p,v,kind,load,lift,tyre){
  const seed=this.rand();
  // A low sheet of saltating grains, a slower suspended fraction, and
  // hot asphalt smoke have independent settling, mixing and lifetimes.
  const life=kind===1?.85+.51*seed+.68*lift:kind===2?1.95+1.25*seed:2.6+1.6*seed+1.45*lift;
  this.air.push({p,v,kind,seed,life,load,lift,tyre,age:0,base:p[1]-.085,
   rx:.18,ry:.12,rho:0,phase:tau*this.rand(),rise:kind===1?0:this.rand()})
 }
 chip(p,v,scale){
  const size=this.rand();
  this.bits.push({p,v,life:.31+size*.39,age:0,size,radius:scale*(.004+.013*size*size),alpha:1,j:1})
 }
 burst(car,gravel,energy,travel){
  const r=road(car.hitS),center=at(r,car.hitX,car.hitY);
  const side=car.hitKind==='floor'?0:Math.sign(car.hitX);
  const strength=Math.sqrt(lim(energy/62000,.013,1));
  const drift=Vmul(travel.dir,Math.min(8,.24*travel.speed));
  const dirt=gravel||Math.abs(car.hitX)>4.02;
  for(let i=0;i<Math.ceil(76*strength);i++){
   const chip=i%4!==0,size=this.rand(),angle=tau*this.rand();
   const spread=(chip?3+8*size:1.25+3*size)*strength;
   const launch=Vadd(Vmul(r.right,Math.sin(angle)-side*.82),Vmul(r.d,Math.cos(angle)));
   const p=Vadd(center,Vmul(launch,.08*this.rand()));
   const v=Vadd(Vmul(launch,spread),Vmul(drift,size));
   v[1]+=(chip?2.6+5.4*size:.81+1.62*size)*(.5+.5*strength);
   if(chip)this.chip(p,v,2.6);
   else this.release(p,v,dirt?0:2,.16+.65*strength,strength,-1)
  }
 }
 tick(car,gravel,dt,t){
  if(!(dt>0))return;
  const r=road(car.s),speed=Math.abs(car.speed),work=car.chassisJ||0;
  const center=at(r,car.x,.55+(car.lift||0)),course=car.course??car.yaw;
  const heading=r.heading+course+(car.speed<0?PI:0);
  const dx=Math.sin(heading),dz=-Math.cos(heading);
  const motion={dir:[dx,0,dz],speed};
  if(work-this.chassisJ>240&&car.hitKind&&Number.isFinite(car.hitS+car.hitX+car.hitY))
   this.burst(car,gravel,work-this.chassisJ,this.motion||motion);
  this.motion=motion;this.chassisJ=work;
  const co=Math.cos(car.yaw),si=Math.sin(car.yaw),v=lim(speed/39);
  this.flow=t;
  if(!car.crashing&&!car.wrecked&&car.grounded&&speed>.65){
   const reverse=car.speed<0?-1:1;
   const fwd=Vadd(Vmul(r.d,co*reverse),Vmul(r.right,si*reverse));
   const axle=Vsub(Vmul(r.right,co),Vmul(r.d,si));
   for(let i=0;i<4;i++){
    const w=car.wheels[i];if(w.load<1)continue;
    const sx=car.x+w.x*co+w.z*si,ss=car.s+w.z*co-w.x*si;
    const edge=smooth(3.98,4.64,Math.abs(sx));
    const dirt=gravel?w.fines:Math.max(edge,w.grit*(.18+.55*w.grit));
    const load=lim(Math.sqrt(w.load/3200),0,1.62);
    // Dissipated contact work and rolling speed control separate effects.
    // A clean rolling tyre never smokes, even at maximum speed.
    const scrub=smooth(.35,7.9,w.scrub||0),power=smooth(600,18500,w.watts||0);
    const workMix=.48*scrub+.52*power;
    const lift=lim(v*.68+.61*workMix+.13*edge+.09*(load-1));
    const kick=lim(load*(.09+.59*v+.75*workMix+.16*edge),0,1.6)*smooth(.65,6,speed);
    const source=dirt*kick,smoke=gravel?0:(1-lim(w.grit+edge))*smooth(.095,.77,workMix)*load*smooth(3.1,10,speed);
    if(source<.004&&smoke<.004)continue;
    const side=Math.sign(w.x),leading=w.z*reverse>0;
    const omega=w.steer*reverse;
    const kickSide=lim(-(w.sideSpeed||0)*.31,-4.1,4.1);
    // Distance-spaced quadrature keeps a continuous wake even at low FPS.
    for(let kind=0;kind<4;kind++){
     const strength=kind===2?smoke:source;
     if(strength<.004)continue;
     const jet=kind===1,stone=kind===3;
     const period=stone?.32:jet?.36:kind===2?.55:.72;
     const count=(speed+1.4*workMix)*dt/period*(stone?lim(source*.86):1);
     const slot=4*i+kind;
     let carry=this.stride[slot]+count;
     while(carry>=1){
      carry--;
      const lag=dt*carry/count,noise=this.rand(),toss=this.rand();
      const aft=.098+.075*noise;
      const station=road(ss),p=at(station,sx,.095-.012*Math.abs(sx)+w.road);
      p[0]-=lag*speed*dx+fwd[0]*aft;
      p[2]-=lag*speed*dz+fwd[2]*aft;
      const out=side*(.25+noise*(jet?2.3:1.17)+lift*(jet?2.7:.55))+kickSide*(jet?.85:.42)-omega*1.15;
      const longitudinal=stone?-speed*(.08+.26*noise):jet?-speed*(.056+.14*toss):speed*(.012+.064*toss);
      const vel=Vadd(Vmul(fwd,longitudinal),Vmul(axle,out));
      vel[1]=stone?.38+3.4*toss*lift:jet?.37+lift*(.59+1.2*toss):.36+lift*(.79+1.52*toss);
      if(stone){this.chip(p,vel,1);continue}
      const dose=strength*(leading?.77:1.16)*(kind<2?1+.52*workMix:1)*(.74+.52*this.rand())*(kind===2?.69:jet?.92:1.13);
      this.release(p,vel,kind,dose,lift,i);
      const a=this.air[this.air.length-1];
      // Local ground plane moves with grade and camber as the wind carries
      // suspended grit to either side. The deposited fraction stays low.
      a.gx=station.d[0]*station.grade+station.right[0]*station.bank;
      a.gz=station.d[2]*station.grade+station.right[2]*station.bank;
      if(jet&&noise>.51){
       vel[0]=vel[0]*.34-axle[0]*side*1.6;
       vel[2]=vel[2]*.34-axle[2]*side*1.6;
       a.rolling=true
      }
     }
     this.stride[slot]=carry
    }
   }
  }
  if(this.air.length>1152)this.air.splice(0,this.air.length-1152);
  if(this.bits.length>448)this.bits.splice(0,this.bits.length-448);
  const wind=.63+.27*Math.sin(t*.63),wz=.19*Math.cos(t*.42)-.26;
  const drag=Math.exp(-dt*1.92),push=smooth(.35,8,speed);
  let n=0;
  for(const a of this.air){
   const s=a.age+=dt,k=s/a.life;
   if(k>=1)continue;
   const p=a.p,u=a.v,jet=a.kind===1,steam=a.kind===2;
   const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2];
   const along=dx*x+dz*z,side=dx*z-dz*x;
   // Grav Pong pusher in the frame of the moving chassis. Air picks up
   // forward momentum and moves out around the sides, even on a second pass.
   if(push&&Math.abs(along)<5&&Math.abs(side)<3&&Math.abs(y)<2.6){
    const fall=push*Math.exp(-.21*along*along-.81*side*side-1.22*y*y);
    const mix=lim(dt*9*fall),sweep=speed*.36;
    const away=side*dt*(5.3+.61*speed)*fall;
    u[0]+=(dx*sweep-u[0])*mix-dz*away;
    u[2]+=(dz*sweep-u[2])*mix+dx*away;
    u[1]+=dt*fall*(jet?.35:3.1+speed*.21);
    a.load*=1-lim(dt*3.1*fall)
   }
   const curl=Math.sin(.93*p[0]+.61*p[2]-t*1.43);
   const roll=Math.cos(.67*p[0]-1.11*p[2]+t*1.06);
   const targetX=wind+.66*curl+.53*roll,targetZ=wz+.54*roll-.77*curl;
   u[0]=targetX+(u[0]-targetX)*drag;u[2]=targetZ+(u[2]-targetZ)*drag;
   if(jet)u[1]-=dt*((a.rolling?2.65:4.9)+2.3*a.seed);
   else{
    // Coarse silt rolls along the surface, finer fractions peel off into the upper wake.
    const buoyancy=steam?.76:lerp(-.48,(.27+1.68*a.lift)*a.rise,smooth(.29,.6,a.rise));
    const diluted=steam?0:smooth(.72,2.84,p[1]-a.base);
    const up=buoyancy*(1-smooth(.085,.57,k))*(1-.78*diluted)+.53*roll-.36*curl-.35*k-.56*diluted;
    u[1]+=(up-u[1])*dt*1.46
   }
   const groundStep=dt*(u[0]*(a.gx||0)+u[2]*(a.gz||0));
   a.base+=groundStep;
   p[0]+=dt*u[0];p[1]+=dt*u[1]+groundStep;p[2]+=dt*u[2];
   if(p[1]<a.base+.048){p[1]=a.base+.048;u[1]=Math.max(0,u[1])}
   // Low grains settle in a short, opaque skirt. Suspended fines expand
   // with age, losing extinction per metre as they occupy more volume.
   const grow=(.49+.68*a.lift)*(.71+.54*a.seed);
   const radius=jet?.226+grow*((a.rolling?1.48:1.13)*s+.081):.315+grow*(.74*(1-Math.exp(-s*4.1))+.76*s);
   a.rx=radius;
   a.ry=jet?radius*(.52+.28*a.seed):radius*(.64+.25*a.seed+.14*a.lift)*(jet||steam?1:lerp(.49,1.,smooth(.2,.57,a.rise)));
   a.rho=a.load*(jet?6.8:steam?1.96:3.63)*(1-smooth(jet?0:.12,1,k))/
     (jet?1+2.34*s+2.62*s*s:1+1.45*radius*radius);
   if(!steam&&!jet){
    const mixing=1-Math.exp(-.69*Math.max(0,p[1]-a.base-.45));
    a.ry*=1-.27*smooth(.64,2.75,s);
    a.rho*=(1-.67*mixing)/(1+.135*s*s)
   }
   if(a.rho>.0005)this.air[n++]=a
  }
  this.air.length=n;
  n=0;
  for(const b of this.bits){
   const age=b.age+=dt;
   if(age>=b.life)continue;
   b.v[1]-=dt*11;
   for(let i=0;i<3;i++)b.p[i]+=dt*b.v[i];
   b.alpha=(1-age/b.life)**1.3;
   this.bits[n++]=b
  }
  this.bits.length=n
 }
 pack(includeAir=true){
  let n=0;
  for(const b of this.bits){
   this.buf.set([b.p[0],b.p[1],b.p[2],2*b.radius,b.alpha,b.size,1,b.age],n);n+=8
  }
  if(!includeAir)return;
  n=0;
  for(const a of this.air){
   this.field[n++]=a.p[0];this.field[n++]=a.p[1];this.field[n++]=a.p[2];this.field[n++]=a.rx;
   this.field[n++]=a.ry;this.field[n++]=a.rho;
   this.field[n++]=a.kind===2?1:0;this.field[n++]=a.p[1]-a.base
  }
 }
}
// World-space horizon cache. 16 m centres cover the 116 x 204 terrain
// pages exactly. No dependence on eye position, quality or time of day.
const peakSuns=[[.46,.52,-.74],[-.93,.24,-.32],[.55,.85,.27]];
function mountainField(){
 const w=464,h=816,n=w*h,heights=new Float32Array(n),data=new Uint8Array(n*8);
 const far=[1000,0];
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++)
  heights[k++]=ground(i*16-5624,j*16-1528,far);
 // Layer 0 RGB: skyline visibility for each of the actual light directions.
 // Track the greatest obstruction angle with a widening filter at distance.
 // Bias the receiver up to leave near terrain and trees to the sun atlas.
 for(let c=0;c<3;c++){
  const [sx,sy,sz]=peakSuns[c],flat=Math.hypot(sx,sz),tan=sy/flat;
  const steps=[48,64,86,112,144,185,236,300,380,480,600,750,940,1180,1490,1880,2370,3000,3800];
  const du=[],dv=[],offset=[],cap=[],scale=[],fx=[],fz=[];
  for(const r of steps){
   const u=sx*r/(16*flat),v=sz*r/(16*flat),x=Math.floor(u),z=Math.floor(v);
   du.push(x);dv.push(z);offset.push(x+z*w);cap.push(4.5+r*tan);scale.push(1/(3.5+.043*r));
   fx.push(u-x);fz.push(v-z)
  }
  for(let z=0,k=0;z<h;z++)for(let x=0;x<w;x++,k++){
   let shade=-1;
   for(let l=0;l<steps.length;l++){
    if(x+du[l]<0||x+du[l]>=w-1||z+dv[l]<0||z+dv[l]>=h-1)break;
    const p=k+offset[l],a=heights[p],b=heights[p+w];
    const y=lerp(a+(heights[p+1]-a)*fx[l],b+(heights[p+w+1]-b)*fx[l],fz[l]);
    shade=Math.max(shade,(y-heights[k]-cap[l])*scale[l]);
    if(shade>=1)break
   }
   data[k*4+c]=Math.round(255*(1-smooth(-1,1,shade)))
  }
 }
 // Two scales of signed topographic position distinguish hollows,
 // convex shoulders and larger divides. Match the same grid at borders.
 for(let z=0,k=0;z<h;z++)for(let x=0;x<w;x++,k++){
  const m=4*(n+k),y=heights[k];
  let sky=0;
  for(let l=0;l<2;l++){
   const s=l===0?2:7,r=16*s;
   const e=heights[k+Math.min(w-1-x,s)],b=heights[k-Math.min(x,s)];
   const u=heights[k-w*Math.min(z,s)],v=heights[k+w*Math.min(h-1-z,s)];
   const tpi=(4*y-e-b-u-v)/(4*r);
   data[m+2+l]=Math.round(255*lim(.5+2.1*tpi));
   if(l===0){
    data[m]=Math.round(255*lim(.5+(b-e)/(6*r)));
    data[m+1]=Math.round(255*lim(.5+(u-v)/(6*r)))
   }
   sky+=Math.max(0,-tpi)*(l===0?.87:1.23)
  }
  data[k*4+3]=Math.round(255*(1-.52*lim(sky)))
 }
 return {w,h,data}
}

// Periodic power diagram on a 512 px torus. The first two weighted distances
// give each stone its irregular perimeter. Offset joint planes clip the top.
function alpineTalus(){
 const n=512*512,out=new Uint8Array(4*n),owner=new Uint16Array(n);
 const d0=new Float32Array(n).fill(1e8),d1=new Float32Array(n).fill(1e8);
 const height=new Float32Array(n),sites=[];
 let seed=0x72bc41e9;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const clip=x=>Math.max(0,Math.min(1,x));
 function place(x,y,r){
  x-=512*Math.floor(x/512);y-=512*Math.floor(y/512);
  const id=sites.length,angle=rand()*6.283185;
  const size=3.8+.49*r,planes=[];
  for(let k=0;k<5;k++){
   const a=angle+k*1.25664+rand()*.76,t=.17+rand()*.39;
   planes.push(Math.cos(a)*t,Math.sin(a)*t,size*(.1+.29*rand()))
  }
  sites.push({x,y,size,planes,tiltX:rand()*.28-.14,tiltY:rand()*.28-.14,
    lift:.16+.24*rand(),bevel:.55+.84*rand(),burial:clip(1.51*rand()-.085),
    tone:.5+.52*(rand()-.5)+.15*(rand()-.5)});
  const ix=Math.floor(x),iy=Math.floor(y);
  for(let j=iy-28;j<=iy+28;j++){
   const row=(j&511)<<9,d=(j-y)*(j-y)-r*r;
   for(let i=ix-28;i<=ix+28;i++){
    const p=row+(i&511),v=d+(i-x)*(i-x);
    if(v<d0[p]){d1[p]=d0[p];d0[p]=v;owner[p]=id}
    else if(v<d1[p])d1[p]=v
   }
  }
 }
 // Stratify the coarsest sites, then scatter smaller chips in broken trails.
 for(let j=0;j<26;j++)for(let i=0;i<26;i++)
  place((i+rand())*512/26,(j+rand())*512/26,2+10*rand()**2);
 for(let i=0;i<465;i++)place(512*rand(),512*rand(),1+6*rand());
 for(let i=0;i<46;i++){
  const x=512*rand(),y=512*rand(),a=6.283185*rand();
  for(let j=0;j<11;j++){
   const d=(rand()-.5)*88;
   place(x+d*Math.cos(a)+22*rand(),y+d*Math.sin(a)+22*rand(),1+4*rand())
  }
 }
 for(let j=0,p=0;j<512;j++)for(let i=0;i<512;i++,p++){
  const b=sites[owner[p]],x=i-b.x-512*Math.round((i-b.x)/512),y=j-b.y-512*Math.round((j-b.y)/512);
  const f=b.planes;
  let cap=x*b.tiltX+y*b.tiltY+.15*b.size;
  for(let k=0;k<15;k+=3)cap=Math.min(cap,x*f[k]+y*f[k+1]+f[k+2]);
  const edge=(d1[p]-d0[p])/(16+2.6*b.size);
  const relief=Math.max(0,Math.min(b.size*b.lift+cap,edge*b.bevel));
  const grain=rand()-.5,face=clip(cap/b.size+.42);
  height[p]=relief*b.burial+.106*grain;
  out[4*p+2]=Math.round(255*clip(.517+(b.tone-.5)*(.33+.78*b.burial)+.11*grain+.094*(face-.44)));
 }
 // Differentiate across the wrap and estimate ambient visibility from
 // positive horizon angles at one and four pixel baselines.
 for(let j=0,p=0;j<512;j++)for(let i=0;i<512;i++,p++){
  const row=j<<9,h=height[p];
  const l=height[row+((i-1)&511)],r=height[row+((i+1)&511)],t=height[(p-512)&262143],b=height[(p+512)&262143];
  const x=(l-r)*.567,y=(t-b)*.567,s=127.5/Math.sqrt(1+x*x+y*y);
  out[4*p]=Math.round(127.5+s*x);out[4*p+1]=Math.round(127.5+s*y);
  const far=height[row+((i-4)&511)]+height[row+((i+4)&511)]+height[(p-2048)&262143]+height[(p+2048)&262143];
  const shade=Math.max(0,.395*(l+r+t+b-4*h)+.158*(far-4*h));
  out[4*p+3]=Math.round(255/(1+shade))
 }
 return out
}

// Start the two immutable lookups during shader and car preparation.
// Reuse the exact terrain sampler and send both buffers once by ownership.
async function prepareMountain(){
 if(typeof Worker==='function'&&typeof worldWorkerSource==='string'){
  let url,worker;
  try{
   const source=[worldWorkerSource,'\nconst peakSuns=',JSON.stringify(peakSuns),';\n',
    mountainField.toString(),'\n',alpineTalus.toString(),
    '\nonmessage=()=>{const t=mountainField();t.rock=alpineTalus();postMessage(t,[t.data.buffer,t.rock.buffer])}'];
   url=URL.createObjectURL(new Blob(source,{type:'text/javascript'}));
   worker=new Worker(url);
   return await new Promise((resolve,reject)=>{
    worker.onmessage=e=>resolve(e.data);
    worker.onerror=e=>{e.preventDefault();reject(e.message)};
    worker.postMessage(1)
   })
  }catch(e){console.warn('Building mountain lookups on this thread',e)}
  finally{worker?.terminate();if(url)URL.revokeObjectURL(url)}
 }
 return {...mountainField(),rock:alpineTalus()}
}

async function makeRenderer(d,shader,assets,format,report,small=false){
 const q=d.queue,T=GPUTextureUsage,U=GPUBufferUsage;
 const clock=typeof makePassTimer==='function'?makePassTimer(d):null;
 const mountainReady=prepareMountain();
 const fr=await createResidentTreeFrustum(assets.sim);
 const code=d.createShaderModule({code:shader.replace('// LOOKUP',roadLookupWGSL)});
 const check=await code.getCompilationInfo();
 for(let e of check.messages)if(e.type==='error')throw Error(e.lineNum+' '+e.message);
 const create=(size,usage,data=null)=>{
  const b=d.createBuffer({size,usage:usage|U.COPY_DST});if(data)q.writeBuffer(b,0,data);return b
 };
 // The filter directions never change. Keep the golden-angle disk offsets
 // (xy) and finishing-pass unit vectors (zw) in the uniform tail, uploaded
 // once per camera. Each frame only overwrites the prefix.
 const spiral=new Float32Array(16*4);
 for(let i=0;i<16;i++){
  const t=Math.fround(i*Math.fround(2.399963)),a=Math.fround(i*Math.fround(2.39996)),r=Math.sqrt(i+.5);
  spiral.set([Math.cos(t)*r,Math.sin(t)*r,Math.cos(a),Math.sin(a)],i*4)
 }
 const frame=new Float32Array(168),uniformBytes=frame.byteLength+spiral.byteLength;
 const constants=create(uniformBytes,U.UNIFORM),rearFrame=frame.slice(),rearConstants=create(uniformBytes,U.UNIFORM);
 for(const b of [constants,rearConstants])q.writeBuffer(b,frame.byteLength,spiral);
 let rearPass=false,mirrorView,mirrorDepth,mirrorColor;
 const clampSampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
 const rep=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'});
 const shadowSampler=d.createSampler({compare:'less-equal',addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear'});
 function tex(w,h,format){return d.createTexture({size:[w,h],format,usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING})}
 const sunPlan=sunWindow(),stampBuffers=[];
 const carSide=n=>Math.max(256,n/8);
 let shadowSide=small?1024:2048,carMap=tex(carSide(shadowSide),carSide(shadowSide),'depth32float');
 let shadow=tex(shadowSide,shadowSide,'depth32float'),skySize=small?[768,192]:[1728,448],sky=tex(...skySize,'rgba16float');
 const rut=d.createTexture({size:[512,4097,64],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 const grit=d.createTexture({size:[2048,2049],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 const gritData=buildGrit();
 for(let i=0;i<32;i++)q.writeTexture({texture:grit,origin:[i*64,0]},gritData,{offset:64*i*2048,bytesPerRow:64},[64,i===31?2048:2049]);
 let cache=d.createTexture({size:[1024,4096],format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING});
 const spine=new Float32Array(20200*12);
 for(let k=0;k<20200;k++){
  const r=road(k-24);
  spine.set([...r.p,0,...r.right,0,...Vnorm(cross3(r.right,r.d)),0],k*12)
 }
 const patch=new Uint32Array(392*96*12*6);
 for(let j=0,n=0;j<1152;j++)for(let i=0;i<392;i++){
  let a=j*393+i;patch.set([a,a+1,a+394,a,a+394,a+393],n);n+=6
 }
 const fineIndex=create(patch.byteLength,U.INDEX,patch);
 function pack(bytes,w,h,count,format='rgba8unorm',stride=4,volume=false){
  const levels=volume?1:Math.floor(Math.log2(Math.min(w,h)))+1;
  const texture=d.createTexture({size:[w,h,count],dimension:volume?'3d':'2d',format,mipLevelCount:levels,usage:T.TEXTURE_BINDING|T.COPY_DST});
  for(let level=0;level<levels;level++){
   q.writeTexture({texture,mipLevel:level},bytes,{bytesPerRow:w*stride,rowsPerImage:h},[w,h,count]);
   if(level+1===levels)break;
   const a=w>>1,b=h>>1,newdata=new Uint8Array(a*b*count*4);
   for(let l=0;l<count;l++)for(let y=0;y<b;y++)for(let x=0;x<a;x++){
    const from=(l*w*h+y*2*w+2*x)*4,to=(l*a*b+y*a+x)*4;
    for(let j=0;j<4;j++)newdata[to+j]=Math.min(255,(bytes[from+j]+bytes[from+j+4]+bytes[from+j+w*4]+bytes[from+j+4+w*4])*(j===3&&count===4?.286:.25));
   }
   bytes=newdata;w=a;h=b
  }
  return texture.createView({dimension:volume?'3d':'2d-array'})
 }
 const bindings=[{buffer:constants},rep,clampSampler,null,pack(assets.pavement,1024,1024,2),rut.createView({dimension:'2d-array'}),shadow.createView(),shadowSampler,null,null,
 pack(assets.sky,64,40,24,'rgba16float',8,true),pack(assets.puffs,64,64,64,'rg8unorm',2,true),sky.createView(),cache.createView(),grit.createView(),{buffer:create(spine.byteLength,U.STORAGE,spine)}];
 const relief=makeRelief(d,bindings,bindings[13]);
 const dust=new Spray(),particles=create(dust.buf.byteLength,U.VERTEX);
 const kernels=create(dust.field.byteLength,U.STORAGE);
 const cells=create((128*48*256+16*12*64)*16,U.STORAGE);
 const cloud=d.createTexture({size:[128,48,256],dimension:'3d',format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING});
 const volume=cloud.createView();
 bindings.push({buffer:kernels},{buffer:cells},volume,volume,null);
 const fractureMap=d.createTexture({size:[2048,2048],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 const canopy=tex(1152,288,'rgba16float'),canopyZ=tex(1152,288,'depth32float');
 bindings[23]=canopy.createView();
 const irradiance=tex(32,4,'rgba16float');bindings[55]=irradiance.createView();
 bindings[22]=fractureMap.createView();bindings[28]=carMap.createView();
 const {w:mw,h:mh,data:ridgePixels,rock}=await mountainReady;
 const ridges=d.createTexture({size:[mw,mh,2],format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 q.writeTexture({texture:ridges},ridgePixels,{bytesPerRow:mw*4,rowsPerImage:mh},[mw,mh,2]);
 bindings[56]=ridges.createView({dimension:'2d-array'});
 bindings[57]=pack(rock,512,512,1);
 const poses=road.damageTransforms;
 bindings[42]={buffer:create(poses.byteLength,U.STORAGE,poses)};
 const lastPose=new Map();
 function updateObstacles(){
  const changes=road.damageDirty;
  if(!changes.size)return;
  const dirty=[],ids=[...changes].sort((a,b)=>a-b);
  let begin=ids[0],end=begin;
  const flush=()=>q.writeBuffer(bindings[42].buffer,begin*48,poses,begin*12,(end-begin+1)*12);
  for(const id of ids){
   // Coalesce neighbouring anchors, but never stream a mountain's worth
   // of transforms for two separated posts.
   if(id>end+4){flush();begin=id}
   end=id;
   const point=road.damagePoint(id),previous=lastPose.get(id);
   if(previous)dirty.push(previous);
   dirty.push(point);lastPose.set(id,point.slice())
  }
  flush();changes.clear();
  road.damageBegin=Infinity;road.damageEnd=-1;
  return dirty
 }
 let glazingSerial=0;
 function updateGlass(cage){
  const paint=glassAtlas.refresh(cage);
  if(!paint)return false;
  if(paint.serial!==glazingSerial){
   const regions=paint.clear||glazingSerial+1!==paint.serial?[[0,0,2048,2048]]:paint.rectangles;
   for(const [x,y,w,h] of regions){
    q.writeTexture({texture:fractureMap,origin:[x,y]},paint.pixels,{bytesPerRow:2048,offset:y*2048+x},[w,h])
   }
   glazingSerial=paint.serial
  }
  return true
 }
 async function kernel(name,ids){
  const pipeline=await d.createComputePipelineAsync({layout:'auto',label:name,compute:{module:code,entryPoint:name}});
  let group;
  const run=(pass,...size)=>{pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(...size)};
  run.link=()=>{group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))})};
  if(!ids.includes(48)&&!ids.includes(54))run.link();return run
 }
 const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
 const plant={arrayStride:32,stepMode:'instance',attributes:[{shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x4',offset:16}]};
 const make=async(v,f,b,mode,ids)=>{
  const depth=mode==='shade'||mode==='shadow'||mode==='back'||mode==='trail',shadowOnly=mode==='shadow';
  const alpha={srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'};
  const target={format:mode==='post'?format:'rgba16float'};
  if(mode==='trail')target.blend={color:alpha,alpha:{srcFactor:'one',dstFactor:'zero'}};
  const pip=await d.createRenderPipelineAsync({label:v+'/'+f,layout:'auto',vertex:{module:code,entryPoint:v,buffers:v==='cabinVS'?[geo,{arrayStride:40,attributes:[{shaderLocation:3,format:'float32x3',offset:0}]}]:b?[b]:[]},fragment:f?{module:code,entryPoint:f,targets:shadowOnly?[]:[target]}:undefined,primitive:{topology:'triangle-list',cullMode:'none'},
   depthStencil:depth?{format:'depth32float',depthCompare:v==='clearSun'?'always':'less-equal',depthWriteEnabled:mode!=='trail'&&mode!=='back',depthBias:shadowOnly?2:0,depthBiasSlopeScale:shadowOnly?1.3:0}:undefined});
  if(!ids.length)return {use(pass){pass.setPipeline(pip)}};
  const patches=[];
  let group,alternate;
  const link=()=>{alternate=null;group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))})};
  if(mode!=='post'&&mode!=='wake'&&f!=='cabinFS'&&!ids.includes(50))link();
  return {use(pass,stamp=-1){
   if(stamp>=0){
    if(!patches[stamp])patches[stamp]=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:binding===0?{buffer:stampBuffers[stamp].uniform}:bindings[binding]}))});
    pass.setPipeline(pip);pass.setBindGroup(0,patches[stamp]);
    return
   }
   if(rearPass&&!alternate)alternate=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:binding===0?{buffer:rearConstants}:bindings[binding]}))});
   pass.setPipeline(pip);pass.setBindGroup(0,rearPass?alternate:group)
  },link}
 };
 const crowns=await makeCrownAtlas(d,code,bindings,small);
 const ready=Promise.all([
  make('fullscreen','skyBake',null,'bake',[0,1,2,10,11]),
  make('fullscreen','skyFS',null,'back',[0,1,12]),
  make('shadowGeo',null,geo,'shadow',[0,42]),
  make('treeSilhouette','cutCrown',plant,'shadow',[0,2,29]),
  make('geo','shade',geo,'shade',[0,1,2,4,5,6,7,12,13,14,15,22,23,28,42,50,55,56,57]),
  make('distantTree','shadeCrown',plant,'shade',[0,1,2,6,7,12,28,29,30,56]),
  make('trail','dust',plant,'trail',[0]),
  make('fullscreen','finish',null,'post',[0,2,8,9,20,40]),
  make('fineRoad','shade',null,'shade',[0,1,2,4,5,6,7,12,13,14,15,22,23,28,50,55,56,57]),
  make('shadowCar',null,geo,'shadow',[0,1,2,5,13]),
  make('chipsVS','chipsFS',null,'shade',[0,1,2,6,7,12,13,14,15,28,56]),relief,
  kernel('seedWake',[0,16,17]),kernel('lightWake',[0,1,6,7,12,17,18,28,56]),
  make('fullscreen','wakeFS',null,'wake',[0,1,2,9,11,19]),
  make('cabinVS','cabinFS',geo,'shade',[0,1,2,5,6,7,12,13,15,21,22,23,28,56]),
  make('cabinVS','crackFS',geo,'trail',[0,1,2,5,13,22]),
  make('clearSun',null,null,'shadow',[]),kernel('clearWake',[17,18]),
  make('probeVS','probeFS',plant,'shade',[0,1,2,6,7,12,28,29,56]),
  make('botanyVS','grassFS',plant,'shade',[0,1,6,7,12,28,56]),
  make('fullscreen','finish',null,'post',[0,2,8,9,20,40]),
  make('grassVS','grassFS',{arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:0,format:'uint32x4',offset:0}]},'shade',[0,1,6,7,12,28,56]),
  kernel('collectSprigs',[0,45,47,48,49,50]),kernel('sow',[0,44,46,47,48,50]),
  kernel('turnNursery',[52,54]),kernel('sowResident',[0,44,46,47,48,50,52,53,54]),
  make('fullscreen','integrateSky',null,'bake',[0,1,12,23])
 ]);
 await report('Building the road and tree cover');
 let env;
 // A worker owns terrain generation on supporting browsers so the HUD stays responsive.
 if(typeof Worker==='function'&&typeof worldWorkerSource==='string'){
  const url=URL.createObjectURL(new Blob([worldWorkerSource],{type:'text/javascript'}));
  let worker;
  try{
   worker=new Worker(url);
   env=await new Promise((resolve,reject)=>{
    worker.onmessage=e=>resolve(e.data);
    worker.onerror=e=>{e.preventDefault();reject(e.message)};
    worker.postMessage(1)
   });
  }catch(e){console.warn('Using local terrain build',e)}
  finally{worker?.terminate();URL.revokeObjectURL(url)}
 }
 env=env||worldData(true);
 road.bindTrees(env.plants);
 function combine(list,indexed){
  let v=0,i=0;
  for(let a of list){v+=a.buf.length;i+=a.ind?.length||0}
  const buf=create(v*4,U.VERTEX|(list===env.blocks?U.STORAGE:0)),ind=indexed?create(i*4,U.INDEX):null;
  v=i=0;
  for(let a of list){
   if(list!==env.blocks)a.box=casterBounds(a,!indexed);
   if(indexed&&a.cat===2)for(let j=3;j<6;j++)a.box[j]+=12;
   q.writeBuffer(buf,v*4,a.buf);
   a.offset=indexed?i:v/8;a.n=indexed?a.ind.length:a.buf.length/8;a.base=v/10;
   v+=a.buf.length;a.buf=null;
   if(indexed){q.writeBuffer(ind,i*4,a.ind);i+=a.ind.length;a.ind=null}
  }
  return {buf,ind,list}
 }
 const pines=await makePines(d,code,bindings,env.plants,plant);
 await report('Capturing 64 views of each pine',68);
 await crowns.bake(pines.resources);
 const terrain=combine(env.meshes,true),forest=combine(env.plants,false),scatter=combine(env.blocks,false);
 await report('Binding the Virek body and wheels');
 const vehicle=await createGpuBody(d,create);
 const [bake,skyg,castG,castP,scene,grove,clouds,post,fine,castCar,chips,refresh,seedWake,lightWake,march,cabin,glass,clearSun,clearWake,probe,groundCover,post2,grass,selectWoody,sowBlades,turnBank,sowCached,integrateSky]=await ready;
 // The soil and the population shader read exactly the same tree and
 // granite footprints. The growth index exists independently of the LOD.
 const roots=env.roots[0].buf;env.roots=null;
 bindings[50]={buffer:create(roots.byteLength,U.STORAGE,roots)};
 scene.link();fine.link();
 // One vertex stream per entity class. A blade is one 16-byte record.
 // A flower or woody plant uses twelve strips with independent orientations.
 let field=env.field[0].buf;env.field=null;
 const fieldJobs=new Uint32Array(2*scatter.list.reduce((n,a)=>n+Math.ceil(a.n/64),0));
 const grassIndex=new Uint16Array(12*15);
 for(let k=0;k<12;k++)for(let t=0;t<5;t++){
  const n=7*k+t;
  grassIndex.set([n+(t&1),n+1-(t&1),n+2],15*k+3*t)
 }
 let meadow,grassDraws=0,samplePending=false,grassStats={},grassMode=-1,sampleAfter=0;
 const initArgs=new Uint32Array([15,0,0,0,0,180,0,0,0,0,0,0,0,0,0,0]);
 let grassReused=0,cacheVersion=0,listSerial=0,sampleSerial=-1;
 const plantView=new Float32Array(16);
 function resetNursery(resident,size,capacity){
  for(let i=52;i<=54;i++){
   bindings[i]?.buffer.destroy();bindings[i]=null
  }
  if(!resident)return;
  // Allocate only for the requested tier. The two bank offsets are in
  // 16-byte units. Each plot owns a pointer and a generation stamp.
  bindings[52]={buffer:create(capacity*16,U.STORAGE)};
  bindings[53]={buffer:create(size*size*64*8,U.STORAGE)};
  bindings[54]={buffer:create(8,U.STORAGE)};
  turnBank.link();sowCached.link()
 }
 function createField(capacity){
  // Keep the two large append buffers off the GPU until requested.
  const blade=create(capacity*16,U.STORAGE|U.VERTEX);
  const botany=create(131072*32,U.STORAGE|U.VERTEX);
  const args=create(initArgs.byteLength,U.STORAGE|U.INDIRECT|U.COPY_SRC);
  const jobs=create(fieldJobs.byteLength,U.STORAGE);
  const pages=create(field.byteLength,U.STORAGE,field);field=null;
  const index=create(grassIndex.byteLength,U.INDEX,grassIndex);
  const stage=d.createBuffer({size:initArgs.byteLength,usage:U.MAP_READ|U.COPY_DST});
  [pages,scatter.buf,blade,botany,args,jobs].forEach((buffer,i)=>bindings[44+i]={buffer});
  selectWoody.link();sowBlades.link();
  return {blade,botany,args,jobs,pages,index,stage,capacity}
 }
 function sowField(enc,timing,eye,vp,quality,resident){
  grassDraws=0;
  const mode=quality+4*resident;
  const changed=mode!==grassMode;
  const size=[112,160,224,288][quality];
  if(changed){
   grassMode=mode;grassStats={};sampleAfter=0;cacheVersion++
  }
  // The selection depends only on lens, tier and static ground. Exclude
  // time and road surface. Gusts and the vehicle wake run in the vertex stage.
  let same=!!resident&&!changed;
  if(resident)for(let i=0;i<15;i++){
   if(i===3)continue;
   if(plantView[i]!==frame[i+32])same=false;
   plantView[i]=frame[i+32]
  }
  grassReused=+same;
  const capacity=[1048576,2097152,3145728,5242880][quality];
  if(!meadow)meadow=createField(capacity);
  if(capacity>meadow.capacity){
   meadow.blade.destroy();
   meadow.capacity=capacity;
   meadow.blade=create(capacity*16,U.STORAGE|U.VERTEX);
   bindings[46]={buffer:meadow.blade};sowBlades.link()
  }
  const {args,jobs,stage}=meadow;
  if(changed)resetNursery(resident,size,capacity);
  if(!same){
   listSerial++;
   // Retain CPU culling at the level of whole 40 m plant beds. Only batch
   // ranges cross the bus. The GPU selects individual shrubs and flowers.
   fr.setFromProjectionMatrix({elements:vp});
   let n=0;
   for(const a of scatter.list){
    const d2=(eye[0]-a.x)**2+(eye[1]-a.y)**2+(eye[2]-a.z)**2;
    if(d2>(a.r+157)**2||!fr.intersectsSphere({center:a,radius:a.r}))continue;
    for(let i=0;i<a.n;i+=64){fieldJobs[n++]=a.offset+i;fieldJobs[n++]=Math.min(64,a.n-i)}
   }
   q.writeBuffer(args,0,initArgs);
   if(n)q.writeBuffer(jobs,0,fieldJobs,0,n);
   const cp=enc.beginComputePass({label:'Meadow selection',timestampWrites:timing?.stamp('meadow')});
   if(n)selectWoody(cp,n/2,1,1);
   if(resident){turnBank(cp,1);sowCached(cp,size,size,1)}
   else sowBlades(cp,size,size,1);
   cp.end();
  }else if(sampleSerial===listSerial)return null;
  const version=cacheVersion,serial=listSerial;
  // Sparse asynchronous counts for telemetry. No count is required to draw.
  if(samplePending||performance.now()<sampleAfter)return null;
  samplePending=true;sampleAfter=performance.now()+333;
  enc.copyBufferToBuffer(args,0,stage,0,initArgs.byteLength);
  return ()=>{
   stage.mapAsync(GPUMapMode.READ).then(()=>{
    const words=new Uint32Array(stage.getMappedRange());
    if(version===cacheVersion){sampleSerial=serial;grassStats={blades:words[1],blooms:words[11],shrubs:words[6]-words[11],cards:0,grassOverflow:words[10],
     grassTilesBuilt:resident?words[12]:undefined,grassTilesHit:resident?words[13]:undefined,
     grassRootsBuilt:resident?words[14]:undefined,grassUncached:resident?words[15]:undefined}}
    stage.unmap();samplePending=false
   },()=>{samplePending=false})
  }
 }

 const bounce=await makeBounce(d,code,bindings);
 let color,depth,mist,epoch=-1,oldH=0,oldW=0,oldDust=0,drawCount=0,covered=0,busy=0;
 const skyTable=[[768,192],[1728,448],[2560,672],[4096,1024]];
 const baseQuality=small?{shadow:1024,trees:0,sky:0,road:0,light:0,post:0,fog:0,mirror:0}:
   {shadow:2048,trees:0,sky:1,road:1,light:1,post:1,fog:1,mirror:1};
 let roadScale=1;
 // Rebind consumers only when the texture itself changes. Invalidate both
 // the main and mirror bind groups, including the wake's direct-light pass.
 function configure(g){
  let changed=false;
  if(shadowSide!==g.shadow){
   shadowSide=g.shadow;shadow.destroy();carMap.destroy();
   carMap=tex(carSide(shadowSide),carSide(shadowSide),'depth32float');
   bindings[28]=carMap.createView();
   shadow=tex(shadowSide,shadowSide,'depth32float');
   bindings[6]=shadow.createView();lightWake.link();changed=true
  }
  const nextSky=skyTable[g.sky];
  if(skySize[0]!==nextSky[0]){
   skySize=nextSky;sky.destroy();epoch=-1;
   sky=tex(...skySize,'rgba16float');bindings[12]=sky.createView();lightWake.link();changed=true
  }
  const scale=Math.max(1,g.road);
  if(roadScale!==scale){
   roadScale=scale;cache.destroy();
   cache=d.createTexture({size:[scale>=2?2048:1024,scale>=3?8192:4096],
     format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING});
   bindings[13]=cache.createView();refresh.link(bindings[13],scale);changed=true
  }
  if(changed){
   for(const pass of [skyg,scene,grove,fine,castCar,chips,glass,probe,groundCover,grass,integrateSky])pass.link();
   if(mirrorView)cabin.link();
   pines.link()
  }
 }
 function writeTracks(){
  if(dirtyHigh<dirtyLow)return;
  
  for(let l=Math.max(0,(dirtyLow-1)>>12);l<=(dirtyHigh>>12);l++){
   const y=Math.max(0,dirtyLow-4096*l);
   const rows=Math.min(l===63?4096:4097,dirtyHigh-4096*l+1)-y;
   q.writeTexture({texture:rut,origin:[0,y,l]},rdata,{offset:(4096*l+y)*rw,bytesPerRow:rw},[rw,rows,1])
  }
  dirtyLow=rh;dirtyHigh=-1;
 }
 function render(view,w,h,car,cam,gravel,time,dt,record){
  drawCount=0;covered=0;
  const g=cam.graphics||baseQuality;
  configure(g);
  const treeDistance=pineRanges[g.trees];
  frame.set([treeDistance,g.trees,[4,7,12,20][g.road],[1,4,9,16][g.light],
    [4,8,12,16][g.post],[48,96,144,192][g.fog],[40,88,112,144][g.sky],[31,48,68,88][g.sky]],140);
  // The eight extra effects are opt-in. Ultra keeps the original settings.
  frame.set([g.material??0,g.rich?g.indirect??0:0,g.forest??0,g.weather??0],160);
  frame.set([g.multibounce??0,g.aa??0,g.meadow??0,g.reflections??0],164);
  const rigCam=rig(car,cam,gravel,time);
  const {eye,aim,right,top,angle,p,x,y,f}=rigCam;
  // Leave the cockpit near plane unchanged. Above the canopy, recover
  // depth precision for the 18 cm gap between the road and its substrate.
  const altitude=cam.drone?Math.max(0,eye[1]-ground(eye[0],eye[2])):0;
  const near=lim((altitude-22)*.085,.085,34);
  const vp=lens(eye,aim,right,top,h/(angle*w),1/angle,false,near);
  let L=Vnorm(peakSuns[cam.light]),warm=cam.light===1;
  const sr=Vnorm(cross3([0,1,0],L)),su=cross3(L,sr);
  // Driving shadows stay anchored to the vehicle. Looking
  // backwards, going in-car or orbiting does not invalidate the window.
  let focus=Vadd(p,Vmul(f,12));
  if(cam.drone){
   const height=altitude;
   focus=Vadd(eye,Vmul(aim,lim(height/Math.max(.22,-aim[1]),12,175)));
   focus[1]=ground(focus[0],focus[2])+3
  }
  const sm=lens(focus,Vmul(L,-1),sr,su,1/72,1/72,true);
  const plan=sunPlan(sm,cam.light,shadowSide,g.cache!==0,updateObstacles());
  // sunOffset.zw are shared by the scene, mirror and finishing pass.
  frame.set([g.rich??+(g.light>=2),plan.u,plan.v,1/shadowSide,plan.fadeX,plan.fadeY,g.grade??1,g.sss??1],148);
  frame.set(vp);frame.set(sm,16);frame.set([...eye,time,...aim,angle,...right,w/h,...top,+gravel,
   ...L,warm?.734:.759, .295,.395,.545,.11,...(warm?[1.56,.784,.38]:[1.35,1.134,.898]),time,
   .16,9,cam.light===2?.79:1,steeringRotation(car),small?0:1,car.x,Math.sin(car.yaw),Math.cos(car.yaw),
   ...p,car.brake,...x,car.rpm,...y,car.damage,...f,+car.crashing],32);
  car.wheels.forEach((a,i)=>frame.set([a.angle,a.steer,a.compression,a.set],84+4*i));
  frame.set(car.wheels.map(w=>w.road),112);
  for(let i=0;i<4;i++)frame.set(car.structure.hubs.subarray(i*3,i*3+3),116+i*4);
  frame.set([car.impact,cam.exposure??1,...skySize],104);
  if(cam.drone){frame[55]=near;frame[64]=6900/(6900-near)}
  frame.set([car.s,car.speed,cam.drone?9:cam.mode===7&&!rigCam.inCar?0:cam.mode,car.grit||0],108);
  const showAir=cam.air!==0&&!cam.inspect;
  const count=showAir?dust.air.length:0,dustDiv=cam.air===2?1:2;
  let airRect=null;
  if(count){
   // Centre the coarse volume on the swept path. Cell-aligned origins
   // keep noise and silhouettes stationary while the camera pans.
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
   let minA=Infinity,minB=Infinity,maxA=-Infinity,maxB=-Infinity;
   for(const a of dust.air){
    const x=a.p[0],y=a.p[1],z=a.p[2],r=a.rx+.39,h=a.ry+.32;
    const A=x+z,B=x-z,span=(a.rx+2.6)*1.414214;
    minA=Math.min(minA,A-span);maxA=Math.max(maxA,A+span);
    minB=Math.min(minB,B-span);maxB=Math.max(maxB,B+span);
    x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r);
    y0=Math.min(y0,y-h);y1=Math.max(y1,y+h)
   }
   frame.set([minA,minB,maxA,maxB],156);
   frame[100]=lim(.5*(x0+x1)-p[0],-31,31);
   frame[101]=lim(.5*(y0+y1)-p[1],-7,7);
   frame[102]=lim(.5*(z0+z1)-p[2],-31,31);
   frame.set([x0,y0,z0,dust.flow,x1,y1,z1,+(Math.abs(cam.orbit||0)<.68)],132);
   airRect=wakeScissor(frame,Math.ceil(w/dustDiv),Math.ceil(h/dustDiv))
  }
  // Skip reconstruction when no eye ray can meet the wake. Its sources
  // keep moving on the physics clock and clearWake retires their previous
  // bricks the next time the wake enters view, including a camera cut.
  frame[103]=airRect?count:0;
  if(showAir&&(airRect||dust.bits.length))dust.pack(!!airRect);
  if(airRect)q.writeBuffer(kernels,0,dust.field,0,count*8);
  frame[119]=car.gear;
  const low=dirtyLow,high=dirtyHigh;
  q.writeBuffer(constants,0,frame);writeTracks();
  if(oldW!==w||oldH!==h){
    oldW=w;oldH=h;color?.destroy();depth?.destroy();
    color=tex(w,h,'rgba16float');depth=tex(w,h,'depth32float');
    bindings[8]=color.createView();bindings[9]=depth.createView();
    oldDust=0
  }
  if(oldDust!==dustDiv){
    oldDust=dustDiv;
    mist?.destroy();mist=tex(Math.ceil(w/dustDiv),Math.ceil(h/dustDiv),'rgba16float');
    bindings[20]=mist.createView();
    bounce.resize(w,h,post,post2);march.link()
  }
  let rearEye,rearVP;
  if(rigCam.inCar){
   // One shared rear image for the mirror and both side glasses. No car
   // or recursive mirrors, just the same visible course, sky and foliage.
   const factor=[.5,1,2,3][g.mirror??1];
   if(!mirrorView||mirrorColor.width!==544*factor){
    mirrorColor?.destroy();mirrorDepth?.destroy();
    mirrorColor=tex(544*factor,224*factor,'rgba16float');mirrorView=mirrorColor.createView();
    mirrorDepth=tex(544*factor,224*factor,'depth32float');bindings[21]=mirrorView;cabin.link()
   }
   const back=rig(car,{rear:true,mirror:true,mode:2},gravel,time);
   rearEye=back.eye;rearVP=lens(rearEye,back.aim,back.right,back.top,224/(544*.41),1/.41);
   rearFrame.set(frame);rearFrame.set(rearVP);
   rearFrame.set([...rearEye,time,...back.aim,.41,...back.right,544/224,...back.top,+gravel],32);
   rearFrame[110]=2;rearFrame[140]=0;
   q.writeBuffer(rearConstants,0,rearFrame)
  }
  const damagedGlass=updateGlass(car.structure);
  const enc=d.createCommandEncoder();
  const timing=clock?.(record);
  vehicle.update(timing?.compute(enc,'deform')||enc,car.structure);
  const passes=refresh(timing?.compute(enc,'road')||enc,car.s,gravel,low,high);
  function begin(view,dep,stage){
   return enc.beginRenderPass({timestampWrites:timing?.stamp(stage),colorAttachments:view?[{view,loadOp:'clear',storeOp:'store',clearValue:[.07,.12,.24,1]}]:[],
   depthStencilAttachment:dep?{view:dep.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}:undefined});
  }
  const skyKey=cam.light+4*frame[163];
  if(skyKey!==epoch){
   const pass=begin(sky.createView(),null,'sky');bake.use(pass);pass.draw(3);pass.end();epoch=skyKey
  }
  const readGrass=sowField(enc,timing,eye,vp,g.meadow||0,+!!g.resident);
  function visible(a,limit){
   const from=rearPass?rearEye:eye;
   const dx=a.x-from[0],dy=a.y-from[1],dz=a.z-from[2],d2=dx*dx+dy*dy+dz*dz;
   return d2<(limit+a.r)**2&&fr.intersectsSphere({center:a,radius:a.r})
  }
  function drawSet(pass){
   fr.setFromProjectionMatrix({elements:rearPass?rearVP:vp},false);
   scene.use(pass);
   pass.setVertexBuffer(0,terrain.buf);pass.setIndexBuffer(terrain.ind,'uint32');
   // The drone sees beyond the driving corridor. Keep the coarse ribbon
   // with its host terrain all the way to the fully fogged horizon.
   const aerial=!!cam.drone&&!rearPass;
   const ribbon=aerial?4930:1200,sideObjects=aerial?1100:485,groundRange=aerial?4930:4700;
   // Clamp the fine mesh by distance to the tile as well as station.
   // A long lens retains full displacement farther into the shot.
   const fineReach=aerial?115*Math.max(1,.45/angle):0;
   const tiles=[];
   for(const a of terrain.list){
    if(!visible(a,rearPass?520:a.cat===1?ribbon:a.cat===2?sideObjects:groundRange))continue;
    if(a.cat===1&&Math.abs(a.start+48-car.s)<87&&
       (!aerial||Math.hypot(eye[0]-a.x,eye[1]-a.y,eye[2]-a.z)<fineReach+a.r)){
     tiles.push(a.start+24);continue
    }
    pass.drawIndexed(a.n,1,a.offset,a.base);drawCount++
   }
   if(!rearPass&&!cam.rear&&(cam.drone||cam.inspect||cam.mode!==2)){
    if(rigCam.inCar)cabin.use(pass);
    vehicle.draw(pass,cam.section,rigCam.inCar);drawCount++
   }
   fine.use(pass);pass.setIndexBuffer(fineIndex,'uint32');
   for(let tile of tiles){pass.drawIndexed(patch.length,1,0,0,tile);drawCount++}
   if(!rearPass){chips.use(pass);pass.draw(12,128*320);drawCount++}
   // Front-to-back clusters let the depth test reject distant foliage.
   const from=rearPass?rearEye:eye,trees=[];
   for(const a of forest.list)if(visible(a,rearPass?390:aerial?4600:1460)){
    a.d2=(from[0]-a.x)**2+(from[2]-a.z)**2;
    trees.push(a)
   }
   trees.sort((a,b)=>a.d2-b.d2);
   if(!rearPass&&treeDistance)drawCount+=pines.draw(pass,eye,treeDistance,fr,angle,g.forest,aerial);
   grove.use(pass);pass.setVertexBuffer(0,forest.buf);
   for(const a of trees){
    pass.draw(6,a.n,0,a.offset);drawCount++;if(!rearPass)covered+=a.n
   }
   if(!rearPass){
    const {blade,botany,args,index}=meadow;
    grass.use(pass);pass.setVertexBuffer(0,blade);pass.setIndexBuffer(index,'uint16');
    pass.drawIndexedIndirect(args,0);
    groundCover.use(pass);pass.setVertexBuffer(0,botany);pass.setIndexBuffer(index,'uint16');
    pass.drawIndexedIndirect(args,20);grassDraws=2;drawCount+=2
   }
  }
  if(plan.mode){
   const partial=plan.mode===2;
   const sun=enc.beginRenderPass({label:'Resident scenery',timestampWrites:timing?.stamp('shadows'),
    colorAttachments:[],depthStencilAttachment:{view:bindings[6],depthLoadOp:partial?'load':'clear',depthClearValue:1,depthStoreOp:'store'}});
   for(let i=0;i<plan.tiles.length;i++){
    const tile=plan.tiles[i];
    // Separate uniforms because all queue writes precede this submission.
    const slot=stampBuffers[i]??={uniform:create(uniformBytes,U.UNIFORM),packet:new Float32Array(52)};
    slot.packet.set(tile.cast,16);slot.packet.set(frame.subarray(48,52),48);
    q.writeBuffer(slot.uniform,0,slot.packet);
    sun.setScissorRect(tile.x,tile.y,tile.w,tile.h);
    if(partial){clearSun.use(sun);sun.draw(3);drawCount++}
    const scale=2/shadowSide,l=tile.x*scale-1,t=1-tile.y*scale;
    const r=l+tile.w*scale,bot=t-tile.h*scale;
    castG.use(sun,i);sun.setVertexBuffer(0,terrain.buf);sun.setIndexBuffer(terrain.ind,'uint32');
    for(const a of terrain.list)if(shadowOverlap(a.box,tile.cast,l,t,r,bot)){
     sun.drawIndexed(a.n,1,a.offset,a.base);drawCount++
    }
    castP.use(sun,i);sun.setVertexBuffer(0,forest.buf);
    for(const a of forest.list)if(shadowOverlap(a.box,tile.cast,l,t,r,bot)){
     sun.draw(6,a.n,0,a.offset);drawCount++
    }
   }
   sun.end()
  }
  let pass=begin(null,carMap,'vehicleShadow');castCar.use(pass);
  vehicle.draw(pass,cam.section);drawCount++;pass.end();
  const gatherSky=frame[148]>.5&&frame[161]>.5;
  if(gatherSky||(frame[148]>.5&&!cam.rear&&(cam.drone||rigCam.inCar||cam.mode!==2||cam.inspect))){
   // Premultiplied colour, transparent sky. A single panorama covers
   // paint, trim and glass, including trees outside the camera frustum.
   pass=enc.beginRenderPass({label:'Canopy reflection',timestampWrites:timing?.stamp('probe'),
    colorAttachments:[{view:bindings[23],loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],
    depthStencilAttachment:{view:canopyZ.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
   probe.use(pass);pass.setVertexBuffer(0,forest.buf);
   for(const a of forest.list){
    const focus=cam.drone?eye:p;
    if(Math.abs(a.x-focus[0])>249||Math.abs(a.z-focus[2])>249)continue;
    pass.draw(12,a.n,0,a.offset);drawCount++
   }
   pass.end()
  }
  if(gatherSky){
   pass=begin(bindings[55],null,'probe');
   integrateSky.use(pass);pass.draw(3);pass.end();drawCount++
  }
  if(rigCam.inCar){
   rearPass=true;pass=begin(mirrorView,mirrorDepth,'mirror');
   drawSet(pass);skyg.use(pass);pass.draw(3);pass.end();rearPass=false;
   drawCount++
  }
  pass=begin(color.createView(),depth,'scene');
  drawSet(pass);skyg.use(pass);pass.draw(3);
  if(showAir&&dust.bits.length){q.writeBuffer(particles,0,dust.buf,0,dust.bits.length*8);clouds.use(pass);pass.setVertexBuffer(0,particles);pass.draw(6,dust.bits.length)}
  if(rigCam.inCar&&(damagedGlass||frame[148]>.5)){glass.use(pass);vehicle.panes(pass);drawCount++}
  pass.end();
  if(airRect){
   const cp=enc.beginComputePass({timestampWrites:timing?.stamp('volume')});
   clearWake(cp,16,12,64);seedWake(cp,count,2);lightWake(cp,16,12,64);cp.end();
   // Pixels outside the scissor must be transparent for full and
   // bilateral half-resolution compositing, including when it shrinks.
   pass=enc.beginRenderPass({timestampWrites:timing?.stamp('march'),
    colorAttachments:[{view:bindings[20],loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]});
   pass.setScissorRect(...airRect);
   march.use(pass);pass.draw(3);pass.end();
   drawCount++
  }
  const finishPass=bounce.render(enc,frame,cam,timing);if(frame[148]>.5)drawCount+=1+(frame[161]>.5&&frame[164]>.5?1:0);
  pass=begin(view,null,'post');finishPass.use(pass);pass.draw(3);pass.end();
  timing?.resolve(enc);
  const cmd=enc.finish();
  if(record)record.inFlight=busy;
  const start=record?performance.now():0;
  q.submit([cmd]);busy++;readGrass?.();
  q.onSubmittedWorkDone().then(()=>{
   busy--;if(record)record.queueMs=performance.now()-start
  },()=>busy--);
  timing?.read();
  return {calls:drawCount+2,grassDraws,...grassStats,grassReused,
   ...(grassReused?{grassRootsBuilt:0,grassTilesBuilt:0,grassTilesHit:0,grassUncached:0}:{}),trees:covered,shadowUpdate:plan.mode,shadowArea:plan.area,pineParts:treeDistance?pines.parts:0,nearTrees:treeDistance?pines.submitted:0,passes,fov:Math.atan(angle)*360/Math.PI}
 }
 return {render,dust,get busy(){return busy>=2}}
}
