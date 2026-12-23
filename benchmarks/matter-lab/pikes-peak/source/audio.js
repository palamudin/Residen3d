// Procedural six-cylinder mix. All sound is synthesized locally after a gesture.
(function () {
  'use strict';
  const clamp = x => Math.max(0,Math.min(1,x));
  class MotorAudio {
    start() {
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
      if (!Context) return;
      if (!this.ctx) {
        try { this.build(new Context({latencyHint:'interactive'})); }
        catch { this.ctx?.close(); this.ctx=null; return; }
      }
      if (this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
    }

    build(ctx) {
      this.ctx=ctx;
      const gain=(out,level=0)=>{
        const node=ctx.createGain();
        node.gain.value=level; node.connect(out);
        return node;
      };
      const filter=(out,type,hz,q)=>{
        const f=ctx.createBiquadFilter();
        f.type=type; f.frequency.value=hz; f.Q.value=q;
        f.connect(out); return f;
      };
      const compressor=ctx.createDynamicsCompressor();
      compressor.threshold.value=-12; compressor.knee.value=8;
      compressor.ratio.value=5; compressor.attack.value=.003; compressor.release.value=.15;
      compressor.connect(ctx.destination);
      this.master=gain(compressor);
      const bus=filter(this.master,'highpass',32,.62);
      // One wave period covers two crank revolutions. A few unequal firings
      // provide lower orders so the exhaust retains a pulse near idle.
      const motor=(out,sharpness,phase)=>{
        const a=new Float32Array(127), b=new Float32Array(127);
        const firing=[1,.91,1.04,.83,1.08,.93];
        for(let k=1;k<a.length;k++) {
          const weight=Math.exp(-k/sharpness)/(1+k*.033);
          for(let i=0;i<6;i++) {
            const p=k*(2*Math.PI*i/6+.006*Math.sin(i*4)+phase)+.32*Math.sin(k*.51);
            a[k]+=weight*firing[i]*Math.cos(p);
            b[k]+=weight*firing[i]*Math.sin(p);
          }
        }
        const node=ctx.createOscillator();
        node.setPeriodicWave(ctx.createPeriodicWave(a,b));
        node.frequency.value=850/120;
        node.connect(out); node.start();
        return node;
      };
      this.exhaust=gain(bus);
      this.tail=filter(this.exhaust,'lowpass',1400,.7);
      this.crank=motor(this.tail,24,0);
      this.intake=gain(bus);
      this.throat=filter(this.intake,'bandpass',740,1.1);
      this.valves=motor(this.throat,66,.21);
      this.gears=gain(bus);
      this.whine=ctx.createOscillator();
      this.whine.type='triangle'; this.whine.connect(this.gears); this.whine.start();

      const noise=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
      const stones=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
      for(let i=0;i<2;i++) {
        const n=noise.getChannelData(i), grit=stones.getChannelData(i);
        let envelope=0;
        for(let k=0;k<n.length;k++) {
          n[k]=Math.random()*2-1;
          if(Math.random()<.006) envelope=Math.random();
          grit[k]=n[k]*envelope;
          envelope*=.97;
        }
      }
      const layer=(type,hz,q,buffer=noise)=>{
        const volume=gain(bus), tone=filter(volume,type,hz,q);
        const source=ctx.createBufferSource();
        source.buffer=buffer; source.loop=true;
        source.connect(tone); source.start(0,Math.random()*2.9);
        return {gain:volume.gain,hz:tone.frequency,rate:source.playbackRate};
      };
      this.air=layer('lowpass',570,.5);
      this.tyres=layer('bandpass',240,.8);
      this.grit=layer('highpass',450,.55,stones);
      this.skid=layer('bandpass',1200,7);
      this.rasp=layer('bandpass',1100,1.4);
      this.hit=layer('lowpass',370,2.3);
      this.lastImpact=this.lastShift=this.lastGas=0;
    }

    update(car,gravel,dt,paused,muted) {
      if(!this.ctx) return;
      const t=this.ctx.currentTime;
      const set=(param,value,time=.04)=>param.setTargetAtTime(value,t,time);
      set(this.master.gain,paused||muted?0:.83,.018);
      if(paused||muted) return;
      const v=Math.abs(car.speed), motion=clamp(v/27), rpm=car.rpm;
      const rev=clamp((rpm-850)/6350), shift=car.shiftTime>0;
      const load=car.throttle*(shift?.1:car.limiter?.4:1);
      const slip=clamp(car.slip)*clamp(v/5);
      const flutter=1+(.003+.008*(1-rev)**5)*Math.sin(31*t)+.002*Math.cos(15*t);
      const pitch=rpm*flutter/120;
      const glide=Math.max(.012,Math.min(.04,dt*1.2));
      set(this.crank.frequency,pitch,glide);
      set(this.valves.frequency,pitch*1.0004,glide);
      set(this.tail.frequency,540+1350*rev+1550*load);
      set(this.throat.frequency,520+850*rev+160*load);
      set(this.exhaust.gain,.135+.14*load+.095*rev,.026);
      set(this.intake.gain,.05+(.16+.26*rev)*load);
      set(this.whine.frequency,Math.min(3400,138+v*(car.gear<0?78:39)),.025);
      set(this.gears.gain,motion*(car.gear<0?.074:.021)*(1-.48*load));
      set(this.rasp.gain,load*(.033+.092*rev));
      set(this.rasp.hz,860+rev*810);
      set(this.air.gain,Math.min(.26,v*v*.000078),.16);
      set(this.air.hz,270+motion*530);
      set(this.tyres.gain,motion*(gravel?.25:.14)+.035*slip);
      set(this.tyres.hz,130+motion*240);
      set(this.grit.gain,(gravel?1:car.grit)*(.33*motion+.28*slip));
      set(this.grit.rate,.62+.75*motion+car.rough*.14);
      set(this.skid.gain,slip**1.6*(gravel?.15:.48));
      set(this.skid.hz,(gravel?550:1040)+slip*320+Math.sin(t*44)*65,.014);
      const bang=car.impact>this.lastImpact+.05;
      const pop=(shift&&!this.lastShift||load<this.lastGas-.45)&&rev>.42;
      if(bang || pop) {
        const p=this.hit.gain;
        p.cancelScheduledValues(t);
        p.setValueAtTime(bang?.3+1.3*car.impact:.32,t);
        p.exponentialRampToValueAtTime(.0001,t+(bang?.85:.28));
      }
      this.lastImpact=car.impact; this.lastShift=shift; this.lastGas=load;
    }
  }
  globalThis.MotorAudio=MotorAudio;
})();
