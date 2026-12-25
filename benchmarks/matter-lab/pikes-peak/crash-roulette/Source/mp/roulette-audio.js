// Cache six firing cycles per powertrain. The featured engine keeps the
// normal full-rate worklet. Rival loops get individual pitch, pan and range.
MotorAudio.prototype.rouletteLoop=function(id){
 const bank=this.rrEngines??=[];
 if(bank[id])return bank[id];
 const rate=24000,pipe=new PeakPipes(rate,id),n=4800,over=800;
 const data=this.ctx.createBuffer(1,n,rate),pcm=data.getChannelData(0);
 let sum=0;
 for(let j=-2400;j<n+over;j++){
  pipe.sample(3600,.72,.73,false,false,.46,7200);
  const s=.82*pipe.tailOut+.27*pipe.intakeOut;
  if(j<0)continue;
  if(j<n)pcm[j]=s;
  else{
   const i=j-n,u=i/over;
   pcm[i]=u*pcm[i]+(1-u)*s
  }
 }
 for(const s of pcm)sum+=s*s;
 const scale=.094/Math.max(.005,Math.sqrt(sum/n));
 for(let j=0;j<n;j++)pcm[j]=Math.max(-.9,Math.min(.9,pcm[j]*scale));
 return bank[id]=data
};
MotorAudio.prototype.gridMix=function(cars,dt){
 if(!this.ctx)return;
 const ctx=this.ctx,t=ctx.currentTime,active=this.rrVoices??=new Map();
 function end(v){
  v.gain.gain.setTargetAtTime(0,t,.018);
  v.src.stop(t+.12);
  v.src.onended=()=>{v.src.disconnect();v.filter.disconnect();v.gain.disconnect();v.pan.disconnect()}
 }
 for(const [id,v] of active)if(!cars?.some(a=>a.id===id&&a.engine===v.engine)){end(v);active.delete(id)}
 for(const a of cars||[]){
  let v=active.get(a.id);
  if(!v){
   const src=ctx.createBufferSource(),pan=ctx.createStereoPanner(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
   src.buffer=this.rouletteLoop(a.engine);src.loop=true;gain.gain.value=0;
   filter.type='lowpass';filter.Q.value=.52;
   src.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.bus);
   src.start(0,a.id*.013);
   v={src,gain,filter,pan,engine:a.engine,range:a.range,cut:a.cut};active.set(a.id,v)
  }
  const delta=a.range-v.range;
  const radial=dt>0&&dt<.15&&a.cut===v.cut&&Math.abs(delta)<5?Math.max(-55,Math.min(55,delta/dt)):0;
  const pitch=(a.rpm/3600)*343/(343+radial);
  v.range=a.range;v.cut=a.cut;
  v.src.playbackRate.setTargetAtTime(Math.max(.22,Math.min(2.6,pitch)),t,.052);
  v.filter.frequency.setTargetAtTime(680+8300/(1+.064*a.range),t,.084);
  v.pan.pan.setTargetAtTime(a.pan,t,.058);
  v.gain.gain.setTargetAtTime((.1+.18*a.load)/(1+.0036*a.range*a.range),t,.051)
 }
};
