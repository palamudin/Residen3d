// Offline real Web Audio render. Run with node audio-test.cjs and Playwright.
// Install Playwright Chromium or set CHROME_BIN to a local browser executable.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,
  args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage();
  await page.addScriptTag({path:path.join(__dirname,'source/audio.js')});
  const stats=await page.evaluate(async()=>{
   const engine=new MotorAudio(),fs=48000,secs=12;
   const car={rpm:950,speed:0,gear:1,throttle:0,slip:0,grit:0,rough:.04,x:0,
    impact:0,chassisJ:0,damage:0,grounded:4,structure:{},wheels:[-1,1,-1,1].map(x=>({x,load:3200}))};
   engine.update(car,false,1/60,false,false);
   if(engine.ctx)throw Error('Unexpected audio startup');
   const ctx=new OfflineAudioContext(2,secs*fs,fs);engine.build(ctx);
   let glass=0;
   const strike=engine.strike.bind(engine);
   engine.strike=(name,...args)=>{if(name==='glass')glass++;strike(name,...args)};
   const per=30;
   function step(i){
    const t=i/per,sec=Math.floor(t);
    if(i===1){
     const origins=[{u:.28,v:.46,power:.38}];
     car.structure.fractures={7:{origins}};
     engine.update(car,false,1/per,false,false);
     engine.update(car,false,1/per,false,false);
     if(glass!==1)throw Error('Repeated or missing stone strike')
    }
    car.speed=t<1?0:37;car.rpm=t<1?950:4400;car.throttle=t<1?0:.86;
    car.shiftTime=sec===4&&t<4.19?.1:0;
    car.slip=sec===3?.98:.05;car.impact=0;
    for(const w of car.wheels)w.watts=sec===3?41000:0;
    if(i%per===2&&sec>=5&&sec<=8){
     car.hitKind=['rock','rail','tree','block'][sec-5];
     car.hitX=sec%2?1:-1;car.chassisJ+=172000;car.impact=1
    }
    engine.update(car,sec===2,1/per,sec===9,sec===11,sec===10)
   }
   const points=Array.from({length:secs*per-1},(_,i)=>ctx.suspend((i+1)/per));
   const loop=async()=>{for(let i=1;i<secs*per;i++){await points[i-1];step(i);ctx.resume()}};
   step(0);const updates=loop(),b=await ctx.startRendering();await updates;
   const L=b.getChannelData(0),R=b.getChannelData(1);
   return Array.from({length:secs},(_,i)=>{
    let peak=0,sum=0,stereo=0,bright=0,n=0;
    for(let k=i*fs+(i===9||i===11?fs*.5:Math.round(fs*.07));k<(i+1)*fs;k++){
     peak=Math.max(peak,Math.abs(L[k]),Math.abs(R[k]));sum+=L[k]**2+R[k]**2;
     stereo+=R[k]**2-L[k]**2;bright+=(L[k]-L[k-1])**2+(R[k]-R[k-1])**2;n++
    }
    return {peak,rms:Math.sqrt(sum/(2*n)),balance:stereo/(sum||1),high:Math.sqrt(bright/(2*n))}
   })
  });
  console.table(stats);
  for(const [i,s] of stats.entries()){
   assert(Number.isFinite(s.peak)&&s.peak<.96);
   if(i===9||i===11)assert(s.rms<.00001);
   else assert(s.rms>.005)
  }
  assert(stats[2].high>stats[1].high,'loose gravel');
  assert(stats[10].high<stats[1].high,'cabin damping');
  for(let i=5;i<=8;i++)assert(stats[i].balance*(i%2?1:-1)>.008,'directional impact at '+i);
  // Isolate material audio to measure contact response without engine masking.
  const road=await page.evaluate(async()=>{
    const fs=44100,rate=60,secs=9,engine=new MotorAudio();
    const ctx=new OfflineAudioContext(2,secs*fs,fs);
    engine.build(ctx);engine.master.disconnect();
    engine.sprayPan.disconnect();engine.sprayPan.connect(ctx.destination);
    const car={rpm:4200,gear:3,throttle:.47,structure:{},damage:0,slip:0,rough:.42,
      impact:0,chassisJ:0,wheels:[-1,1,-1,1].map(x=>({x}))};
    const ticks=Array(secs).fill(0),emit=engine.strike.bind(engine);
    let sec=0;
    engine.strike=(...args)=>{
      if(!args[0].startsWith('pebble'))throw Error('Unexpected gravel hit '+args[0]);
      ticks[sec]++;emit(...args)
    };
    const step=j=>{
      // Asphalt, packed, loose, slide, left, right, airborne, stopped, cabin.
      sec=Math.floor(j/rate);
      car.speed=sec===7?0:25;
      car.grounded=sec===6?0:4;
      car.slip=sec===3?.8:0;
      for(const w of car.wheels){
        w.load=sec===6?0:3200;
        w.grit=+(sec===4&&w.x<0||sec===5&&w.x>0);
        w.fines=sec===1?.26:sec===0||sec===4||sec===5?w.grit:.86;
        w.watts=sec===3?27500:0
      }
      engine.update(car,sec!==0&&sec!==4&&sec!==5,1/rate,false,false,sec===8)
    };
    const stops=Array.from({length:secs*rate-1},(_,j)=>ctx.suspend((j+1)/rate));
    step(0);
    const task=(async()=>{for(let j=1;j<secs*rate;j++){await stops[j-1];step(j);ctx.resume()}})();
    const render=await ctx.startRendering();await task;
    const L=render.getChannelData(0),R=render.getChannelData(1);
    return ticks.map((n,i)=>{
      let l=0,r=0,count=0;
      for(let k=i*fs+Math.floor(.4*fs);k<(i+1)*fs;k++){l+=L[k]**2;r+=R[k]**2;count++}
      return {level:Math.sqrt((l+r)/(2*count)),pan:(r-l)/(l+r||1),ticks:n}
    })
  });
  console.table(road);
  assert(stats[2].high<1.5*stats[1].high,'excess treble on gravel');
  assert(road[1].level>.001&&road[2].level>1.15*road[1].level,'compacted track');
  assert(road[3].level>1.15*road[2].level,'increased spray on slide');
  assert(road[4].pan<-.16&&road[5].pan>.16,'shoulder follows contact side');
  for(const i of [0,6,7])assert(road[i].ticks===0&&road[i].level<.0001,'gravel leaking through '+i);
  assert(road[8].level>.001&&road.reduce((n,r)=>n+r.ticks,0)<22,'sparse pebble events');
  console.log('Offline mix, stereo contact direction, gravel, cabin, peak guard and mute passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
