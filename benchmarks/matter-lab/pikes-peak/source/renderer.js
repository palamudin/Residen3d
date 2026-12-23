function lens(pos,forward,right,up,scaleX,scaleY,shadow=false){
 const m=new Float32Array(16),n=.085,far=6900;
 for(let j=0;j<3;j++){
  m[4*j]=right[j]*scaleX;m[4*j+1]=up[j]*scaleY;
  m[4*j+2]=forward[j]*(shadow?1/400:far/(far-n));m[4*j+3]=shadow?0:forward[j]
 }
 for(let j=0;j<4;j++)m[12+j]=-m[j]*pos[0]-m[4+j]*pos[1]-m[8+j]*pos[2];
 m[14]+=shadow?.5:-far*n/(far-n);
 m[15]+=shadow?1:0;return m
}
const crashViews=new WeakMap();
function rig(car,cam,gravel,time){
 const t=road(car.s);
 const up=Vnorm(cross3(t.right,t.d)), fr=Vnorm(Vadd(Vmul(t.d,Math.cos(car.yaw)),Vmul(t.right,Math.sin(car.yaw))));
 const side=Vnorm(cross3(fr,up));
 // Apply full rotations about the local lateral and pitched forward axes.
 // Retain the body origin at axle level, with the tumble pivot 56 cm above it.
 const pitch=car.pitch+(car.tumblePitch||0),roll=car.roll+(car.tumbleRoll||0);
 const f=Vadd(Vmul(fr,Math.cos(pitch)),Vmul(up,Math.sin(pitch)));
 const x=Vsub(Vmul(side,Math.cos(roll)),Vmul(cross3(side,f),Math.sin(roll))),y=cross3(x,f);
 const riseY=(car.heave||0)+(car.lift||0);
 const base=at(t,car.x,.035-.012*Math.abs(car.x));
 const center=Vadd(base,[0,.56+riseY,0]);
 const p=Vsub(center,Vmul(y,.56));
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
 let eye,aim,angle=.466+v*.071;
 const chase=!cam.mode||cam.mode===3||cam.mode===4;
 if(cam.rear){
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
 }else if(chase||car.crashing||car.impactBlend>0){
  // Use an exterior cut for the axle, hood and bumper cameras. Blending an
  // axle-level eye through the vehicle would put it inside the cabin.
  const impact=chase?smooth(0,1,car.impactBlend??+car.crashing):1;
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
  angle=high?.465:.423+v*.052;
  if(impact>0){
   const elapsed=Math.max(0,car.crashTime||0),phase=smooth(.015,1.62,elapsed);
   const heading=(car.crashHeading??t.heading+(car.direction<0?PI:0))+(back?PI:0);
   const sweep=(car.crashSide||1)*(car.crashDirection??car.direction??1);
   if(view.anchor==null||elapsed<view.time){
    // Anchor to the incoming shot. Even while reversing or looking back,
    // the initial transition is a short arc rather than a trip through the car.
    view.anchor=chase?(view.azimuth??normal):heading;
    view.travel=lim(axangle(heading-view.anchor),-1.07,1.07);
    view.turn=0;view.entry=true
   }
   view.time=elapsed;
   const arc=view.anchor+smooth(0,.59,elapsed)*(view.travel+sweep*.24)+sweep*.62*phase;
   if(impact===1||!car.crashing)view.entry=false;
   // Entry inherits the pre-impact chase pose, before the first impulse
   // changes direction of travel. Unwrap the return through +/-pi.
   if(view.entry){
    if(view.offset)offset=view.offset;
    height=view.height??height;
    a=arc
   }else{
    const delta=axangle(normal-arc);
    view.turn=impact>=1?delta:view.turn+axangle(delta-view.turn);
    a=arc+(1-impact)*view.turn;
   }
   const arm=lim(zoom,.92,1.35)*((high?11.25:8.55)+.62*phase);
   const slope=lim(Math.cos(a-t.heading)*t.grade+Math.sin(a-t.heading)*t.bank,-.13,.13);
   const shock=.067*Math.exp(-4.3*elapsed)*Math.sin(elapsed*54);
   const boom=(high?4.28:2.08)+.93*phase+shock-arm*slope-.31*lim(riseY,0,5);
   radius=lerp(radius,arm,impact);height=lerp(height,boom,impact);
   angle=lerp(angle,.487-.042*phase,impact)
  }else{
   view.anchor=null;view.offset=offset;view.azimuth=normal;view.height=height
  }
  // A second hit can arrive midway through the return. Limit only the
  // orbital rate, leaving all translation and chassis rotation untouched.
  if(view.lastA!=null&&(impact>0||view.catching||car.impact>0&&!orbit)){
   const step=axangle(a-view.lastA),limit=5.2*view.step;
   view.catching=Math.abs(step)>limit+.00001;
   a=view.lastA+lim(step,-limit,limit)
  }
  view.lastA=a;
  eye=Vadd(center,[-radius*Math.sin(a),height,radius*Math.cos(a)]);
  clearBoom(eye,center,view,impact);
  const lead=(back?1:lerp(3.15,0,lim(Math.abs(orbit)*1.3)))*(1-impact);
  const target=Vadd(center,Vmul([Math.sin(a),offset[1],-Math.cos(a)],lead));
  target[1]+=(1-impact)*(.30+(high?.47:0)+.16*rise(bearing)*(1-lim(Math.abs(orbit)*1.3)));
  aim=Vnorm(Vsub(target,eye))
 }else if(cam.mode===6){
  eye=Vadd(p,Vadd(Vmul(x,1.39),Vadd(Vmul(y,.45+wobble*.24),Vmul(f,-.42))));
  aim=Vnorm(Vadd(Vmul(f,-1),Vadd(Vmul(x,-.11),Vmul(y,-.318))));angle=.634;
 }else if(cam.mode===5){
  eye=Vadd(p,Vadd(Vmul(x,1.29),Vadd(Vmul(y,.41+wobble*.23),Vmul(f,.55))));
  aim=Vnorm(Vadd(f,Vadd(Vmul(x,.062),Vmul(y,-.239))));angle=.685;
 }else if(cam.mode===1||cam.mode===2){
  const hood=cam.mode===1;
  eye=Vadd(p,Vadd(Vmul(y,(hood?1.31:.51)+wobble),Vmul(f,hood?1.065:2.54)));
  aim=Vnorm(Vadd(f,Vmul(y,(hood?-.083:-.02)+rise(car.yaw)*.026)));angle=.577+v*.056;
 }
 if(!cam.inspect&&!car.crashing&&!(car.impactBlend>0)&&(cam.mode===5||cam.mode===6)){
  const hubs=car.structure.hubs,a=cam.mode===5?3:9;
  eye=Vadd(eye,Vadd(Vmul(x,hubs[a]),Vadd(Vmul(y,hubs[a+1]),Vmul(f,hubs[a+2]))))
 }
 const right=Vnorm(cross3(aim,[0,1,0])),top=cross3(right,aim);
 return {eye,aim,right,top,angle,p,x,y,f,base,center}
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
 pack(){
  let n=0;
  for(const b of this.bits){
   this.buf.set([b.p[0],b.p[1],b.p[2],2*b.radius,b.alpha,b.size,1,b.age],n);n+=8
  }
  n=0;
  for(const a of this.air){
   this.field[n++]=a.p[0];this.field[n++]=a.p[1];this.field[n++]=a.p[2];this.field[n++]=a.rx;
   this.field[n++]=a.ry;this.field[n++]=a.rho;
   this.field[n++]=a.kind===2?1:0;this.field[n++]=a.p[1]-a.base
  }
 }
}
async function makeRenderer(d,shader,assets,format,report,small=false){
 const q=d.queue,T=GPUTextureUsage,U=GPUBufferUsage;
 const fr=await createResidentTreeFrustum(assets.sim);
 const code=d.createShaderModule({code:shader.replace('// LOOKUP',roadLookupWGSL)});
 const check=await code.getCompilationInfo();
 for(let e of check.messages)if(e.type==='error')throw Error(e.lineNum+' '+e.message);
 const create=(size,usage,data=null)=>{
  const b=d.createBuffer({size,usage:usage|U.COPY_DST});if(data)q.writeBuffer(b,0,data);return b
 };
 const frame=new Float32Array(140),constants=create(frame.byteLength,U.UNIFORM);
 const clampSampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
 const rep=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'});
 const shadowSampler=d.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'});
 function tex(w,h,format){return d.createTexture({size:[w,h],format,usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING})}
 const shadowSide=small?1024:2048;
 const shadow=tex(shadowSide,shadowSide,'depth32float'),skySize=small?[768,192]:[1728,448],sky=tex(...skySize,'rgba16float');
 const rut=d.createTexture({size:[512,4097,64],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 const grit=d.createTexture({size:[2048,2049],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST});
 const gritData=buildGrit();
 for(let i=0;i<32;i++)q.writeTexture({texture:grit,origin:[i*64,0]},gritData,{offset:64*i*2048,bytesPerRow:64},[64,i===31?2048:2049]);
 const cache=d.createTexture({size:[1024,4096],format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING});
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
 const bindings=[{buffer:constants},rep,clampSampler,pack(assets.trees,384,768,4),pack(assets.pavement,1024,1024,2),rut.createView({dimension:'2d-array'}),shadow.createView(),shadowSampler,null,null,
 pack(assets.sky,64,40,24,'rgba16float',8,true),pack(assets.puffs,64,64,64,'rg8unorm',2,true),sky.createView(),cache.createView(),grit.createView(),{buffer:create(spine.byteLength,U.STORAGE,spine)}];
 const relief=makeRelief(d,bindings,bindings[13]);
 const dust=new Spray(),particles=create(dust.buf.byteLength,U.VERTEX);
 const kernels=create(dust.field.byteLength,U.STORAGE);
 const cells=create(128*48*256*16,U.STORAGE);
 const cloud=d.createTexture({size:[128,48,256],dimension:'3d',format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING});
 const volume=cloud.createView();
 bindings.push({buffer:kernels},{buffer:cells},volume,volume,null);
 async function kernel(name,ids){
  const pipeline=await d.createComputePipelineAsync({layout:'auto',label:name,compute:{module:code,entryPoint:name}});
  const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))});
  return (pass,...size)=>{pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(...size)}
 }
 const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
 const plant={arrayStride:32,stepMode:'instance',attributes:[{shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x4',offset:16}]};
 const make=async(v,f,b,mode,ids)=>{
  const depth=mode==='shade'||mode==='shadow'||mode==='back'||mode==='trail',shadowOnly=mode==='shadow';
  const alpha={srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'};
  const target={format:mode==='post'?format:'rgba16float'};
  if(mode==='trail')target.blend={color:alpha,alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
  const pip=await d.createRenderPipelineAsync({label:v+'/'+f,layout:'auto',vertex:{module:code,entryPoint:v,buffers:b?[b]:[]},fragment:f?{module:code,entryPoint:f,targets:shadowOnly?[]:[target]}:undefined,primitive:{topology:'triangle-list',cullMode:'none'},
   depthStencil:depth?{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:mode!=='trail'&&mode!=='back',depthBias:shadowOnly?2:0,depthBiasSlopeScale:shadowOnly?1.3:0}:undefined});
  let group;
  const link=()=>{group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))})};
  if(mode!=='post'&&mode!=='wake')link();
  return {use(pass){pass.setPipeline(pip);pass.setBindGroup(0,group)},link}
 };
 const ready=Promise.all([
  make('fullscreen','skyBake',null,'bake',[0,1,2,10,11]),
  make('fullscreen','skyFS',null,'back',[0,1,12]),
  make('shadowGeo',null,geo,'shadow',[0,1,2,5,13]),
  make('castTree','cutout',plant,'shadow',[0,2,3]),
  make('geo','shade',geo,'shade',[0,1,2,4,5,6,7,12,13,14,15]),
  make('plant','leaves',plant,'shade',[0,2,3,6,7]),
  make('trail','dust',plant,'trail',[0]),
  make('fullscreen','finish',null,'post',[0,2,8,9,20]),
  make('fineRoad','shade',null,'shade',[0,1,2,4,5,6,7,12,13,14,15]),
  make('fineShadow',null,null,'shadow',[0,1,2,5,13,15]),
  make('chipsVS','chipsFS',null,'shade',[0,1,2,6,7,13,14,15]),relief,
  kernel('seedWake',[0,16,17]),kernel('lightWake',[0,6,7,17,18]),
  make('fullscreen','wakeFS',null,'wake',[0,1,2,9,11,19])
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
 env=env||worldData();
 function combine(list,indexed){
  let v=0,i=0;
  for(let a of list){v+=a.buf.length;i+=a.ind?.length||0}
  const buf=create(v*4,U.VERTEX),ind=indexed?create(i*4,U.INDEX):null;
  v=i=0;
  for(let a of list){
   q.writeBuffer(buf,v*4,a.buf);
   a.offset=indexed?i:v/8;a.n=indexed?a.ind.length:a.buf.length/8;a.base=v/10;
   v+=a.buf.length;a.buf=null;
   if(indexed){q.writeBuffer(ind,i*4,a.ind);i+=a.ind.length;a.ind=null}
  }
  return {buf,ind,list}
 }
 const terrain=combine(env.meshes,true),forest=combine(env.plants,false),scatter=combine(env.blocks,false);
 await report('Binding the Virek body and wheels');
 const vehicle=await createGpuBody(d,create);
 const [bake,skyg,castG,castP,scene,grove,clouds,post,fine,fineCast,chips,refresh,seedWake,lightWake,march]=await ready;
 let color,depth,mist,epoch=-1,oldH=0,oldW=0,drawCount=0,covered=0,busy=0;
 function writeTracks(){
  if(dirtyHigh<dirtyLow)return;
  
  for(let l=Math.max(0,(dirtyLow-1)>>12);l<=(dirtyHigh>>12);l++){
   const y=Math.max(0,dirtyLow-4096*l);
   const rows=Math.min(l===63?4096:4097,dirtyHigh-4096*l+1)-y;
   q.writeTexture({texture:rut,origin:[0,y,l]},rdata,{offset:(4096*l+y)*rw,bytesPerRow:rw},[rw,rows,1])
  }
  dirtyLow=rh;dirtyHigh=-1;
 }
 function render(view,w,h,car,cam,gravel,time,dt){
  drawCount=0;covered=0;
  const rigCam=rig(car,cam,gravel,time);
  const {eye,aim,right,top,angle,p,x,y,f}=rigCam;
  const vp=lens(eye,aim,right,top,h/(angle*w),1/angle);
  let L=Vnorm([[.46,.52,-.74],[-.93,.24,-.32],[.55,.85,.27]][cam.light]),warm=cam.light===1;
  const sr=Vnorm(cross3([0,1,0],L)),su=cross3(L,sr);
  const sm=lens(Vadd(p,Vmul(aim,26)),Vmul(L,-1),sr,su,1/72,1/72,true);
  frame.set(vp);frame.set(sm,16);frame.set([...eye,time,...aim,angle,...right,w/h,...top,+gravel,
   ...L,warm?.734:.759, .295,.395,.545,.11,...(warm?[1.56,.784,.38]:[1.35,1.134,.898]),time,
   .16,9,cam.light===2?.79:1,0,small?0:1,car.x,Math.sin(car.yaw),Math.cos(car.yaw),
   ...p,car.brake,...x,car.rpm,...y,car.damage,...f,+car.crashing],32);
  car.wheels.forEach((a,i)=>frame.set([a.angle,a.steer,a.compression,a.set],84+4*i));
  frame.set(car.wheels.map(w=>w.road),112);
  for(let i=0;i<4;i++)frame.set(car.structure.hubs.subarray(i*3,i*3+3),116+i*4);
  frame.set([car.impact,cam.exposure??1,...skySize],104);
  frame.set([car.s,car.speed,cam.mode,car.grit||0],108);
  const count=cam.inspect?0:dust.air.length;
  frame[103]=count;
  if(count||dust.bits.length)dust.pack();
  if(count){
   // Centre the coarse volume on the swept path. Cell-aligned origins
   // keep noise and silhouettes stationary while the camera pans.
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
   for(const a of dust.air){
    const x=a.p[0],y=a.p[1],z=a.p[2],r=a.rx+.39,h=a.ry+.32;
    x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r);
    y0=Math.min(y0,y-h);y1=Math.max(y1,y+h)
   }
   frame[100]=lim(.5*(x0+x1)-p[0],-31,31);
   frame[101]=lim(.5*(y0+y1)-p[1],-7,7);
   frame[102]=lim(.5*(z0+z1)-p[2],-31,31);
   frame.set([x0,y0,z0,dust.flow,x1,y1,z1,+(Math.abs(cam.orbit||0)<.68)],132);
   q.writeBuffer(kernels,0,dust.field,0,count*8)
  }
  const low=dirtyLow,high=dirtyHigh;
  q.writeBuffer(constants,0,frame);writeTracks();
  if(oldW!==w||oldH!==h){
    oldW=w;oldH=h;color?.destroy();depth?.destroy();
    color=tex(w,h,'rgba16float');depth=tex(w,h,'depth32float');
    mist?.destroy();mist=tex(Math.ceil(w/2),Math.ceil(h/2),'rgba16float');
    bindings[8]=color.createView();bindings[9]=depth.createView();bindings[20]=mist.createView();
    post.link();march.link()
  }
  const enc=d.createCommandEncoder();
  vehicle.update(enc,car.structure);
  const passes=refresh(enc,car.s,gravel,low,high);
  function begin(view,dep){
   return enc.beginRenderPass({colorAttachments:view?[{view,loadOp:'clear',storeOp:'store',clearValue:[.07,.12,.24,1]}]:[],
   depthStencilAttachment:dep?{view:dep.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}:undefined});
  }
  if(cam.light!==epoch){
   const pass=begin(sky.createView());bake.use(pass);pass.draw(3);pass.end();epoch=cam.light
  }
  function visible(a,limit){
   const dx=a.x-eye[0],dy=a.y-eye[1],dz=a.z-eye[2],d2=dx*dx+dy*dy+dz*dz;
   return d2<(limit+a.r)**2&&fr.intersectsSphere({center:a,radius:a.r})
  }
  function drawSet(pass,cast){
   fr.setFromProjectionMatrix({elements:cast?sm:vp},false);
   (cast?castG:scene).use(pass);
   pass.setVertexBuffer(0,terrain.buf);pass.setIndexBuffer(terrain.ind,'uint32');
   const tiles=[];
   for(let a of terrain.list){
    if(!visible(a,cast?125:a.cat===1?1200:a.cat===2?485:4700))continue;
    if(a.cat===1&&Math.abs(a.start+48-car.s)<87){tiles.push(a.start+24);continue}
    pass.drawIndexed(a.n,1,a.offset,a.base);drawCount++
   }
   if(cast||!cam.rear&&(cam.inspect||cam.mode!==2||car.crashing||car.impactBlend>0)){vehicle.draw(pass,cam.section);drawCount++}
   (cast?fineCast:fine).use(pass);pass.setIndexBuffer(fineIndex,'uint32');
   for(let tile of tiles){pass.drawIndexed(patch.length,1,0,0,tile);drawCount++}
   if(!cast){chips.use(pass);pass.draw(12,128*320);drawCount++}
   (cast?castP:grove).use(pass);
   pass.setVertexBuffer(0,forest.buf);
   for(let a of forest.list)if(visible(a,cast?112:1460)){
     pass.draw(6,a.n,0,a.offset);drawCount++;if(!cast)covered+=a.n
   }
   if(!cast){
    pass.setVertexBuffer(0,scatter.buf);
    for(let a of scatter.list)if(visible(a,104)){
     pass.draw(6,a.n,0,a.offset);drawCount++
    }
   }
  }
  let pass=begin(null,shadow);drawSet(pass,true);pass.end();
  pass=begin(color.createView(),depth);
  drawSet(pass,false);skyg.use(pass);pass.draw(3);
  if(dust.bits.length&&!cam.inspect){q.writeBuffer(particles,0,dust.buf,0,dust.bits.length*8);clouds.use(pass);pass.setVertexBuffer(0,particles);pass.draw(6,dust.bits.length)}
  pass.end();
  if(count){
   enc.clearBuffer(cells);
   const cp=enc.beginComputePass();
   seedWake(cp,count,2);lightWake(cp,16,12,64);cp.end();
   pass=begin(bindings[20]);march.use(pass);pass.draw(3);pass.end();
   drawCount++
  }
  pass=begin(view);post.use(pass);pass.draw(3);pass.end();
  q.submit([enc.finish()]);busy++;q.onSubmittedWorkDone().then(()=>busy--,()=>busy--);
  return {calls:drawCount+2,trees:covered,passes}
 }
 return {render,dust,get busy(){return busy>=2}}
}
