// Run on a trusted R32/R33 HTML with Node 24. Real physics and camera control,
// virtual clock and GPU. Timestamp checks validate export logic only.
// node Tests/bench33.cjs <build.html> [probe|noquery] [medium 0..7] [ticks/draw] [lens 0..4]
const FS=require('node:fs'),Path=require('node:path');
process.argv[2]??=Path.resolve(__dirname,'../Pikes-Peak-Residen3d-R33.html');
const probe=process.argv[3]!=='noquery';
process.argv[3]='?roulette=bench&test=wake32';
const shared=FS.readFileSync(Path.join(__dirname,'Renderer/draw.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
async function test(){
 const medium=+(process.argv[4]??4),ticks=+(process.argv[5]??15),lens=+(process.argv[6]??0);
 const tour=html.includes('Mid-pack overhead'),names=['Lead drone','Plume wide','Mid-pack overhead','Tail drone'];
 const prefixes=['lead29_','wide29_','mid33_','tail33_'];
 assert([1,2,3,4,5,6,10,12,15,20,30].includes(ticks));
 if(probe){
  device.features.add('timestamp-query');
  gpu.requestAdapter=async()=>({features:device.features,requestDevice:async()=>device});
  const create=device.createBuffer;
  device.createBuffer=o=>{const b=create(o);if(o.size===192*8)b.getMappedRange=(_,n)=>BigUint64Array.from({length:n/8},(_,i)=>BigInt(i+1)*100000n).buffer;return b}
 }
 const app=js.replace(' const assets={};','globalThis.inspectRig={rr,rigLab,cam,road}; const assets={};')
  .replace('rr.probe?.stepShot?.();','rr.probe?.stepShot?.();if(rr.probe)globalThis.checkDrone(rr,rr.probe);');
 await (0,eval)(app);await clean();if(failures.length)throw failures[0];
 const {rr,rigLab:b,cam,road}=inspectRig;
 assert(!nodes.rpPanel.hidden&&!rr.active);
 assert.equal(nodes.rpPlan.selectedIndex,28);
 const pick=(id,k)=>{
  const e=nodes['rp'+id];assert(e.options[k],id+' missing option '+k);
  e.selectedIndex=k;e.value=e.options[k].value;e.onchange?.()
 };
 const baseline=[cam.graphics.dsr,cam.graphics.dsrHz,globalThis.live30,globalThis.wakeMode28];
 const all=[1,2,4,3,0,5],media=[all,...all.map(i=>[i]),all.slice(0,5)];
 assert.equal(nodes.rpLens29.options.length,tour?5:4);
 assert.equal(nodes.rpLens29.selectedIndex,0);
 assert.equal(nodes.rpSource30.selectedIndex,0);
 pick('Source30',4);
 assert(/R31.*R32/.test(nodes.rpSource30.value));
 for(const [m,ids] of media.entries()){
  pick('Medium29',m);
  for(let l=0;l<nodes.rpLens29.options.length;l++){
   pick('Lens29',l);
   const jobs=b.plan();
   assert.deepEqual(jobs.map(j=>j.settings.surface),ids.flatMap(id=>l===3?[id,id,id,id]:[id,id]));
   jobs.forEach((j,i)=>{
    assert.equal(j.seconds,20);assert.equal(j.settings.dsr,i%2);
    assert.equal(j.settings.lens29,l===3?1+((i>>1)%2):l);
    assert.equal(+j.settings.live,1);
   });
  }
 }
 pick('Medium29',medium);pick('Lens29',lens);pick('Target',0);
 const jobs=b.plan();
 const shots=jobs.map(j=>{
  const l=j.settings.lens29;
  return l===1?[[0,2400]]:l===2?[[1,2400]]:l===0&&tour?[[0,840],[2,720],[3,840]]:[[0,1200],[1,1200]]
 });
 const seen=jobs.map(()=>({ticks:0,ranks:new Set(),poses:[]}));
 globalThis.checkDrone=(race,a)=>{
  const i=a.id-1,t=race.tick-360,s=seen[i];
  if(t<=0)return;
  assert.equal(t,++s.ticks);
  let end=0;
  const [v]=shots[i].find(([,n])=>(end+=n)>=t);
  assert.equal(a.view29,v,'camera at tick '+t);
  assert.equal(race.drivers.length,7);
  const lead=race.drivers.find(d=>d.rank===1),focus=a.focus29;
  assert.equal(a.leader29,lead.id);
  const {eye,aim,fov}=a.drone29;
  assert(eye.every(Number.isFinite)&&Math.abs(Math.hypot(...aim)-1)<1e-5);
  assert.equal(fov,[45,61,58,47][v]);
  if(v===2){
   if(t===841)s.middle=race.drivers.find(d=>d.rank===4).id;
   assert.equal(focus.id,s.middle,'overhead shot lost its driver');
   assert.deepEqual(aim,[0,-1,0]);s.ranks.add(focus.rank)
  }else if(v!==1){
   assert.equal(focus.rank,v===0?1:7);
   const forward=road(focus.c.s).d;
   const dot=aim.reduce((sum,x,j)=>sum+x*forward[j],0);
   assert(v===0?dot<0:dot>0,'wrong viewing direction at tick '+t)
  }
  if(t%ticks===0)s.poses.push([race.tick,v,focus.id,focus.rank,lead.id]);
 };
 nodes.rpStart.click();assert(rr.active&&b.active);
 for(let k=0;k<jobs.length*(2940/ticks+6);k++){
  if(!b.active){
   for(let j=0;j<100&&!b.active&&nodes.rpPanel.hidden;j++)await new Promise(ok=>setTimeout(ok,30));
   if(!b.active)break
  }
  await step(1,ticks*1000/120);
  stats.draw.length=stats.viewport.length=stats.packets.length=0;
 }
 assert(!rr.active&&!b.active&&!nodes.rpPanel.hidden);
 assert.deepEqual([cam.graphics.dsr,cam.graphics.dsrHz,globalThis.live30,globalThis.wakeMode28],baseline);
 const runs=b.report.runs;assert.equal(runs.length,jobs.length);
 async function rows(button){
  nodes[button].click();
  const [columns,...lines]=(await csv.text()).trim().split(/\r?\n/).map(row=>row.split(','));
  assert(lines.every(r=>r.length===columns.length));
  return lines.map(r=>Object.fromEntries(columns.map((key,j)=>[key,r[j]])))
 }
 const summary=await rows('rpStats'),frames=await rows('rpCSV');
 assert.equal(summary.length,runs.length);assert.equal(frames.length,2400/ticks*runs.length);
 for(const [i,r] of runs.entries()){
  const s=seen[i],part=frames.slice(i*2400/ticks,(i+1)*2400/ticks);
  assert.equal(r.status,'Complete');assert.equal(r.start,3);assert.equal(r.endTime,23);
  assert.equal(s.ticks,2400);assert.equal(r.frames,s.poses.length);
  assert.equal(r.settings.dsr,i%2);assert.equal(+summary[i].frames,r.frames);
  for(const [v,n] of shots[i]){
   const count=n/ticks;assert.equal(+summary[i][prefixes[v]+'frames'],count);
   assert.equal(r.droneShots29.find(q=>q.camera===names[v]).frames,count)
  }
  for(const [j,f] of part.entries()){
   const [tick,v,id,rank,leader]=s.poses[j];
   assert.equal(+f.run,i+1);assert.equal(+f.tick28,tick);
   assert.equal(f.camera,names[v]);assert.equal(+f.view29,v);
   assert.equal(+f.focus29,id);assert.equal(+f.leader29,leader);
   if(tour)assert.equal(+f.rank33,rank);
   if(tour&&lens===0)assert.equal(+f.findScans29,0);
   assert.equal(+f.dsrMode32,i%2);assert.equal(+f.emitter30,1);
   assert.equal(+f.wakeOverflow28,0);assert.equal(+f.wakeLost28,0);
   assert.equal(f.gpu_wake_total_ms!=='',probe);
   assert(+f.wakeInputs28>0&&f.wakeInputHash28!=='');
   if(i%2){
    const prev=frames[(i-1)*2400/ticks+j];
    for(const key of ['tick28','leader29','wakeInputs28','wakeInputHash28','wakeInput28','launches30'])assert.equal(f[key],prev[key],key+' diverged at '+tick)
   }
  }
  console.log(r.id,r.name,r.value,'frames',r.frames,'overhead ID',s.middle,'ranks',[...s.ranks]);
 }
 for(let i=0;i<6;i++)nodes['rpT'+i].click();
 console.log('PASS',probe?'synthetic timestamps':'timestamps off',runs.length,'runs')
}
eval(shared+'\n('+test.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})');
