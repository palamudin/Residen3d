// Broadcast truck. A lens is set at the cut, or by the operator. No
// automatic refit, camera push, speed zoom or FOV blending during a take.
function rrDirector(race){
 const drone={eye:[0,0,0],aim:[0,0,-1],lock:false,back:false,fov:45};
 const camera={drone,mode:0,lockedOrbit:true,rear:false,orbit:0,zoom:1,raise:0};
 const names=['Helicopter','Drone chase','Roadside wide','Roadside pan','Duel','Lead car','Service','Orbit','Wheel','Reverse','Impact','Overhead'];
 const glass=[46,34,43,47,43,34,41,37,69,57,45,43];
 const duration=[4.7,4.3,4.1,4.4,4.7,3.85,3.5,5,2,2.2,3.4,4.4];
 const levels={finish:8,hit:6,repair:4,road:2};
 let lastBank=-10,lastWide=-14,duels=0;
 const prefs=race.framing??={fov:[],yaw:null,pitch:.3};
 let driver,pair,style=0,manual=-1,locked=null,serial=0,age=0,side=1,last=-Infinity;
 let s,x,y,v,site,aim,posted,seenBest,angle=0,reason='',previousRace=race.round,hold=0;
 const find=id=>race.drivers.find(d=>d.id===id);
 const body=d=>race.pose?.(d.c)??d.c;
 const pose=d=>rig(body(d),{poseOnly:true},gravel,race.time);
 const gap=(a,b)=>Math.hypot(a.c.s-b.c.s,a.c.x-b.c.x);
 const seen=new Map(),board=new Map();
 function other(a){
  let pick,sep=13;
  for(const b of race.drivers)if(b!==a&&!b.done&&!b.c.off&&!b.c.wrecked){
   const g=gap(a,b);if(g<sep){sep=g;pick=b}
  }
  return pick
 }
 function cut(d,k,why,partner){
  // Alternate close coverage with views that explain where the other
  // car is. Use the pan head for a pass, the fixed bank for its setup.
  if(manual<0&&k===4&&partner!=null){
   const t=race.time,mate=find(partner),caught=mate&&mate.c.s<=d.c.s;
   const chase=!caught&&mate&&mate.c.s-d.c.s>3;
   duels++;
   if(t-lastBank>9&&d.c.speed>10){
    k=t-lastWide>20&&why!=='Overtake'?2:3
   }else if(style===4||style===3||duels%3===0){
    k=chase||!caught&&style!==1?1:style===0?4:0
   }
  }
  if(manual<0&&k===5&&style===5&&driver!==d)k=why==='Finish'?0:1;
  if(k===2||k===3)lastBank=race.time;
  if(k===2)lastWide=race.time;
  driver=d;style=k;reason=why;serial++;age=hold=0;aim=site=null;
  const c=body(d);s=c.s;x=c.x;y=pose(d).center[1];v=lim(c.speed,-25,70);
  const bend=road(s+20).curvature;
  side=Math.abs(bend)>.003?-Math.sign(bend):x>0?-1:1;
  pair=partner??other(d)?.id;
  seen.set(d.id,race.time);
  drone.fov=prefs.fov[k]??glass[k];drone.right=null;
  if(k===7&&prefs.yaw==null)prefs.yaw=road(s).heading-.7;
  if(k===2||k===3){
   // Plant the tripod only once. An arc of the road, rather than a
   // sliding camera offset, defines where the next marshal picks up.
   const wide=k===2,range=lim(Math.max(v,7)*(wide?2.8:1.98),17,wide?75:50);
   let ahead=range+(wide?12:0);
   for(let i=16;i<ahead;i+=4)if(Math.abs(axangle(road(s+i).heading-road(s).heading))>.52){ahead=i;break}
   const lane=road(s+ahead);
   if(Math.abs(lane.curvature)>.003)side=-Math.sign(lane.curvature);
   const eye=at(lane,side*5.75,wide?4.2:2.75);
   eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+(wide?3.6:1.75));
   const midpoint=s+Math.max(0,(ahead-12)*.58);
   const a=at(road(midpoint),.35*x,1.06);
   const forward=Vnorm(Vsub(a,eye));
   site={eye,a,station:s+ahead,forward,right:Vnorm(cross3(forward,[0,1,0]))};
  }
 }
 function choose(){
  let who,top=-Infinity;
  for(const d of race.drivers){
   const c=d.c,b=other(d);
   const score=(b?Math.max(0,12-gap(b,d))*.55:0)+(d.rank===1?2.4:0)
    +Math.min(3,Math.abs(road(c.s).curvature)*122)
    +Math.min(5,(race.time-(seen.get(d.id)??-20))*.57)
    +lim(c.speed/9,0,2)-(c.off||c.wrecked?9:0)-(d.done?50:0);
   if(score>top){who=d;top=score}
  }
  return who
 }
 function cue(e,priority,life,view,why,partner){
  if(!e||priority==null||e.time>race.time+.04||race.time-e.time>life)return;
  const key=e.kind+'/'+e.id;
  if(board.get(key)===e.time)return;
  board.set(key,e.time);
  if(!posted||priority>=posted.priority)posted={...e,priority,life,view,why,partner}
 }
 function direct(now){
  if(locked!=null&&!find(locked)){locked=null;manual=-1;driver=null}
  const current=find(locked??driver?.id);
  if(!current||previousRace!==race.round||now<last-.25){
   board.clear();seen.clear();posted=seenBest=null;lastBank=-10;lastWide=-14;duels=0;previousRace=race.round;
   const local=race.local;
   if(locked==null&&local?.done&&now-local.result<.8){
    cut(local,10,'Finish');hold=3.35;return
   }
   const battle=race.sectors?.battle;
   cut(find(locked)||find(battle?.id)||race.drivers.find(d=>d.rank===1)||choose(),
    manual<0?(now<.8?0:battle?4:1):manual,manual>=0?'Manual':now<.8?'Grid':battle?'Battle':'On stage',battle?.other);return
  }
  driver=current;
  let out=false;
  if(site){
   const q=Vsub(pose(driver).center,site.eye);
   const a=lim((globalThis.innerWidth||16)/(globalThis.innerHeight||9),.55,2.4);
   const z=dot3(q,site.forward);
   out=style===3?driver.c.s>site.station+Math.max(10,v*1.02):
    driver.c.s>site.station-11||z<4||Math.abs(dot3(q,site.right))>z*.31*a||
    Math.abs(dot3(q,cross3(site.right,site.forward)))>z*.31;
  }
  if(manual>=0){
   if(out&&age>.35)cut(driver,manual,'Manual');
   return
  }
  if(now<.8)return;
  if(race.local===driver&&driver.done&&now-driver.result<3.35&&style===10)return;
  const sector=race.sectors?.latest,b=race.sectors?.battle;
  if(posted&&now-posted.time>posted.life)posted=null;
  if(sector&&sector!==seenBest&&sector.age<2.2){
   seenBest=sector;
   cue({time:sector.at,id:sector.id,kind:'split'+sector.sector},sector.gap>0?7:4,2.6,5,'Fastest S'+sector.sector)
  }
  const e=race.event;
  if(e)cue(e,levels[e.kind],e.kind==='finish'?1.8:1.55,
    ({finish:5,hit:10,repair:6,road:11})[e.kind],({finish:'Finish',hit:'Contact',repair:'Repair',road:'Surface shift'})[e.kind]);
  const together=b&&(driver.id===b.id||driver.id===b.other);
  if(b?.pass&&b.age<1.25&&!together)cue({time:Math.round((now-b.age)*100)/100,id:b.id,kind:'pass'},5,2,4,'Overtake',b.other);
  if(together&&b.pass&&style===4)hold=Math.max(hold,Math.min(6.1,age+1.1-b.age));
  // Let a pan clear the camera before switching to another duel.
  if(style===3&&driver.c.s>site.station-13&&driver.c.s<site.station+11)
   hold=Math.max(hold,Math.min(4.15,age+.37));
  if(posted&&age>=(posted.priority>=6?1.65:Math.max(hold,2.62))){
   const p=posted,d=find(p.id);posted=null;
   if(d&&(!d.done||now-d.result<2.5||p.kind==='hit')){
    if(driver===d&&style===p.view){reason=p.why;hold=Math.max(hold,age+1.1)}
    else{cut(d,p.view,p.why,p.partner);return}
   }
  }
  if(b&&!together&&b.distance<7&&age>Math.max(3.18,hold)&&find(b.id)){
   cut(find(b.id),4,'Battle',b.other);return
  }
  const leave=out||driver.done&&age>2.25&&now-driver.result>2.2||driver.c.wrecked&&age>2.9;
  if(age<1.25||!leave&&age<Math.max(duration[style],hold))return;
  const d=b&&b.distance<12&&find(b.id)||choose();
  let k,why;
  if(b&&b.distance<12){
   k=4;why=b.pass?'Overtake':'Battle'
  }else if(d.pitting&&style!==6){k=6;why='Repair'}
  else{
   const bend=Math.abs(road(d.c.s+26).curvature);
   const sequence=bend>.009?[3,0,1,2,5,4]:[1,2,0,3,5,11];
   k=sequence[angle++%sequence.length];if(k===style)k=sequence[angle++%sequence.length];
   if((k===2||k===3)&&d.c.speed<6)k=style===0?5:0;
   why=d.rank===1?'Leader':bend>.009?'Corner':'On stage'
  }
  cut(d,k,why,b?.other)
 }
 function update(delta=0){
  if(!race.drivers.length)return;
  const now=race.time,dt=lim(delta,0,.15);
  age+=dt;direct(now);last=now;
  const c=body(driver),p=pose(driver).center;
  if(Math.abs(c.s-s)>15+Math.abs(v)*dt||Math.abs(c.x-x)>12)cut(driver,style,reason);
  const blend=k=>aim?1-Math.exp(-dt*k):1;
  v=lerp(v,lim(c.speed,-25,70),blend(7));
  s=lerp(s+(c.crashing?0:v*dt),c.s,blend(12));
  x=lerp(x,c.x,blend(12));
  const lane=road(s);
  y=lerp(y+lane.grade*v*dt,p[1],blend(12));
  let a=at(lane,x);a[1]=y+.15;
  let eye,dist=-8.7,w=lim(x*.64+side*.84,-3.8,3.8),h=2.15,lead=1.35;
  const peer=find(pair),mates=peer&&!peer.c.off?1-smooth(10,17,gap(driver,peer)):0;
  if(style===8||style===9){
   const m=rig(c,{mode:style===8?5:2,rear:style===9},gravel,now);
   drone.eye=m.eye;drone.aim=m.aim;drone.right=m.right;aim=m.aim;return
  }
  if(site){
   drone.eye=site.eye.slice();
   // On the pan head, leave a little space in the direction of travel.
   // The pan crosses the apex at the actual speed of the car.
   drone.aim=style===2?site.forward:Vnorm(Vsub(Vadd(a,Vmul(lane.d,.36)),site.eye));
   aim=a;return
  }
  switch(style){
   case 0:
    if(reason==='Grid'){dist=-34;w=side*3.6;h=19;lead=-8.8}
    else{dist=-16;w=side*3.9;h=13.4;lead=2.75}
    break;
   case 4:
    if(mates)a=Vadd(a,Vmul(Vsub(pose(peer).center,a),mates*.48));
    dist=-12+(mates?(peer.c.s-s)*mates*.48:0);h=7.3;w=side*3.3;lead=.55;
    break;
   case 5:dist=9.6;w=side*2.1;h=1.54;lead=-.51;break;
   case 6:dist=-5.63;w=-3.8;h=1.63;lead=.1;break;
   case 7:{
    a=Vadd(p,[0,.1,0]);const yaw=prefs.yaw,b=prefs.pitch,r=9.2*Math.cos(b);
    eye=Vadd(a,[-r*Math.sin(yaw),9.2*Math.sin(b),r*Math.cos(yaw)]);lead=0;break
   }
   case 10:dist=-8.8;w=side*3.8;h=5.1;lead=.05;break;
   case 11:dist=-5;w=side*1.4;h=19;lead=2.5;break
  }
  if(!eye){
   eye=at(road(s+dist),w,h);
   if(c.off||Math.abs(c.x)>6.5||c.lift>1){
    eye=Vadd(p,Vadd(Vmul(lane.d,dist),Vmul(lane.right,w)));eye[1]+=h;
    a=p;lead=0
   }
  }
  a=Vadd(a,Vmul(lane.d,lead));
  for(let i=0;i<4;i++){
   const u=.2*i;
   eye[1]+=Math.max(0,ground(lerp(eye[0],a[0],u),lerp(eye[2],a[2],u))+.47-lerp(eye[1],a[1],u))/(1-u)
  }
  drone.aim=Vnorm(Vsub(a,eye));drone.eye=eye;aim=a
 }
 function select(k){
  if(!driver)return;
  locked=driver.id;manual=(k+names.length)%names.length;posted=null;
  cut(driver,manual,'Manual');update()
 }
 return {camera,update,select,names,get driver(){return driver},get cut(){return serial},
  get label(){return names[style]},get index(){return style},get reason(){return reason},
  get autoMode(){return locked===null},get orbit(){return manual===7},
  zoom(n){prefs.fov[style]=drone.fov=lim(drone.fov*Math.exp(lim(n,-500,500)*.001),12,96)},
  resetLens(){prefs.fov[style]=null;drone.fov=glass[style]},
  orbitBy(dx,dy){if(manual===7){prefs.yaw-=dx*.007;prefs.pitch=lim(prefs.pitch+dy*.005,.045,1.48);update()}},
  auto(){locked=null;manual=-1;posted=null;driver=null;update()},
  target(delta){
   const a=race.drivers;if(!a.length)return;
   const d=a[(a.indexOf(driver)+delta+a.length)%a.length];
   locked=d.id;manual=manual<0?1:manual;posted=null;cut(d,manual,'Manual');update()
  },
  shot(delta){select(style+delta)}
 }
}
