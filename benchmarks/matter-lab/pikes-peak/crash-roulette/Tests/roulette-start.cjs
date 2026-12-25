// Regression tests for the two packed HTML entry points. None of these
// simulated visits contacts a broker or uses a physical graphics device.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const home=path.resolve(__dirname,'../Pikes-Peak-Residen3d.html');
const direct=process.env.RR_DIRECT||path.resolve(__dirname,'../Pikes-Peak-Residen3d-R15.html');
if(!process.env.RR_CASE){
 const raw=fs.readFileSync(home,'utf8');
 if(fs.readFileSync(direct,'utf8')!==raw.replace("const rrLanding='home';","const rrLanding='roulette';"))throw Error('Direct edition differs from standard mode beyond the initial destination');
 for(const [file,url,expected] of [
  [direct,'','chooser'],[direct,'?v=15&lite','chooser'],[direct,'?menu','home'],
  [home,'?v=15&src=bookmark','home'],[home,'?lite','home'],[home,'?menu&local','legacy'],
  [home,'?roulette','chooser'],[home,'?demo&roulette=watch','watch'],
  [home,'?v=15#roulette=race','race'],[home,'?demo#roulette=watch','watch'],
  [home,'?roulette=watch&room=Test','invite'],[home,'?demo','stage']
 ]){
  const res=spawnSync(process.execPath,[__filename,file,url.split('#')[0]],{stdio:'inherit',env:{...process.env,RR_CASE:expected,RR_URL:url}});
  if(res.error)throw res.error;if(res.status!==0)process.exit(res.status||1)
 }
 console.log('PASS all 12 entry paths');
}else{
 const low=new URLSearchParams(process.argv[3]).has('lite');
 const source=fs.readFileSync(path.join(__dirname,low?'Renderer/lite.cjs':'smoke.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
 async function check(){
  const kind=process.env.RR_CASE,url=process.env.RR_URL;
  location.hash=new URL(url||'./',location.href).hash;
  const test=js.replace(' function frame(now){','globalThis.rState=()=>({rr,paused,pilot,home,race}); function frame(now){');
  await (0,eval)(test);await clean();if(failures.length)throw failures[0];
  await step(2);
  const {rr}=rState();
  const panel=()=>{
   assert(!nodes.rrMenu.hidden&&nodes.overlay.inert&&!nodes.overlay.hidden);
   assert(nodes.peerTicket.hidden&&nodes.netLobby.hidden);
   assert(!rr.active&&!rState().pilot&&rState().paused);
   assert(nodes.rrRoster.innerHTML.includes('Vesna'));
   nodes.rrKits.click();assert(nodes.rrRoster.hidden&&!nodes.rrChart.hidden);
   const cells=nodes.rrChart.innerHTML.match(/data-fit="."/g);
   assert.equal(cells.length,36);assert.equal(cells.filter(x=>x==='data-fit="2"').length,6);
   nodes.rrPeople.click();assert(!nodes.rrRoster.hidden&&nodes.rrChart.hidden);
  };
  const main=()=>{
   assert(!nodes.overlay.hidden&&!nodes.launch.hidden&&!nodes.overlay.inert);
   assert(nodes.rrMenu.hidden&&!nodes.rrEntry.hidden);
   assert(!rState().race.menu&&rState().home)
  };
  if(kind==='home'||kind==='legacy'){
   main();nodes.rrEntry.click();panel();nodes.rrBack.click();main();
   nodes.npMenu.click();assert(rState().race.menu);
   (kind==='legacy'?nodes.rrLobby:nodes.rrPeer).click();panel();
   fire('keydown','Escape');main()
  }else if(kind==='stage'){
   assert(!rr.active&&rState().pilot&&!rState().paused);
   fire('keydown','Escape');assert(!nodes.panel.hidden&&!nodes.overlay.hidden);
   nodes.rrStage.click();panel();nodes.rrRoom.value='';nodes.rrRace.click();
   await step(3,30);assert(rr.active&&!rr.view&&!rState().pilot&&!rState().paused&&globalThis.peakRivals.length===6)
  }else if(kind==='invite'){
   panel();assert.equal(nodes.rrRoom.value,'Test');assert(!rr.net)
  }else{
   if(kind==='chooser'){
    panel();nodes.rrRoom.value='';nodes.rrWatch.click()
   }
   await step(4,30);assert(rr.active&&rr.drivers.length===7&&rr.view===(kind!=='race'));
   assert(!rState().pilot&&!rState().paused&&nodes.launch.hidden&&nodes.rrMenu.hidden&&nodes.overlay.hidden);
   assert(globalThis.peakRivals.length===6);
   fire('keydown','Escape');nodes.rrQuit.click();main()
  }
  console.log('PASS',process.argv[2].split('/').pop(),url||'(no query)',kind)
 }
 eval(source+'\n('+check.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
}
