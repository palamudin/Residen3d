const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-dev-shm-usage','--disable-gpu-compositing','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('file://'+path.resolve(__dirname,'../Halb-und-Halv-3D-v4.html')+'#qa');
  await p.waitForFunction(()=>window.testing,null,{timeout:60000});
  const cdp=await p.context().newCDPSession(p),state=()=>p.evaluate(()=>testing.state());
  const touch=(type,coords)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:coords.map(([x,y],i)=>({x,y,id:i+1}))});
  async function gesture(...points){
    await touch('Start',points[0]);
    for(let i=1;i<points.length;i++)await touch('Move',points[i]);
    await touch('End',[]);
  }
  const shot=n=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+n+'.png'}):Promise.resolve();
  await shot('mobile-open');
  await gesture([[160,401]],[[214,401]]);
  await gesture([[137,413],[215,413]],[[159,423],[237,423]]);
  const before=await state();assert(before.px>.05);
  await p.touchscreen.tap(194,420);assert.equal((await state()).hand,2);
  await p.tap('[data-pose="3"]');assert(Math.sin((await state()).rx)<-.99);
  await shot('mobile-base');
  await gesture([[176,400]],[[216,429]]);assert((await state()).ry>.21);
  await gesture([[151,410],[243,410]],[[139,410],[257,410]],[[100,410],[294,410]]);
  assert((await state()).zoom>1.26);await p.tap('#cut');
  assert.equal((await state()).mode,'ready');
  assert((await state()).angle>before.angle+.2);
  assert((await state()).angle>.28);await p.tap('#cut');assert.equal((await state()).mode,'aim');
  await gesture([[156,405]],[[184,404]]);assert((await state()).d>0);
  const angle=await p.locator('#knifeYaw').boundingBox();
  await p.touchscreen.tap(angle.x+angle.width*.804,angle.y+angle.height/2);
  const swing=await state();assert(swing.yaw>.62);assert.equal(swing.angle,(await state()).angle);
  await shot('mobile-angle');
  await p.tap('#fade');assert.equal((await state()).fade,true);
  assert.equal((await state()).yaw,swing.yaw);
  await shot('mobile-fade');
  await p.tap('#cut');assert.equal((await state()).mode,'saw');
  await shot('mobile-saw');
  await touch('Start',[[184,405]]);
  for(let j=0;j<14&&(await state()).mode==='saw';j++){
    const [x,y]=await p.evaluate(()=>testing.axis()),step=j%2?93:-93;
    await touch('Move',[[184+x*step,405+y*step]]);
  }
  await touch('End',[]);assert.equal((await state()).mode,'release');
  await p.touchscreen.tap(184,428);assert.equal((await state()).mode,'result');
  await shot('mobile-pair');
  const mass=await p.evaluate(()=>testing.split());
  assert.equal(await p.textContent('#m0'),mass.negative.toFixed(1));
  assert.equal(await p.textContent('#m1'),mass.positive.toFixed(1));
  assert(Math.abs(mass.negative+mass.positive-94)<1e-8);
  await p.tap('#right');assert.equal((await state()).hand,1);
  await gesture([[151,410],[243,410]],[[139,410],[257,410]],[[100,410],[294,410]]);
  assert((await state()).zoom>1.26);await p.tap('#cut');assert.equal((await state()).mode,'result');
  await p.tap('#retry');assert.equal((await state()).mode,'ready');
  assert.equal(await p.evaluate(()=>testing.error()),0);assert.deepEqual(errors,[]);
  console.log('Touch rotation, placement, sawing, release, inspection, pinch and retry passed.');
 }finally{await b.close()}
})();
