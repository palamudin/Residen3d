"""Precompute the rival combustion bank. Mix the live cars against the active view."""
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(s.count(a),a[:92])
        s=s.replace(a,b)
    i=s.index('// Cache six firing cycles per powertrain.')
    j=s.index('  globalThis.MotorAudio=',i)
    s=s[:i]+r'''// Two crank-synchronous loops per Roulette engine. No engine synthesis on
// the race thread and no network audio. Bake once during level loading.
function pipes34(){
 const bank=[];
 for(const id of [1,2,3,4,6]){
  const layers=[];
  for(const high of [0,1]){
   const hz=24000,rpm=high?4320:2160,load=high?.96:.15,pipe=new PeakPipes(hz,id);
   const n=16000,over=1333,pcm=new Float32Array(n);
   let low=0;
   for(let j=-4000;j<n+over;j++){
    pipe.sample(rpm,load,load,false,false,high?.83:.08,7400);
    const a=.88*pipe.tailOut+(high?.65:.29)*pipe.intakeOut;
    low+=.156*(a-low);
    const out=a+(a-low)*(high?.98:.53);
    if(j<0)continue;
    if(j<n)pcm[j]=out;
    else{
     const k=j-n,t=k/over;
     pcm[k]=t*pcm[k]+(1-t)*out
    }
   }
   let avg=0,sum=0;
   for(const x of pcm)avg+=x/n;
   for(const x of pcm)sum+=(x-avg)**2/n;
   const gain=.17/Math.max(.005,Math.sqrt(sum));
   for(let j=0;j<n;j++)pcm[j]=Math.max(-.94,Math.min(.94,(pcm[j]-avg)*gain));
   layers.push(pcm)
  }
  bank[id]=layers
 }
 return bank
}
MotorAudio.prototype.prepare34=async function(){
 if(!(globalThis.AudioContext||globalThis.webkitAudioContext))return;
 let worker,url,timer,bank;
 try{
  const source=PeakPipes.toString()+'\n'+pipes34.toString()+'\nconst b=pipes34();postMessage(b,b.flat().map(a=>a.buffer))';
  url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  worker=new Worker(url,{name:'Roulette engines'});
  bank=await new Promise((resolve,reject)=>{
   timer=setTimeout(reject,4500);
   worker.onmessage=e=>resolve(e.data);worker.onerror=e=>{e.preventDefault();reject()}
  })
 }catch{bank=pipes34()}
 finally{clearTimeout(timer);worker?.terminate();if(url)URL.revokeObjectURL(url)}
 this.bank34=bank;
 this.bind34()
};
MotorAudio.prototype.bind34=function(){
 if(!this.ctx||!this.bank34||this.buffers34)return;
 this.buffers34=this.bank34.map(pair=>pair.map(data=>{
  const b=this.ctx.createBuffer(1,data.length,24000);
  b.getChannelData(0).set(data);return b
 }));
 this.bank34=null
};
MotorAudio.prototype.gridMix=function(cars,dt,level=0){
 if(!this.ctx||!this.buffers34)return;
 const ctx=this.ctx,t=ctx.currentTime,active=this.rrVoices??=new Map();
 const epoch=this.epoch34=(this.epoch34||0)+1;
 const bus=this.pack34;
 if(bus.gain34!==level){
  bus.gain.setTargetAtTime(level,t,.024);bus.gain34=level
 }
 function end(v){
  v.gain.gain.setTargetAtTime(0,t,.018);
  for(const a of v.layers)a.src.stop(t+.13);
  v.layers[0].src.onended=()=>{
   for(const a of v.layers){a.src.disconnect();a.level.disconnect()}
   v.filter.disconnect();v.pan.disconnect();v.gain.disconnect()
  }
 }
 if(level)for(const a of cars){
  let v=active.get(a.id);
  const engine=this.buffers34[a.engine]?a.engine:4;
  if(v&&v.engine!==engine){end(v);v=null}
  if(!v){
   const gain=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=ctx.createStereoPanner();
   gain.gain.value=0;pan.pan.value=a.pan;
   filter.type='lowpass';filter.Q.value=.4;
   filter.connect(gain);gain.connect(pan);pan.connect(bus);
   const layers=this.buffers34[engine].map((buffer,i)=>{
    const src=ctx.createBufferSource(),level=ctx.createGain();
    src.buffer=buffer;src.loop=true;level.gain.value=0;
    src.connect(level);level.connect(filter);
    src.playbackRate.value=a.rpm/(i?4320:2160);
    src.start(t,((a.id*.381966+i*.163)%1)*buffer.duration);
    return {src,level}
   });
   v={layers,pan,gain,filter,engine,range:a.range,cut:a.cut,radial:0};
   active.set(a.id,v)
  }
  const delta=a.range-v.range,cut=v.cut!==a.cut;
  if(cut||dt<=0||dt>.15||Math.abs(delta)>6)v.radial=0;
  else v.radial+=Math.min(1,dt*16)*(Math.max(-58,Math.min(62,delta/dt))-v.radial);
  v.range=a.range;v.cut=a.cut;v.epoch=epoch;
  const rate=a.rpm*343/(343+v.radial),rev=clamp((a.rpm-1100)/4300);
  const bright=clamp(.58*rev+.56*a.load);
  const distance=1/(1+(a.range/19)**1.65);
  const strength=(.32+.38*a.load+.39*rev)*distance*clamp((96-a.range)/20)*a.fire;
  for(let i=0;i<2;i++){
   const {src,level}=v.layers[i];
   src.playbackRate.setTargetAtTime(Math.max(.1,Math.min(4.5,rate/(i?4320:2160))),t,.028);
   level.gain.setTargetAtTime(Math.sqrt(i?bright:1-bright),t,.035)
  }
  v.filter.frequency.setTargetAtTime(630+(3650+4950*a.load)/(1+.046*a.range),t,.048);
  v.pan.pan.setTargetAtTime(a.pan,t,cut?.012:.04);
  v.gain.gain.setTargetAtTime(strength,t,a.fire<1?.011:.034)
 }
 for(const [id,v] of active)if(v.epoch!==epoch){end(v);active.delete(id)}
};

'''+s[j:]
    edit('      this.out=gain(bus,1);','''      this.out=gain(bus,1);
      this.pack34=gain(bus);this.bind34();''')
    edit('  const saved=memory.load();','  const saved=memory.load(),engines34=motor.prepare34();')
    edit("  await saved;\n  const downhill=", "  await saved;await engines34;\n  const downhill=")
    # Keep the featured engine on the worklet and avoid changing the physics focus.
    edit("      set(this.exhaust.gain,inCar?.69:.88,.043);", "      set(this.exhaust.gain,(inCar?.69:.88)*(this.lead34??1),.043);")
    edit("      set(this.intake.gain,inCar?.91:.71,.043);", "      set(this.intake.gain,(inCar?.91:.71)*(this.lead34??1),.043);")
    i=s.index(' let voiceTime=0;',s.index('const rrStandard=race;'))
    j=s.index(' function stop(){',i)
    s=s[:i]+''' let voiceTime=0,lastCut34=null,voiceTick34=null;
 const sources34=[],slots34=Array.from({length:8},()=>({}));
 function sound(dt){
  const shot=r.probe?.drone29? r.probe:null;
  const hero=shot?.focus29?.c||r.focus;
  if(!motor.ctx||paused||muted)return hero;
  const shotCam=shot?.drone29||(r.view?director?.camera.drone:null);
  const overhead=high33(),rear=lookingBack();
  const cut=shot?1000+shot.cut29:shotCam?100+director.cut:overhead?12:rear?13:cam.mode;
  const key=hero.netId*1e5+cut;
  voiceTime+=dt;
  if(voiceTime<.024&&lastCut34===key)return hero;
  const step=lastCut34===key&&voiceTick34!==null?(r.tick-voiceTick34)/120:0;
  lastCut34=key;voiceTick34=r.tick;voiceTime=0;
  const inCar=!shotCam&&!overhead&&!rear&&cam.mode===7;
  const mix=[0,.53,1,1.39][motor.mix34]*(inCar?.63:1);
  motor.lead34=shotCam?.77:overhead?.9:1;
  sources34.length=0;
  if(mix){
   const p=rig(hero,{poseOnly:true},gravel,0);
   let right=p.x,eye=p.center;
   if(shotCam){
    eye=shotCam.eye;
    const dir=shotCam.aim;
    right=shotCam.right||(shotCam.along?Vnorm(cross3(dir,cross3(shotCam.along,dir))):Vnorm(cross3(dir,[0,1,0])));
   }else if(overhead){
    const ang=(sky33.angle??Math.atan2(p.f[0],-p.f[2]))+sky33.turn;
    right=[Math.cos(ang),0,Math.sin(ang)]
   }else if(rear)right=Vmul(right,-1);
   else if(cam.mode===5||cam.mode===6||cam.orbit)right=motor.right34||right;
   for(const d of r.drivers){
    const c=d.c;if(c===hero)continue;
    const lane=c.off?fallLane(c):road(c.s),pos=at(lane,c.x,.56+(c.heave||0)+(c.lift||0));
    const dx=pos[0]-eye[0],dy=pos[1]-eye[1],dz=pos[2]-eye[2];
    const range=Math.sqrt(dx*dx+dz*dz+dy*dy*(shotCam?.12:1));
    if(!(range<96))continue;
    const a=slots34[d.id],gas=lim(c.demand??c.throttle??0);
    const pull=c.coupled&&Number.isFinite(c.torque)?lim(c.torque/c.motorSpec.peakNm):gas;
    a.load=lim(.52*gas+.48*pull);
    a.fire=c.shiftTime>0?.38:c.limiter?.62:1;
    a.rpm=lim(c.rpm||850,450,9000);a.range=range;
    a.pan=lim((dx*right[0]+dy*right[1]+dz*right[2])/Math.max(4,range*.76),-.96,.96);
    a.id=d.id;a.engine=c.engine;a.cut=key;
    sources34.push(a)
   }
  }
  motor.gridMix(sources34,step,mix);return hero
 }
''' + s[j:]
    edit('  clear22();motor.gridMix(null,0);', '  lastCut34=voiceTick34=null;voiceTime=0;motor.lead34=1;clear22();motor.gridMix(null,0);')
    edit('   if(rr.active)rr.sound(delta);\n   const listener22=rr.active?rr.focus:car;', '   const listener22=rr.active?rr.sound(delta):car;')
    edit("  const rigCam=rig(car,cam,gravel,time);\n  const {eye,aim,right,top,angle,p,x,y,f}=rigCam;", "  const rigCam=rig(car,cam,gravel,time);\n  const {eye,aim,right,top,angle,p,x,y,f}=rigCam;\n  if(cam.roulette)cam.roulette.right34=right;")
    edit("right=motor.right34||right;", "right=r.right34||right;")
    return s
