const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
(async()=>{
 let b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu-compositing','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
 try{
 const pg=await b.newPage({viewport:{width:+process.env.W||960,height:+process.env.H||600},reducedMotion:'reduce'});
 pg.on('console',m=>{if(!m.text().includes('ReadPixels')) console.log(m.text().slice(0,900))});
 pg.on('pageerror',e=>console.log(e.message,e.stack?.slice(0,500)));
 await pg.goto('file://'+path.resolve(__dirname,'../Halb-und-Halv-3D-v4.html')+'#qa');await pg.waitForFunction(()=>window.testing,null,{timeout:20000});
 const out=process.env.OUT||'../';
 for(let [name,params] of Object.entries(JSON.parse(process.argv[2]||'{"whole":{},"cut":{"slide":1,"d":0.02},"inspect":{"hand":-1,"zoom":1.12},"macro":{"zoom":2.1}}'))){
   let start=Date.now();
   if(params.round!=null)await pg.evaluate(i=>testing.loadRound(i),params.round);
   if(Object.keys(params).some(x=>x!=='round'))await pg.evaluate(o=>testing.set(o),params);
   if(process.env.CLEAN)fs.writeFileSync(out+name+'.jpg',Buffer.from(await pg.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.968).split(',')[1]),'base64'));
   else await pg.screenshot({path:out+name+'.png'});
   console.log(name,Date.now()-start,await pg.evaluate(()=>[testing.error(),Math.round(testing.stats().fillingGrams*10)/10,testing.stats().porosity.toFixed(2),testing.stats().garnish.toFixed(2)]))
 }
 }finally{await b.close()}
})();
