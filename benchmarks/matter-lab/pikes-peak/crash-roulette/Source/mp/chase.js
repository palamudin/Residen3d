 }else if(chase&&cam.lockedOrbit){
  const {yaw:a,pitch:b,distance:r,lens}=cam.lockedOrbit;
  aim=[Math.sin(a)*Math.cos(b),-Math.sin(b),-Math.cos(a)*Math.cos(b)];
  // Pull the boom straight in at a bank. Keep the requested angle and
  // zoom intact and ease back to full extension once there is room.
  const owner=car.viewOwner||car,old=orbitViews.get(owner);
  const clear=d=>center[1]-aim[1]*d>ground(center[0]-aim[0]*d,center[2]-aim[2]*d)+.23;
  let reach=r;
  for(let n=Math.ceil(r),i=1;i<=n;i++){
   let hi=i*r/n;
   if(clear(hi))continue;
   let lo=(i-1)*r/n;
   for(let j=0;j<5;j++){
    const mid=.5*(lo+hi);
    if(clear(mid))lo=mid;else hi=mid
   }
   reach=Math.max(.25,lo);break
  }
  if(old&&old.lock===cam.lockedOrbit&&old.wheels===owner.wheels&&time>=old.t&&old.clipped){
   reach=Math.min(reach,old.r+14*(time-old.t))
  }
  orbitViews.set(owner,{lock:cam.lockedOrbit,wheels:owner.wheels,t:time,r:reach,clipped:reach<r});
  eye=Vsub(center,Vmul(aim,reach));
  angle=lens||drivingLens(cam.mode,0)
 }else if(chase){
  const owner=car.viewOwner||car,high=cam.mode===3,back=cam.mode===4,race=!high&&!back;
  let view=crashViews.get(owner);
  if(!view||view.body!==owner.wheels||view.mode!==cam.mode||time<view.stamp||
    (view.pos&&Math.hypot(...Vsub(view.pos,center))>15)||cam.freeOrbit){
   view={body:owner.wheels,mode:cam.mode,stamp:time,until:-1};
   crashViews.set(owner,view)
  }
  const dt=view.step=lim(time-view.stamp,0,.15);
  view.stamp=time;view.s=car.s;view.x=car.x;
  const orbit=cam.orbit||0,zoom=cam.zoom||1;
  const drift=.5*Math.sin(2*(car.yaw-(car.course??car.yaw)))*smooth(.6,4,Math.abs(car.speed));
  const bearing=orbit+(back?PI:0)+car.yaw-(back?.46:.66+.34*Math.abs(drift))*drift;
  const offset=Vnorm(Vadd(Vmul(t.d,Math.cos(bearing)),Vmul(t.right,Math.sin(bearing))));
  const normal=Math.atan2(offset[0],-offset[2]);
  // Coast on the last reliable heading while the chassis is spinning.
  // This history belongs to the vehicle, including its interpolated poses.
  const spin=Math.abs(car.yawRate||0)>3.2||dt>0&&Math.abs(axangle(car.yaw-view.yaw))>Math.max(.055,4.4*dt);
  view.yaw=car.yaw;
  if(!cam.freeOrbit&&(car.crashing||car.impactBlend>.12||car.impact>.25||spin))view.until=time+.36;
  const hold=time<view.until;
  const recover=hold?0:smooth(0,.72,time-view.until);
  const mount=(key,goal,k,weight=1)=>{
   if(view[key]==null)view[key]=goal;
   else view[key]+=(goal-view[key])*(1-Math.exp(-k*dt))*weight;
   return view[key]
  };
  const follow=race?(1-lim(Math.abs(orbit)*1.7))*recover*smooth(2,11,car.longSpeed??car.speed):0;
  const arc=mount('arc',follow*Math.tanh((car.ay??0)*.064+(car.yawRate??0)*.49),5.6);
  const load=mount('load',follow*lim(-(car.ax??0)*.088,-.55,1),6);
  angle=mount('lens',angle,7,recover);
  const desired=normal+(race?arc*.161*lim((manual||angle)/.355,.64,1):0);
  let a=view.lastA??desired;
  const da=axangle(desired-a);
  if(hold)view.catching=true;
  if(!hold){
   const limit=(view.catching?1.82:4.1)*dt*recover;
   a+=lim(da*(1-Math.exp(-(view.catching?17-12.2*smooth(.02,.24,Math.abs(da)):17)*dt)),-limit,limit);
   if(Math.abs(da)<.02&&recover===1)view.catching=false
  }
  view.lastA=a;
  const weight=view.catching?recover*.38:recover;
  const distance=mount('radius',high?11.6:back?7.45:8.94+.31*v-.255*load,8,weight)*zoom;
  const slope=mount('slope',offset[1],9,weight),horizon=mount('horizon',rise(bearing),7,weight);
  const radius=distance*Math.sqrt(Math.max(0,1-slope*slope));
  const bob=mount('bob',lim(riseY,-.2,.2),12,weight)*recover;
  const height=mount('height',high?5.36:back?2.09:1.72+.25*v+.105*load,8,weight)*zoom+
    (cam.raise||0)+w*v*Math.sin(time*55)*recover-distance*slope-(race?.40*bob:0);
  // Isolate vertical impacts and lateral kicks from the boom. A short
  // velocity lead follows travel while filtering out alternating impulses.
  let focus=center;
  if(!cam.freeOrbit){
   if(view.pos&&dt>0){
    focus=center.map((p,i)=>{
     const vertical=i===1,span=vertical?1.05:1.35;
     const tau=(vertical?.108:.072)*(1-.72*recover);
     const lead=mount('v'+i,lim((p-view.pos[i])/dt,-88,88),8);
     const next=view.focus[i]+lead*dt;
     return p+lim((next-p)*Math.exp(-dt/tau),-span,span)
    })
   }else if(view.focus)focus=view.focus;
   view.pos=center;view.focus=focus
  }
  eye=Vadd(focus,[-radius*Math.sin(a),height,radius*Math.cos(a)]);
  clearBoom(eye,focus,view,1-recover);
  const lead=mount('lead',(back?1:lerp(race?4.18:3.15,0,lim(Math.abs(orbit)*1.3)))*(.28+.72*recover),4.4);
  const target=Vadd(focus,Vmul([Math.sin(a),slope,-Math.cos(a)],lead));
  target[1]+=.30+(high?.47:0)+.16*horizon*(1-lim(Math.abs(orbit)*1.3));
  if(race){
   target[0]+=Math.cos(a)*arc;target[2]+=Math.sin(a)*arc;
   target[1]+=.035-.40*bob
  }
  aim=Vnorm(Vsub(target,eye))
