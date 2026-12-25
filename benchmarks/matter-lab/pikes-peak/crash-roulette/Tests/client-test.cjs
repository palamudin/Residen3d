'use strict';
// Run executable game code in the boot harness, connect to an independent
// localhost server or local worker and have a second driver join the room.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
process.argv[2]??=path.join(__dirname,'../Pikes-Peak-Residen3d.html');
const mode=process.env.LOCAL==='1';
const source=fs.readFileSync(process.env.BOOT||path.join(__dirname,'smoke.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0]
.replace("const js=html.split('<script>')[1].split('</script>')[0];","const js=html.split('<script>')[1].split('</script>')[0].replace('const car=new Car(),motor=','const car=globalThis.driver=new Car(),motor=');")
.replace("performance:{now:()=>now}","performance:Object.assign(Object.create(performance),{now:()=>now})".replace('Object.assign(Object.create(performance),{now:()=>now})','performance'))
.replace("querySelectorAll:()=>[]","querySelectorAll:()=>[]");
const run=new Function('require','host','local',source+`
return (async()=>{
 location.search='?race';location.href=host;location.protocol='http:';document.querySelector=sel=>sel==='script'?{textContent:js}:null;
 await (0,eval)(js);await clean();
 const until=async(f,label,ms=9500)=>{
  const begin=performance.now();let last=begin;
  while(!f()){
    if(performance.now()-begin>ms)throw Error(label+' timed out. '+nodes.npNote.textContent+' — '+nodes.npStats.textContent);
    await new Promise(k=>setTimeout(k,8));
    const t=performance.now();await step(1,t-last);last=t
  }
 };
 nodes.npMenu.click();assert.equal(nodes.netLobby.hidden,false);
 nodes.npLink.selectedIndex=local?1:0;nodes.npRoad.selectedIndex=7;nodes.npName.value='North';
 // I4 turbo and Rally on the host. V8 turbo and Race on the other car.
 const setup=(engine,box)=>1|((engine+1)<<1)|(box<<4);
 const peerFlags=4|((2+1)<<4)|((5+1)<<7);
 driver.engine=1;driver.box=3;driver.suspensionChoice=5;
 nodes.npStart.value='688';nodes.npHost.click();
 await until(()=>driver.netId===1,'host',18000);
 const code=nodes.npNumber.textContent,from='other';assert.match(code,/^[A-Z0-9]{8}$/);
 const peer=local?new BroadcastChannel('pikes08-'+code):new WebSocket(host.replace('http','ws')+'race');
 const send=o=>local?peer.postMessage({from,msg:o}):peer.send(JSON.stringify(o));
 let tileCount=0,snapCount=0,info,hostFit,bank,hostPower,peerPower,maxBoost=0,maxPeer=0,maxDemand=0;
 if(!local){peer.binaryType='arraybuffer';await new Promise((ok,fail)=>{peer.onopen=ok;peer.onerror=fail})}
 peer.onmessage=e=>{
  if(local&&e.data.to!=='*'&&e.data.to!==from)return;
  const d=local?e.data.data:e.data;
  if(typeof d==='string'){
   const m=JSON.parse(d);if(m.t==='welcome')info=m
  }else if(new Uint8Array(d)[0]===84)tileCount++;
  else {
   snapCount++;
   const a=ArrayBuffer.isView(d)?new Float32Array(d.buffer,d.byteOffset,d.byteLength/4):new Float32Array(d);
   bank=a[2]*2+a[3];hostFit=a[17]>>>3;
   // Eight header floats, then a 99-float record for each player.
   // The last slot holds setup and two nine-bit pressure/demand values.
   hostPower=a[8+99-1];peerPower=a[8+2*99-1];
   maxBoost=Math.max(maxBoost,(hostPower>>6&511)/511);
   maxPeer=Math.max(maxPeer,(peerPower>>6&511)/511);
   maxDemand=Math.max(maxDemand,(hostPower>>15&511)/511)
  }
 };
 send({t:'join',v:8,code,create:false,name:'South',fit:57,box:2,engine:5});
 await until(()=>info&&peakRivals.length===1&&hostFit===60,'peer');
 assert.equal(peakRivals[0].netName,'South');
 assert.equal(hostPower&63,setup(1,3));assert.equal(peerPower&63,setup(5,2));
 assert.equal(driver.engine,1);assert.equal(driver.box,3);assert.equal(driver.rpm,driver.motorSpec.idle);
 assert.equal(driver.boost,0);assert.equal(hostPower>>6,0);assert.equal(peerPower>>6,0);
 assert.equal(peakRivals[0].kit.id,6);assert.equal(peakRivals[0].suspensionChoice,4);
 assert.equal(driver.wheels[0].pressure,driver.kit.kPa);
 driver.suspensionChoice=-1;driver.settle(true);
 send({t:'fit',fit:0});
 await until(()=>hostFit===0&&peakRivals[0].kit.id===4,'automatic setups');
 assert.equal(nodes.weatherMode.selectedIndex,3);
 fire('keydown','KeyW');
 const x=driver.s;
 let counter=0;
 const timer=setInterval(()=>{counter+=2;send({t:'i',g:info.gen,n:counter,v:Array(Math.min(counter,4)).fill([0,.68,0,peerFlags,0])})},17);
 await until(()=>driver.s>x+4&&peakRivals[0].s>x+1&&tileCount>3,'two players driving');
 assert.equal(hostPower&63,setup(1,3));assert.equal(peerPower&63,setup(5,2));
 assert(maxBoost>.04&&maxDemand>.9&&maxPeer>.01);
 console.log('Peak normalised boost, I4 turbo and V8 turbo',maxBoost.toFixed(3),maxPeer.toFixed(3));
 // Drop into a naturally aspirated four. Prove the authority applied
 // both inputs and that the previous turbo pressure did not carry over.
 driver.box=2;driver.engine=0;
 await until(()=>(hostPower&63)===setup(0,2)&&(hostPower>>6&511)===0,'powertrain change');
 assert.equal(driver.engine,0);assert.equal(driver.box,2);
 clearInterval(timer);fire('keyup','KeyW');
 console.log('Driven',driver.s-x,'m with peer',peakRivals[0].s-x,'m, packets',snapCount,tileCount);
 fire('keydown','KeyY');fire('keyup','KeyY');await until(()=>nodes.weatherMode.selectedIndex===4,'host weather change');
 await until(()=>bank===9,'mud on gravel');
 fire('keydown','ControlLeft');fire('keyup','ControlLeft');
 await until(()=>bank===8&&nodes.surfaceName.textContent.includes('Tarmac'),'mud on tarmac');
 assert.equal(nodes.weatherMode.selectedIndex,4);
 fire('keydown','ControlRight');fire('keyup','ControlRight');
 await until(()=>bank===9&&nodes.surfaceName.textContent.includes('Gravel'),'mud on gravel again');
 fire('keydown','ControlLeft');fire('keyup','ControlLeft');fire('keydown','KeyY');fire('keyup','KeyY');
 await until(()=>bank===10&&nodes.weatherMode.selectedIndex===5,'simultaneous Ctrl and Y');
 fire('keydown','ControlLeft');fire('keyup','ControlLeft');
 for(let j=0;j<6;j++){fire('keydown','KeyY');fire('keyup','KeyY')}
 await until(()=>bank===9&&nodes.surfaceName.textContent.includes('Gravel'),'rapid return to muddy gravel');
 assert.equal(nodes.weatherMode.selectedIndex,4);
 await step(2);
 fire('keydown','Escape');await until(()=>!nodes.npRoom.hidden&&nodes.npStats.textContent?.includes('RTT'),'pause');
 driver.tyreChoice=7;driver.settle(true);
 await until(()=>hostFit===8,'paused tyre change');
 assert.equal(driver.wheels[0].pressure,195);
 driver.tyreChoice=-1;driver.settle(true);
 await until(()=>hostFit===0,'paused return to automatic');
 console.log('Stats',nodes.npStats.textContent);assert.equal(nodes.npActions.hidden,false);
 send({t:'leave'});await until(()=>!peakRivals.length,'peer exit');peer.close();
 nodes.npLeave.click();assert.equal(driver.netId,0);assert.equal(nodes.weatherMode.selectedIndex,0);
 assert(!nodes.launch.hidden);nodes.quick.click();fire('keydown','KeyW');await step(60);assert(driver.s>0);
 console.log('Client',local?'BroadcastChannel':'WebSocket','returned to solo successfully');
})()`);
let server;
(async()=>{
 let host='http://localhost/';
 if(!mode){
  server=spawn(process.execPath,[path.join(__dirname,'../server.cjs')],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  host=await new Promise((ok,no)=>{server.stdout.once('data',d=>ok(d.toString().match(/http:\/\/[^\s]+/)[0]));server.once('error',no)})
 }
 await run(require,host,mode)
})().then(()=>{server?.kill();process.exit(0)},e=>{server?.kill();console.error(e);process.exit(1)})
