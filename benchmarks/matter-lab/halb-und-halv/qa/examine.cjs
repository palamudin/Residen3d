'use strict';
const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-dev-shm-usage','--disable-gpu-compositing','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
 const errors=[];
 try{
 const p=await b.newPage({viewport:{width:1000,height:625},reducedMotion:'no-preference'});
 p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('file://'+path.resolve(__dirname,'../Halb-und-Halv-3D-v4.html')+'#qa');
 await p.waitForFunction(()=>window.testing,null,{timeout:60000});
 const shot=n=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+n+'.png'}):Promise.resolve();
 const state=()=>p.evaluate(()=>testing.state()),key=k=>p.keyboard.press(k);
 const mode=m=>p.waitForFunction(x=>testing.state().mode===x,m);
 const lifted=()=>p.waitForFunction(()=>testing.state().lift===1);
 const aim=()=>p.waitForFunction(()=>testing.state().drop===1);
 const height=async n=>{
   assert.equal((await state()).chef,n);
   assert.equal(await p.textContent('#heightValue'),n+' cm');
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 };
 await height(180);
 const h=p.locator('#chefHeight'),box=await h.boundingBox();
 await p.mouse.click(box.x+2,box.y+box.height*.5);await height(140);
 const point=()=>p.evaluate(()=>testing.point([0,.68,0]));
 const low=await point();await h.focus();await key('End');await height(220);
 const high=await point();assert(high[1]<low[1]);await key('ArrowLeft');await height(219);await key('Escape');
 await p.mouse.click(541,300);await lifted();
 assert.equal((await state()).hand,2);assert.equal(await p.isVisible('#verdict'),false);assert.equal(await p.isVisible('#heightControl'),false);
 await shot('held');
 for(const i of [1,3,2]){
   await p.click('[data-pose="'+i+'"]');
   await p.waitForFunction(t=>Math.abs(Math.cos(testing.state().rx-t)-1)<.0000001,(2-i)*Math.PI/2);
   assert.equal(await p.getAttribute('[data-pose="'+i+'"]','aria-pressed'),'true');
   await shot('pose'+i)
 }
 await p.mouse.move(430,300);await p.mouse.down();await p.mouse.move(561,228);await p.mouse.up();
 const held=await state();assert(held.ry>.4&&held.rx<-.2);
 await p.mouse.wheel(0,-184);await p.waitForFunction(()=>testing.state().zoom>1.2);
 await p.mouse.down({button:'right'});await p.mouse.move(673,239);await p.mouse.up({button:'right'});
 assert((await state()).panX>.1);
 await p.click('#cut');await mode('ready');
 const restored=await state();assert(Math.abs(restored.angle-(held.angle+held.ry))<1e-6);
 assert.equal(restored.lift,0);assert.equal(restored.zoom,1);await height(219);await shot('turned');
 await p.mouse.move(521,300);await p.mouse.down({button:'right'});await p.mouse.move(555,311);await p.mouse.up({button:'right'});
 const positioned=await state();assert(positioned.px>.08);
 await p.click('#inspect');await lifted();await key('Escape');await mode('ready');
 await p.click('#cut');await aim();await p.mouse.move(544,300);
 await p.mouse.down();await p.mouse.move(587,321);await p.mouse.up();
 const straight=await state();
 await p.mouse.wheel(0,200);await p.waitForFunction(()=>testing.state().yaw>.1);
 await p.mouse.down({button:'right'});await p.mouse.move(686,320);await p.mouse.up({button:'right'});
 const angled=await state();assert(angled.yaw>.6);assert.equal(angled.angle,straight.angle);
 assert.equal(angled.px,positioned.px);assert.equal(angled.pz,positioned.pz);
 assert(Math.abs(straight.d-angled.d*Math.cos(angled.yaw)-angled.peg*Math.sin(angled.yaw))<1e-6);
 await p.focus('#stance');await key('Home');await key('Escape');const left=await state();
 assert.equal(left.stance,-50);assert.equal(left.d,angled.d);assert.equal(left.yaw,angled.yaw);
 await p.click('#fade');assert.equal((await state()).fade,true);await shot('faded-aim');
 await key('v');assert.equal((await state()).fade,false);
 const placed=await state();await key('i');await lifted();await key('i');await mode('aim');
 assert.equal((await state()).d,placed.d);assert.equal((await state()).yaw,placed.yaw);
 await shot('knife');
 await key('Space');await mode('saw');await key('i');assert.equal((await state()).hand,0);
 await key('e');await key('x');assert.equal((await state()).yaw,placed.yaw);assert.equal((await state()).stance,-50);
 await shot('angled-stroke');
 await p.evaluate(()=>{for(let i=0;i<20;i++)testing.experiment.saw(i%2?-1:1)});
 await mode('release');await p.mouse.click(540,263);await mode('result');await shot('high-results');
 const portions=(await p.textContent('#percent')).split('/').map(parseFloat);
 assert.equal(portions[0]+portions[1],100);await p.click('#retry');await height(219);
 assert.equal((await state()).stance,-50);
 await p.click('#batch');await p.locator('#picker button').nth(3).click();await mode('ready');await height(219);
 await h.dblclick();await height(180);await p.click('#inspect');await lifted();await key('3');
 await p.waitForFunction(()=>Math.sin(testing.state().rx)<-.99999);
 await key('0');await p.waitForFunction(()=>Math.abs(testing.state().rx-.53)<.00001);
 await key('Space');await mode('ready');
 assert.equal(await p.evaluate(()=>testing.error()),0);assert.deepEqual(errors,[]);
 console.log('Passed live height input, whole pickup, top, side, base, free turn, zoom, pan, land, inspect before engagement, knife lock, weighing, retries, tray and reset.');
 }finally{await b.close()}
})();
