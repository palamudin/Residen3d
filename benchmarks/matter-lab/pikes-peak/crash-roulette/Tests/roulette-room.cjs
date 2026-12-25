// node Tests/roulette-room.cjs [path/to/assembled.html]
// Two application realms in Node 24. Only the smoke harness DOM, GPU and clock
// are synthetic. Game controls, physics, Web Crypto and BroadcastChannel run.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
if(!isMainThread){
 process.argv[2]=workerData;
 process.argv[3]='?menu';
 globalThis.PEAK_LINK={broker:false};
 const harness=fs.readFileSync(path.join(__dirname,'smoke.cjs'),'utf8').split(' if(!process.argv[3]){')[0];
 // Expose a read-only snapshot. All changes go through real controls.
 const probe=`globalThis.snapshot=()=>({
   active:rr.active,host:rr.net?.host,status:rr.net?.status,paused,home,
   round:rr.round,tick:rr.tick,surface:rr.surface,warning:rr.warning,author:rr.author,
   local:rr.local?.id,view:rr.view,focus:rr.focus?.netId,gravel,cover:coating.mode,
   drivers:rr.drivers.map(d=>({id:d.id,bot:d.bot,s:d.c.s,x:d.c.x,v:d.c.speed,gas:d.remote?.throttle,held:d.held,kit:d.kit,done:d.done}))
 });`;
 const marker='const rrStandard=race;';
 const boot=harness.replace('const js=html.split','let js=html.split').replace(' await (0,eval)(js);',`
  assert(js.includes(marker),'Expected a Crash Roulette build');
  js=js.replace(marker,probe+marker);await (0,eval)(js);`);
 new Function('require','port','probe','marker',boot+`
 const buttons=Array.from({length:17},()=>({value:0,pressed:false})),axes=[0];
 nav.getGamepads=()=>[{mapping:'standard',buttons,axes}];
 await step(3);
 function report(){
  port.postMessage({...snapshot(),hud:!nodes.rrLive.hidden,power:nodes.rrPower.textContent,
    enabled:!nodes.rrPower.disabled,launch:!nodes.launch.hidden,peers:nodes.rrPeers.textContent})
 }
 port.on('message',async ([op,arg,n,ms])=>{
  if(op==='race'||op==='watch'){
   assert(!nodes.launch.hidden);
   nodes.rrEntry.click();assert(!nodes.rrMenu.hidden);
   nodes.rrRoom.value=arg;
   (op==='race'?nodes.rrRace:nodes.rrWatch).click();
   assert(nodes.rrMenu.hidden&&nodes.launch.hidden)
  }else if(op==='leave'){
   fire('keydown','Escape');fire('keyup','Escape');assert(!nodes.rrPause.hidden);
   nodes.rrQuit.click();assert(nodes.rrPause.hidden&&!nodes.launch.hidden)
  }else if(op==='key'){
   fire('keydown',arg);fire('keyup',arg)
  }else if(op==='steer')axes[0]=arg;
  else if(op==='down'||op==='up')fire(op==='down'?'keydown':'keyup',arg);
  await step(n,ms);report()
 });
 port.postMessage('ready')
})().catch(e=>{console.error(e);process.exit(1)});`)(require,parentPort,probe,marker)
}else{
 const game=path.resolve(process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html'));
 const clients=[];
 async function client(){
  const w=new Worker(__filename,{workerData:game});clients.push(w);
  let resolve,reject,dead;
  w.on('error',err=>{dead=err;reject?.(err)});
  w.on('exit',code=>{dead??=new Error('Client exited '+code);reject?.(dead)});
  w.on('message',msg=>resolve(msg));
  function receive(){
   if(dead)return Promise.reject(dead);
   return new Promise((ok,fail)=>{resolve=ok;reject=fail})
  }
  assert.equal(await receive(),'ready');
  return (op='',arg='',n=1,ms=50)=>{
   const reply=receive();w.postMessage([op,arg,n,ms]);return reply
  }
 }
 async function test(){
  const [a,b]=await Promise.all([client(),client()]);
  const room='white pines';
  const both=(n=1,ms=50)=>Promise.all([a('','',n,ms),b('','',n,ms)]);
  async function wait(label,predicate){
   const until=Date.now()+10000;
   let pair;
   do{
    pair=await both(1,1000/60);if(predicate(...pair))return pair;
    await new Promise(ok=>setTimeout(ok,20))
   }while(Date.now()<until);
   assert.fail('Timed out waiting for '+label+' '+JSON.stringify(pair))
  }
  let p=await a('race','  WHITE PINES  ');
  assert(p.active&&p.host&&p.local===1&&!p.paused);
  await b('race',room);
  let q;
  [p,q]=await wait('guest seat',(x,y)=>x.host&&!y.host&&y.local===2&&x.drivers[1]?.bot===-1&&y.status.includes('2 online'));
  assert(p.hud&&q.hud&&q.active&&!q.view);
  assert.equal(q.drivers.length,7);
  assert.equal(q.drivers.filter(d=>d.bot<0).length,2);
  console.log('Joined',p.status,q.status);
  await b('down','KeyW');
  // Ride the first right-hand bend from grid spot 2, easing the
  // analogue stick back to centre on the straight before the diamond.
  for(let i=0;i<150;i++){
   const axis=p.tick<255?.191:p.tick<315?.13:p.tick<414?.114:.186;
   q=await b('steer',axis,1,60);p=await a('','',1,60);
   if(process.env.DEBUG_ROULETTE&&i%10===0)console.log(p.tick,p.drivers[1],q.drivers[1]);
   if(q.drivers[1].held>=0&&q.enabled)break
  }
  const card=q.drivers[1].held;
  assert(p.drivers[1].gas===1&&p.drivers[1].v>5&&p.drivers[1].s>758,'Remote accelerator was not applied '+JSON.stringify([p,q]));
  assert(card>0&&card===p.drivers[1].held,'Remote missed road card '+JSON.stringify([p,q]));
  await b('up','KeyW');await b('steer',0);await b('key','KeyB');
  [p,q]=await wait('card activation',(x,y)=>x.warning===card&&y.warning===card);
  assert.equal(p.author,2);assert.equal(q.author,2);
  assert.equal(p.drivers[1].held,-1);assert.equal(q.drivers[1].held,-1);
  assert.equal(p.surface,0);assert.equal(q.surface,0);
  await both(7,200);
  [p,q]=await wait('shared surface',(x,y)=>x.surface===card&&y.surface===card);
  assert.equal(p.gravel,q.gravel);assert.equal(p.cover,q.cover);
  console.log('Remote pickup, warning and transition',p.surface,p.gravel,p.cover);
  let result=false;
  for(let i=0;i<95&&q.round===1;i++){
   [p,q]=await both(8,250);
   if(p.round===1&&q.round===1)result||=p.drivers.some((d,j)=>d.bot>=0&&d.done&&q.drivers[j].done)
  }
  assert(result,'A bot must finish on both peers before the next race');
  assert.equal(p.round,2);assert.equal(q.round,2);
  assert.equal(q.local,2);assert.equal(q.drivers[1].held,-1);
  assert.equal(q.surface,0);assert(q.drivers.every(d=>!d.done));
  console.log('Second heat',p.tick,q.tick);
  const station=q.drivers[1].s;
  p=await a('leave');assert(p.home&&p.launch&&!p.active&&!p.status);
  [p,q]=await wait('migrated host',(_,y)=>y.host&&y.local===1&&y.status.includes('1 online'));
  assert.equal(q.round,2);assert(Math.abs(q.drivers[0].s-station)<1,'Migration must preserve the guest car');
  assert.equal(q.drivers.filter(d=>d.bot<0).length,1);
  await a('watch',room);
  [p,q]=await wait('broadcast rejoin',(x,y)=>!x.host&&x.round===2&&x.view&&y.status.includes('2 online'));
  assert(!p.local&&!p.hud);
  assert.equal(p.drivers.filter(d=>d.bot<0).length,1);
  p=await a('key','KeyH');assert(p.hud);
  const focus=p.focus;p=await a('key','BracketRight');assert.notEqual(p.focus,focus);
  p=await a('leave');assert(p.home&&!p.active&&!p.hud);
  await wait('one remaining driver',(_,y)=>y.status.includes('1 online'));
  q=await b('leave');assert(q.home&&q.launch&&!q.active&&!q.status&&!q.hud);
  console.log('PASS. BroadcastChannel room, remote throttle and card, heat rollover, host migration, watch and both exits.')
 }
 const timer=setTimeout(()=>{console.error('Room test timeout');process.exit(1)},180000);
 test().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  clearTimeout(timer);await Promise.all(clients.map(w=>w.terminate()))
 })
}
