// PEAK_MOTOR_BEGIN
// Sample clock is authoritative for crank angle. All pipes are specified in
// metres. The presets describe acoustic geometry, not dyno measurements.
class PeakPipes {
 // 36 local measurements. Keep low engine orders fixed to crank angle.
 // One shared set of tables for all cars, evaluated once per audio context.
 static learn(){
  if(this.cycles)return this.cycles;
  const bank=__PEAK_PRESSURE__;
  const table=bank.map(row=>{
   const curve=new Float32Array(129);
   for(let j=0;j<128;j++){
    const a=j*Math.PI/64;
    let x=0;
    for(let k=1;k<=12;k++)x+=(row[2*k-1]*Math.cos(k*a)+row[2*k]*Math.sin(k*a))/5000;
    curve[j]=x
   }
   curve[128]=curve[0];
   return {curve,jitter:row[0]*.0001}
  });
  return this.cycles=table
 }

 constructor(fs,id){
  this.fs=fs;
  this.id=id;
  this.turbo=id===1||id===3||id===5;
  this.blower=id===6;
  this.v8=id>3;
  // Primaries in cylinder order. One collector per scroll or bank.
  const order=id<2?[1,3,4,2]:id<4?[1,5,3,6,2,4]:[1,8,4,3,6,5,7,2];
  this.n=order.length;
  const [primary,collector,tail,runner,tune]=[
   [[.78,.75,.74,.77],.57,1.87,.32,1.20],
   [[.40,.29,.32,.43],.27,2.22,.39,1.40],
   [[.69,.62,.58,.57,.63,.71],.48,2.04,.29,.96],
   [[.46,.32,.27,.29,.34,.49],.36,2.32,.44,1.04],
   [[.81,.69,.77,.71,.64,.67,.56,.58],.63,2.50,.41,.64],
   [[.51,.53,.41,.39,.32,.30,.24,.28],.25,2.38,.36,.77],
   [[.83,.80,.68,.64,.56,.70,.76,.60],.52,2.67,.26,.66]
  ][id];
  this.tune=tune;
  let size=1024;
  while(size<fs*.025)size*=2;
  this.mask=size-1;
  this.ref=PeakPipes.learn();
  this.box=new Float32Array(size);
  this.puff=1-Math.exp(-6.283*(this.turbo?720:1030)/fs);
  this.puffLow=1-Math.exp(-6.283*185/fs);
  this.left=new Float32Array(size);
  this.right=new Float32Array(size);
  this.air=new Float32Array(size);
  this.leftD=Math.round(fs*2*(tail+collector)/505);
  this.rightD=Math.round(fs*2*(tail+collector+(this.v8?.19:.046))/505);
  this.mergeD=Math.round(fs*2*collector/546);
  this.airD=Math.round(fs*2*runner/350);
  this.damp=1-Math.exp(-6.283*(this.turbo?1980:this.v8?2850:4100)/fs);
  this.throat=1-Math.exp(-6.283*(this.turbo?1240:2170)/fs);
  this.unload=Math.exp(-1/(fs*.102));
  this.spinUp=1-Math.exp(-1/(fs*(id===1?.23:id===3?.32:.18)));
  this.spinDown=1-Math.exp(-1/(fs*.29));
  this.noiseLo=1-Math.exp(-6.283*1450/fs);
  this.noiseHi=1-Math.exp(-6.283*7000/fs);
  this.order=order.map((c,k)=>{
   const len=primary[c-1],bank=this.v8?(c-1)%2:id<2?+!!(c===2||c===3):+(c>3);
   return {bank,delay:fs*(len/562+(collector+tail)/505),
    intake:fs*(runner+.007*c)/350,
    reflection:Math.round(2*len*fs/562),power:1+.055*Math.sin(5.3*c+1.24*k)}
  });
  // A short pressure rise, expansion and rarefaction. Evaluate each impulse
  // once at device rate. Subsample arrival is split across adjacent samples.
  const kernel=(width,attack,decay)=>Float32Array.from({length:Math.ceil(fs*width*.005)},(_,j)=>{
   const t=j*1000/(fs*width);
   return (1-Math.exp(-t/attack))*(1.49*Math.exp(-t/decay)-.44*Math.exp(-t/1.88))*(1-t/(5.01))**2
  });
  this.fire=kernel(this.v8?1.36:this.n===6?1.08:.94,this.turbo?.105:.061,.72);
  this.suck=kernel(.72,.045,.41);
  this.snap=kernel(.46,.031,.44);
  this.seed=120179+id*34;
  this.reset(0)
 }
 reset(phase){
  this.pos=0;this.phase=phase;
  this.box.fill(0);this.index=this.id*4+1;
  this.current=this.ref[this.index-1];this.future=this.ref[this.index];
  this.hunt=this.targetHunt=this.warm=this.inletWarm=0;
  this.breath=this.lung=this.pressure=0;this.balance=this.after=1;
  this.left.fill(0);this.right.fill(0);this.air.fill(0);
  this.a=this.b=this.manifold=this.noise=this.high=this.envelope=0;
  this.spool=this.release=this.spin=this.flutter=this.heat=this.cut=this.burn=0;
  this.low=0;this.ready=false;this.cutTime=0;this.popWait=0;
  this.tailOut=this.intakeOut=0
 }
 stamp(buf,wave,delay,level){
  let p=this.pos+Math.floor(delay),f=delay-Math.floor(delay),m=this.mask;
  let prev=0;
  for(let j=0;j<wave.length;j++){
   const sample=wave[j];
   buf[(p+j)&m]+=level*(sample+(prev-sample)*f);
   prev=sample
  }
 }
 sample(rpm,load,throttle,limiter,shift,boost,limit){
  const dt=1/this.fs,turn=rpm/60;
  this.hunt+=(this.targetHunt-this.hunt)*dt*103;
  const wobble=Math.max(0,Math.min(1,(2550-rpm)/1540))*(1-.64*load);
  const d=turn*.5*dt*(1+this.hunt*(.075+.925*wobble));
  const old=this.phase*this.n,now=old+d*this.n;
  this.phase+=d;if(this.phase>=1)this.phase--;
  const rand=(this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0)/2147483648-1;
  const pos=this.pos,m=this.mask,v8=this.v8;
  const rev=rpm/limit;
  const fill=Math.min(1,Math.max(0,(rev-.13)*1.95));
  const power=load*fill;
  this.heat+=(power-this.heat)*(power>this.heat?dt*5:dt*2.7);
  if(this.turbo){
   // Slew the simulated boost over ~2 ms. Only standalone packets estimate lag.
   if(boost==null)this.spool+=(power-this.spool)*(power>this.spool?this.spinUp:this.spinDown);
   else this.spool+=(boost-this.spool)*450*dt;
   if(this.spool>.29&&throttle>.56&&!shift)this.ready=true;
   if(this.ready&&(throttle<.24||shift)){
    this.release=this.spool*this.spool;this.flutter=0;this.ready=false
   }
  }
  if(limiter){
   this.cutTime+=dt;
   if(this.cutTime>=.078)this.cutTime-=.078
  }else this.cutTime=0;
  const miss=shift||this.cutTime>.031;
  const cut=miss||throttle<.11&&rev>.33;
  if(cut&&!this.cut&&this.heat>.16){
   this.burn=this.heat*(miss?.67:1.2);
   this.popWait=.006+.006*(1+rand)
  }
  this.cut=+cut;
  if(this.burn>.062){
   this.popWait-=dt;
   if(this.popWait<=0){
    const pipe=rand<0?this.left:this.right;
    this.stamp(pipe,this.snap,1,this.burn*(1.05+rand*.54));
    this.stamp(pipe,this.fire,2,this.burn*.54);
    this.popWait=.022+.019*(1+rand);this.burn*=.14+.20*(1+rand)
   }
  }
  // Exhaust valve opening. The pulse and its first inverted reflection
  // are scheduled separately in each cylinder's own primary.
  if((now|0)!==(old|0)){
   const port=this.order[(now|0)%this.n],pipe=port.bank?this.right:this.left;
   const sub=1-(now%1)/(d*this.n);
   const torque=(.32+.90*load+.12*rev)*(cut?(miss?.10:.38):1);
   const amp=torque*port.power*(1+rand*(.035+.084*(1-fill)));
   const at=port.delay+sub;
   this.stamp(pipe,this.fire,at,amp);
   this.stamp(pipe,this.fire,at+port.reflection,-amp*(this.turbo?.19:.33));
   this.envelope+=amp*.33
  }
  // Induction follows exhaust opening by 224 crank degrees, even through
  // a gear change. Both valve events observe the same unwrapped interval.
  const retard=this.n*(1-224/720),vac=now+retard;
  if((vac|0)!==((old+retard)|0)){
   const port=this.order[(vac|0)%this.n];
   this.stamp(this.air,this.suck,port.intake+1-(vac%1)/(d*this.n),
    -(.22+.98*load+.23*rev)*port.power*(miss?.32:1))
  }
  const left=this.left,right=this.right,air=this.air;
  const l=left[pos],r=right[pos],u=air[pos];
  left[pos]=right[pos]=air[pos]=0;
  this.a+=this.damp*(l-this.a);
  this.b+=this.damp*(r-this.b);
  this.manifold+=this.throat*(u-this.manifold);
  // Lossy return paths. Some of each pulse enters the opposing collector.
  const back=this.turbo?.26:v8?.47:.39;
  left[(pos+this.leftD)&m]-=back*this.a;
  right[(pos+this.rightD)&m]-=back*this.b;
  const k=(pos+this.mergeD)&m;
  left[k]+=.19*this.a+.085*this.b;
  right[k]+=.19*this.b+.085*this.a;
  air[(pos+this.airD)&m]-=.51*this.manifold;
  this.pos=(pos+1)&m;
  this.noise+=this.noiseLo*(rand-this.noise);
  this.high+=this.noiseHi*(rand-this.high);
  const wind=this.high-this.noise;
  this.envelope*=1-580*dt;
  // The whole cycle carries pressure, including the time between valve
  // events. Use the same angle for both banks and crossfade neighbouring
  // captured shapes. Avoid an independent pitched loop and a fixed repeat.
  const ang=old-(old|0),idx=ang*128,j=idx|0,f=idx-j;
  const h=this.current.curve,k2=this.future.curve;
  const v=h[j]+f*(h[j+1]-h[j]);
  const raw=v+ang*ang*(3-2*ang)*(k2[j]+f*(k2[j+1]-k2[j])-v);
  const idle=Math.max(0,1-1.84*fill);
  const live=load*(1-.75*miss);
  // Firing-order amplitude and unequal returns along the two banks.
  const weight=this.balance+(this.after-this.balance)*ang;
  const charge=(.067+.023*idle+.122*live+.012*rev)*(miss?.31:cut?.65:1);
  const p=raw*weight*charge;
  this.pressure+=(p-this.pressure)*(1/(1+this.fs/(6.283*(365+1090*live+520*rev))));
  // A delayed branch returns from the plenum. Its acoustic length is
  // independent of crank speed. At load the hotter path passes more bark.
  const bdelay=this.v8?this.rightD:this.leftD;
  const delayed=this.box[pos];this.box[pos]=0;
  const out=this.pressure+(.14+.11*live)*delayed;
  this.box[(pos+bdelay)&m]=this.pressure-.20*delayed;
  const bank=v8?.48:.12;
  const body=(1+bank)*this.a+(1-bank)*this.b;
  const tilt=1/(1+this.fs/(6.283*((this.turbo?540:640)+740*rev+(this.turbo?1150:1600)*live)));
  this.warm+=tilt*(body-this.warm);
  this.low+=tilt*(this.warm-this.low);
  const bite=(.13+.21*rev+.47*live)*(this.turbo?.81:1);
  const bark=this.low+.16*live*(body-this.low);
  const breath=(this.high-this.noise)*(.009+.022*live);
  const tail=bark*bite+breath*(Math.abs(body)+this.envelope);
  this.inletWarm+=tilt*(u*.18+this.manifold*.73-this.inletWarm);
  let inlet=this.inletWarm*(.25+.25*rev+.49*live)
   +wind*(this.envelope*(.049+.07*live)+power*.013);
  // Mechanical cross-talk and gas turbulence. Excite these resonances
  // with aperiodic pressure changes, keeping the valve timing intact.
  this.breath+=this.puff*(rand-this.breath);
  this.lung+=this.puffLow*(this.breath-this.lung);
  const texture=(this.breath-this.lung)*(.052+.16*live)*(.57+.5*Math.abs(raw));
  const rumble=out*(v8?.99:this.n===4?1.04:1.02)+texture;
  if(this.turbo){
   const boost=this.spool;
   this.spin+=dt*(690+boost*(this.n===4?2680:this.n===6?2120:1780));
   this.spin-=Math.floor(this.spin);
   this.flutter+=(9+19*this.release)*dt;
   const surge=this.release*(.62+.38*Math.cos(6.283185*this.flutter));
   const whistle=Math.sin(this.spin*6.283185+this.lung*5);
   inlet+=boost*boost*(.008*whistle+.061*wind)+surge*(.38*wind+.037*whistle);
   this.release*=this.unload
  }else if(this.blower){
   this.spin+=turn*7.26*dt;this.spin-=Math.floor(this.spin);
   const a=this.spin*6.283185+this.lung*2.6;
   inlet+=(Math.sin(a)+.32*Math.sin(2*a)+.12*Math.sin(3*a))*(.010+.088*(boost??load))*(.24+.86*rev);
   inlet+=power*.038*wind
  }
  const norm=this.tune*(1.23-.41*rev);
  this.tailOut=.61*norm*tail+rumble;
  this.intakeOut=.46*norm*inlet
  // Keep the slow idle hunt independent from driving RPM. The pressure
  // table advances on firing, so a new pulse begins at the last endpoint.
  if((old|0)!==(now|0)){
   this.current=this.future;
   this.index=(this.index+(Math.abs(rand)>.68?3:1))%36;
   this.future=this.ref[this.index];
   const port=this.order[(now|0)%this.n];
   this.balance=this.after;
   this.after=port.power*(1+(port.bank?-1:1)*(v8?.37:this.n===4?.093:.052)+rand*(.024+.072*idle));
   this.targetHunt=this.current.jitter+rand*(v8?.016:.009)
  }

 }
}
class PeakMotor {
 constructor(fs){
  this.presets=Array.from({length:7},(_,i)=>new PeakPipes(fs,i));
  this.a=null;this.b=null;this.id=3;this.blend=0;
  this.fade=1/(fs*.085);this.slew=1-Math.exp(-1/(fs*.009));
  this.rpm=this.speed=850;this.load=this.gas=this.target=this.throttle=0
 }
 set(id,rpm,load,gas,limiter,shift,boost,limit){
  this.boost=boost;this.limit=limit||7200;
  this.id=id>=0&&id<7?id|0:3;
  this.speed=Number.isFinite(rpm)?Math.max(360,Math.min(9000,rpm)):850;
  this.target=Math.max(0,Math.min(1,load||0));this.throttle=Math.max(0,Math.min(1,gas||0));
  this.limiter=!!limiter;this.shift=!!shift;
  if(!this.a){this.a=this.presets[this.id];this.rpm=this.speed}
 }
 render(out,inlet){
  if(!this.a){out.fill(0);inlet.fill(0);return}
  if(!this.b&&this.a.id!==this.id){
   this.b=this.presets[this.id];this.b.reset(this.a.phase);this.blend=0
  }
  for(let j=0;j<out.length;j++){
   this.rpm+=(this.speed-this.rpm)*this.slew;
   this.load+=(this.target-this.load)*this.slew;
   this.gas+=(this.throttle-this.gas)*this.slew;
   const a=this.a,b=this.b;
   a.sample(this.rpm,this.load,this.gas,this.limiter,this.shift,this.boost,this.limit);
   let x=a.tailOut,y=a.intakeOut;
   if(b){
    b.sample(this.rpm,this.load,this.gas,this.limiter,this.shift,this.boost,this.limit);
    const f=this.blend,w=f*f*(3-2*f);
    x+=w*(b.tailOut-x);y+=w*(b.intakeOut-y);
    this.blend+=this.fade;
    if(this.blend>=1){this.a=b;this.b=null}
   }
   out[j]=x;inlet[j]=y
  }
 }
}
// PEAK_MOTOR_END
