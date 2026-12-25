'use strict';
const fs=require('node:fs');
const probe=fs.readFileSync(require('node:path').join(__dirname,'smoke.cjs'),'utf8').split(" if(!process.argv[3]){")[0].replace(' await (0,eval)(js);',`
 const cache=new Map([['peak-engine-1',process.env.STORED||'bogus']]);
 if(process.env.STORED_BOX)cache.set('peak-box-1',process.env.STORED_BOX);
 if(process.env.GEAR_MUTED)cache.set('peak-gear-muted-1',process.env.GEAR_MUTED);
 storage.getItem=k=>cache.get(k)??null;storage.setItem=(k,v)=>cache.set(k,v);
 await (0,eval)(js.replace('const car=new Car(),motor=', 'const car=globalThis.uiCar=new Car(),motor='));`);
process.argv[3]='?menu'+(process.env.ENGINE?'&engine='+process.env.ENGINE:'')+(process.env.BOX?'&box='+process.env.BOX:'');
new Function('require',probe+`
 const id=['i4','i4t','i6','i6t','v8','v8t','v8sc'];
 let i=+(process.env.EXPECT??3);
 const gears=['city','sport','race','rally'];
 assert.deepEqual(nodes.boxType.options.map(o=>o.value),gears);
 let g=+(process.env.EXPECT_BOX??1),gearMute=process.env.GEAR_MUTED==='1';
 const check=()=>{
  assert.equal(peakEngine,i);assert.equal(nodes.engineTone.selectedIndex,i);
  assert.equal(uiCar.engine,i);
  const spec=Car.engines[i],stats=nodes.engineStats.innerHTML;
  assert.equal(uiCar.motorSpec,spec);assert.equal(nodes.boostGauge.hidden,!spec.boostBar);
  assert(stats.includes(spec.peakNm+' Nm at '+spec.curve.find(v=>v[1]===spec.peakNm)[0]+' rpm'));
  assert(stats.includes('Limit '+spec.limit+' rpm'));assert(stats.includes(spec.peakKw+' kW'));
  const chart=nodes.torqueCurve.innerHTML,highest=Math.max(...Car.engines.map(e=>e.peakNm));
  assert(!chart.includes('NaN')&&!chart.includes('undefined'));
  const path=chart.split('polyline points="')[1].split('"')[0].split(' ');
  assert.equal(path.length,spec.curve.length);
  spec.curve.forEach(([rpm,nm],k)=>{
   const [x,y]=path[k].split(',').map(Number);
   assert(Math.abs(x*25-rpm)<.001&&Math.abs((58-y)*highest/52-nm)<.001)
  });
  assert.equal(peakGearMuted,gearMute);assert.equal(nodes.boxSound.checked,!gearMute);
  assert.equal(uiCar.box,g);assert.equal(nodes.boxType.selectedIndex,g);
  const info=Car.boxes[g],readout=nodes.boxSpeeds.innerHTML;
  assert.equal(nodes.boxShift.textContent,Math.round(info.shift*1000)+' ms shift');
  assert.equal(info.ceiling.length,7);
  for(let j=1;j<=6;j++)assert(readout.includes('G'+j+'</small>'+Math.round(info.ceiling[j]*3.6*(spec.limit/7140))+'</div>'))
 };
 const changeGear=value=>{
  g=nodes.boxType.selectedIndex=value;
  nodes.boxType.onchange();check();
  assert.equal(cache.get('peak-box-1'),gears[g]);
  assert.equal(cache.get('peak-engine-1'),id[i])
 };
 const gearSound=on=>{
  gearMute=!on;nodes.boxSound.checked=on;nodes.boxSound.onchange();check();
  assert.equal(cache.get('peak-gear-muted-1'),on?'0':'1')
 };
 const next=()=>{i=(i+1)%7;check();assert.equal(cache.get('peak-engine-1'),id[i]);assert(nodes.notice.textContent.includes(nodes.engineTone.options[i].textContent));assert.equal(nodes.notice.style.opacity,1)};
 const buttons=Array.from({length:17},()=>({pressed:false,value:0}));nav.getGamepads=()=>[{mapping:'standard',buttons,axes:[0]}];
 async function up(){buttons[12].pressed=true;await step(8);buttons[12].pressed=false;await step(2)}
 check();await tap('KeyJ');check();await up();check();
 nodes.quick.click();await step(2);
 fire('keydown','KeyW');await step(4);
 for(let j=0;j<8;j++){await tap('KeyJ');next()}
 for(const opt of [{repeat:true},{altKey:true},{ctrlKey:true},{metaKey:true},{target:{matches:()=>true}},{isComposing:true},{target:{isContentEditable:true}}])
  for(const f of keys.keydown)f({code:'KeyJ',key:'j',preventDefault:noop,...opt});
 check();await up();next();fire('keyup','KeyW');
 await tap('Escape');nodes.tabSetup.click();await up();check();
 const position=uiCar.s,velocity=uiCar.speed;
 const mode=nodes.gearing.selectedIndex,main=nodes.soundSetting.selectedIndex;
 for(const b of [1,2,0,3]){
  changeGear(b);
  for(let e=0;e<7;e++){
   i=nodes.engineTone.selectedIndex=e;nodes.engineTone.onchange();check();
   assert.equal(cache.get('peak-engine-1'),id[i]);
   assert.equal(cache.get('peak-box-1'),gears[b])
  }
 }
 gearSound(false);gearSound(true);
 assert.equal(nodes.gearing.selectedIndex,mode);assert.equal(nodes.soundSetting.selectedIndex,main);
 assert.equal(uiCar.s,position);assert.equal(uiCar.speed,velocity);
 nodes.tabDrive.click();g=uiCar.box=1;nodes.tabSetup.click();check();changeGear(0);
 i=5;nodes.engineTone.selectedIndex=i;nodes.engineTone.onchange();check();await tap('KeyJ');check();
 nodes.soundSetting.selectedIndex=4;nodes.soundSetting.onchange();
 gearSound(false);changeGear(2);
 await tap('Escape');await tap('KeyJ');next();assert.match(nodes.notice.textContent,/Muted/);
 assert.equal(nodes.soundSetting.selectedIndex,4);
 console.log('PASS. 28 powertrains, torque curves, output figures, limiter speeds, boost display, independent mute, D-pad, editing, storage.');process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})`)(require);
