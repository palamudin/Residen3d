// Real game, route, contacts, damage, road memory, camera maths and render calls.
// Use the shared headless DOM/GPU stub only. No raster timing implied.
const fs=require('node:fs'),path=require('node:path');
const shared=fs.readFileSync(path.join(__dirname,'smoke.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
process.argv[2]??=path.join(__dirname,'../Pikes-Peak-Residen3d.html');
async function test(){
 const instrument=js.replace(' function frame(now){','globalThis.testRace={rr,car,rrPrimitives,coating,carFrom:()=>race}; function frame(now){');
 await (0,eval)(instrument);await clean();if(failures.length)throw failures[0];
 assert(queue.length&&submits&&draws);
 const {rr,car,rrPrimitives,coating}=globalThis.testRace;
 const quit=async()=>{fire('keydown','Escape');assert(!nodes.rrPause.hidden);nodes.rrQuit.click();await step(3);assert(!rr.active);assert(!nodes.launch.hidden)};
 assert(!rr.active);nodes.rrEntry.click();assert(!nodes.rrMenu.hidden);nodes.rrRoom.value='';nodes.rrWatch.click();
 await step(4);assert(rr.active&&rr.view&&nodes.rrLive.hidden);
 const initial=rr.director.driver;await tap('BracketRight');assert.notEqual(rr.director.driver,initial);await tap('KeyC');await tap('KeyA');await tap('KeyH');
 assert(rr.director.autoMode&&!nodes.rrLive.hidden);assert.equal(rr.drivers.length,7);
 let prevShot=-1,prevRecord=-1,shortest=100,at=0;
 const input={auto:true},surfaces=new Set(),names=new Set();
 let kits=0,roads=0,hits=0,pits=0,repairs=0,total=0,peak=0,last=rr.event;
 for(let i=0;i<18000&&rr.round===1;i++){
  rr.step(input);if(rr.round!==1)break;
  surfaces.add(rr.surface);
  if(rr.event&&last!==rr.event){
   last=rr.event;
   if(last.kind==='hit')hits++;
   if(last.kind==='car')kits++;
   if(last.kind==='road')roads++;
  }
  if(i%6===0){
   rr.show(now,.05);
   const d=rr.director,s=rr.sectors.latest;
   if(s&&prevRecord!==s.at){console.log('Record',s.id,s.sector,s.time,s.at.toFixed(2));prevRecord=s.at}
   if(d.cut!==prevShot){
    if(prevShot>=0)shortest=Math.min(shortest,rr.time-at);
    prevShot=d.cut;at=rr.time;
    console.log('Take',rr.time.toFixed(2),d.driver.id,d.label,d.reason,d.camera.drone.fov)
   }
  }
  if(i%36===0){
   names.add(rr.director.label);
   let n=0;rrPrimitives(rr,rr.focus.s,(a,b,c)=>{n++;assert(a.concat(b,c).every(Number.isFinite))});
   peak=Math.max(peak,n);
   for(const d of rr.drivers){
    assert(Number.isFinite(d.c.s+d.c.x+d.c.speed+d.c.yaw+d.c.damage));
    if(d.pitting){pits++;if(d.repaired>0)repairs++}
   }
   total=Math.max(total,rr.drivers.filter(d=>d.done).length);
   if(total===7||rr.again)break
  }
  if(i%310===0)await step(1);
 }
 console.log('Shortest take',shortest,'seconds. Timed sectors',rr.drivers.map(d=>d.splits.length));
 assert(rr.sectors.best.every(Boolean));assert(shortest>=1.1);
 console.log('heat',rr.time,'sec',total,'finishers',kits,'loadouts',roads,'switches',hits,'hits',pits,'pit samples',repairs,'repair samples','surfaces',...surfaces,'shots',...names,'max marker tris',peak);
 console.table(rr.drivers.map(d=>({driver:d.name,rank:d.rank,end:d.c.s.toFixed(1),time:d.result.toFixed(2),damage:d.c.damage.toFixed(2)})));
 assert(total===7&&rr.round===1);assert(kits>=2&&roads>=2&&surfaces.size===6&&names.size>=6&&peak*3<=6144&&repairs>0);
 for(let k=0;k<1500&&rr.round===1;k++)rr.step(input);
 assert.equal(rr.round,2);await step(2);await quit();
 nodes.rrEntry.click();nodes.rrRace.click();await step(3);
 assert(rr.local.c===car&&!rr.view);
 const held=rr.local;held.held=4;
 for(let i=0;i<361;i++)rr.step(input);
 await tap('KeyB');assert.equal(rr.warning,4);
 for(let i=0;i<181;i++)rr.step({auto:true,throttle:1});
 assert.equal(rr.surface,4);assert.equal(coating.mode,5);
 await tap('KeyY');await tap('ControlLeft');assert.equal(coating.mode,5);
 assert(car.speed>0);car.dent([.7,-.1,2],1e5,[0,0,-1]);const before=car.damage,velocity=car.speed;
 assert(before>0);rr.equip(held,3);assert.equal(car.damage,before);assert.equal(car.speed,velocity);
 const station=car.s;rr.reset(held);assert.equal(car.damage,before);assert(car.s<=station-16);assert.equal(held.held,-1);
 await quit();assert.equal(car.netId,0);assert.equal(car.damage,0);assert(!Object.hasOwn(car,'dent'));
 nodes.quick.click();await step(2);assert(nodes.launch.hidden);assert(!rr.active);
 if(failures.length)throw failures[0];console.log('PASS   return to Quick Drive');
}
eval(shared+'\n('+test.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
