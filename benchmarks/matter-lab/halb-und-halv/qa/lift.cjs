'use strict';
const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-dev-shm-usage','--disable-gpu-compositing','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:904,height:565},reducedMotion:'no-preference'});
 const issues=[];p.on('pageerror',e=>issues.push(String(e)));
 await p.goto('file://'+path.resolve(__dirname,'../Halb-und-Halv-3D-v4.html')+'#qa');await p.waitForFunction(()=>window.testing);
 const shot=n=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+n+'.png'}):Promise.resolve();
 await shot('final-open');
 await p.mouse.move(416,261);await p.mouse.down();await p.mouse.move(457,257);await p.mouse.up();
 await p.click('#cut');await p.waitForFunction(()=>testing.state().drop===1);
 await p.mouse.move(463,255);await p.mouse.click(463,255);
 await p.evaluate(()=>{for(let i=0;i<17;i++)testing.experiment.saw(i%2?-1:1)});
 assert.equal(await p.evaluate(()=>testing.state().mode),'release');
 await p.mouse.click(460,255);await p.waitForFunction(()=>testing.state().mode==='result');
 await shot('final-pair');await p.click('#left');await shot('final-left');
 await p.mouse.move(352,270);await p.mouse.down();await p.mouse.move(426,292);await p.mouse.up();
 await p.mouse.wheel(0,-221);await p.waitForFunction(()=>testing.state().zoom>1.15);
 await shot('final-macro');
 assert.equal(await p.evaluate(()=>testing.error()),0);assert.deepEqual(issues,[]);
 console.log('Normal-motion knife lift, animated split, pickup, turn, zoom and camera cache passed.',await p.evaluate(()=>testing.state()));
 }finally{await b.close()}
})();
