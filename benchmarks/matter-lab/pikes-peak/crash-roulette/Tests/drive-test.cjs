// Exercise the complete game in two independent JS realms. The renderer and
// browser controls are simulated. Web Crypto, BroadcastChannel and physics run.
'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
if(!isMainThread){
 process.argv[2]=workerData.game;
 process.argv[3]='?menu';
 globalThis.PEAK_LINK={broker:false};
 globalThis.port=parentPort;
 const base=fs.readFileSync(workerData.boot,'utf8').split(" if(!process.argv[3]){")[0].replace('const js=html.split','let js=html.split').replace(' await (0,eval)(js);',`
  js=js.replace("function namedDrive(){","function namedDrive(){globalThis.probe=()=>({count:net?.count||0,road:net?.roadBytes||0,kit:car.kit?.name,x:car.x,s:car.s,mode:coating.mode,gravel,paused,room,g:car.grounded,freeDrive});");
  await (0,eval)(js);`);
 new Function('require',base+`
 const buttons=Array.from({length:17},()=>({value:0,pressed:false}));
 nav.getGamepads=()=>[{mapping:'standard',buttons,axes:[0]}];
 await step(4);
 port.on('message',async ([op,v])=>{
  if(op==='enter'){
    nodes.npMenu.click();assert.equal(nodes.peerTicket.hidden,false);
    nodes.peerName.value=v;nodes.peerDrive.click();await step(4);
    assert(nodes.peerTicket.hidden&&nodes.launch.hidden)
  }
  if(op==='left'||op==='face'){
   const b=buttons[op==='left'?14:3];b.pressed=true;await step(v||7);b.pressed=false;await step(1)
  }
  if(op==='accelerate'){buttons[7].value=1;await step(v);buttons[7].value=0}
  if(op==='pause')await tap('Escape');
  if(op==='quit'){nodes.npLeave.click();await step(2);assert.equal(nodes.launch.hidden,false)}
  await step(3);port.postMessage(probe())
 });
 port.postMessage('ready')
})().catch(e=>{console.error(e);process.exit(1)})`)(require);
}else{
 const game=path.resolve(process.argv[2]),boot=path.resolve(process.argv[3]||'boot06/smoke.cjs');
 const drivers=[];
 async function driver(){
  const p=new Worker(__filename,{workerData:{game,boot}});drivers.push(p);
  function receive(){
   return new Promise(ok=>p.once('message',ok))
  }
  p.on('error',e=>{console.error(e);process.exit(1)});
  p.on('exit',code=>{if(code&&!p.stopping)process.exit(code)});
  a.equal(await receive(),'ready');
  return async(op='',v=0)=>{p.postMessage([op,v]);return receive()}
 }
 async function until(p,f){
  let r;
  for(let i=0;i<95;i++){
   r=await p();if(f(r))return r;
   await new Promise(ok=>setTimeout(ok,50))
  }
  throw Error('Timeout '+JSON.stringify(r))
 }
 (async()=>{
 const [p,q]=await Promise.all([driver(),driver()]);
 const first=await p('enter','  CLOUD   SURF   ');
 a.equal(first.room,'cloud surf');a(first.freeDrive&&!first.paused);
 await q('enter','cloud surf');await until(p,r=>r.count===2);await until(q,r=>r.count===2);
 console.log('Both clients reached the same named drive');
 for(let i=1;i<=7;i++){
  const r=await p('left',12);a.equal(r.mode,i%7);a.equal((await until(q,t=>t.mode===i%7)).kit,r.kit);
  a.equal(r.gravel,false);a.equal((await q()).gravel,false);
  console.log(i,r.kit,r.mode,r.gravel);
  if(i===4){
    await p('accelerate',180);const remote=await until(q,t=>t.road>0);
    console.log('Peer received mud, bytes',remote.road);
    for(const gravel of [true,false]){
      const changed=await p('face',4);a.equal(changed.gravel,gravel);a.equal(changed.mode,4);
      await until(q,t=>t.mode===4&&t.gravel===gravel)
    }
  }
 }
 const base=await p();a.equal((await p('face')).gravel,!base.gravel);
 await until(q,t=>t.gravel!==base.gravel);
 a((await p('pause')).paused);a.equal((await p('left',10)).mode,0);
 await p('quit');await until(q,r=>r.count===1);
 await q('quit');
 console.log('PASS. Single-entry room, pad edges, all weather, base toggle, pause, shared road and solo restoration.')
 })().then(()=>process.exit(),e=>{console.error(e);process.exit(1)})
}
