// Run with node pacing-test.cjs. Deterministic clocks, no graphics adapter.
const fs=require('node:fs'),assert=require('node:assert/strict');
let now=100;
const pace=new Function('performance',fs.readFileSync(__dirname+'/source/pacing.js','utf8')+';return drivePacing()')({now:()=>now+2});
let w=1920,gravel=true;
const cam={mode:3,light:1,air:2,scale:150,preset:'Custom',graphics:{shadow:4096,trees:3,sky:2,road:2,light:2,post:2,fog:1,mirror:2,cache:1,rich:1}};
const quality={material:1,indirect:1,forest:1,weather:1,multibounce:1,aa:1,meadow:2,reflections:1};
Object.assign(cam.graphics,{grade:1,sss:0,resident:1,...quality});
function send(dt=10,held=false){
 now+=dt;
 const row=pace.next(now,.5,1,held);
 if(!row)return;
 row.gpu={span:4,scene:2,bounce:.43,meadow:.17};row.query='ok';row.inFlight=1;row.rafOffset=.42;row.vehicleShadow=.15;
 return pace.record(row,now,{s:345,speed:23,roll:Math.PI/90,steer:Math.PI/18,ay:9.81,grounded:4,wheels:[2400,4100,2500,3800].map(load=>({load}))},cam,true,gravel,w,1080,{calls:323,trees:21312,nearTrees:53,passes:4,fov:66,pineParts:22222,shadowUpdate:2,shadowArea:.25,grassDraws:2,blades:now>1000?189426:undefined,blooms:477,cards:0,shrubs:353,
  grassReused:now>1000,...(now>1000?{grassTilesBuilt:7,grassTilesHit:36,grassRootsBuilt:81,grassUncached:3}:{})},14)
}
assert.equal(pace.report().count,0);
for(let i=0;i<171;i++)send();
let snap=pace.report();
assert.equal(snap.count,100);
assert.equal(snap.fps,100);
assert.equal(snap.slow,100);
assert.equal(snap.cpu,2.5);
assert.equal(snap.submit,10);
assert.equal(snap.gpu.span[0],4);
assert.equal(snap.timed,100);
assert.equal(snap.completed,0);
assert.equal(snap.callback,undefined);
assert.equal(snap.shadow.redrawn,.25);
assert.equal(snap.shadow.partial,100);
// Simulate arrival of timing callbacks after the last draw. Leave half
// unresolved to catch accidental inclusion of pending frames in P95.
for(let i=0;i<50;i++)snap.list[i].queueMs=i/2;
for(let i=0;i<20;i++){
  const row=snap.list[i];row.shadowArea=0;row.shadowUpdate=0
}
snap.list[50].gpu.span=8.34;
snap=pace.report();
assert.equal(snap.completed,50);
assert.equal(snap.callback,23.5);
assert.equal(snap.shadow.reuse,.2);
assert.equal(snap.shadow.redrawn,.2);
assert.equal(snap.gpuOver,1);
assert.deepEqual(snap.budgets.map(x=>x.over),[1,0]);
assert.equal(snap.budgets[1].margin,1000/117-4);
assert.equal(snap.rafHz,100);
send(20,true);send(5,true);send(5);
snap=pace.report();
assert.equal(snap.worst,30);
assert.equal(snap.stalls,1);
assert.equal(snap.held,2);
assert(snap.rafHz>snap.fps);
const last=snap.list.at(-1);
assert.equal(last.raf,3);assert.equal(last.steps,3);assert.equal(last.cpu,3.5);
assert.equal(snap.slow,50);
assert.equal(snap.p99,10);
const rows=pace.csv().split('\r\n').map(line=>line.split(','));
assert(rows.every(row=>row.length===rows[0].length));
assert.deepEqual(rows.at(-1).slice(1,10),['WebGPU','Gravel','1920','1080','345','23','3','1','2']);
for(const [k,v] of Object.entries({roll_deg:2,lateral_g:1,rack_deg:10,tyres_grounded:4,fl_N:2400,rr_N:3800,vertical_fov_deg:66}))assert.equal(+rows.at(-1)[rows[0].indexOf(k)],v);
assert.equal(rows.at(-1)[rows[0].indexOf('preset')],'Custom');
assert.equal(rows.at(-1)[rows[0].indexOf('alpine_grade')],'1');
assert.equal(rows.at(-1)[rows[0].indexOf('foliage_transmission')],'0');
for(const [k,v] of Object.entries({...quality,grass_draws:2,blades_delayed:189426,blooms_delayed:477,cards:0,woody_delayed:353,gpu_meadow_ms:.17})){
 assert.equal(+rows.at(-1)[rows[0].indexOf(k)],v,k)
}
assert.equal(rows[1][rows[0].indexOf('blades_delayed')],'');
assert.deepEqual(rows[0].slice(-6),['grass_resident','grass_reused','grass_tiles_built_delayed','grass_tiles_hit_delayed','grass_roots_built_delayed','grass_uncached_delayed']);
assert.deepEqual(rows[1].slice(-6),['1','0','','','','']);
assert.deepEqual(rows.at(-1).slice(-6),['1','1','7','36','81','3']);
for(const [k,v] of Object.entries({shadow_cache:1,rich_detail:1,shadow_area:.25,shadow_update:2,sdf_parts:22222,prior_in_flight:1,raf_start_offset_ms:.42,gpu_vehicle_shadow_ms:.15,gpu_bounce_ms:.43}))assert.equal(+rows.at(-1)[rows[0].indexOf(k)],v,k);
const index=rows[0].indexOf('completion_callback_ms');
assert.equal(rows.at(-1)[index],'');
assert.equal(rows[1][index],'0');
assert.equal(rows[50][index],'24.5');
for(const [k,v] of Object.entries({sdf_pines:53,shadow_size:4096,trees_quality:3,sky_quality:2,road_quality:2,lighting_quality:2,post_quality:2,fog_quality:1,mirror_quality:2,scale_pct:150}))assert.equal(+rows.at(-1)[rows[0].indexOf(k)],v);
pace.pause();send(10000);assert.equal(pace.report().worst,30);
w=1200;send();assert.equal(pace.report().count,0);
for(let i=0;i<5000;i++)send(8);
snap=pace.report();
assert.equal(snap.count,4096);assert.equal(snap.list[0].now,now-4095*8);
gravel=false;send();assert.equal(pace.report().count,0);
pace.reset(true);
for(let i=0;i<6000;i++){if(send(4))break}
snap=pace.report();
assert(snap.done);assert.equal(snap.seconds,20);assert.equal(snap.fps,250);assert.equal(snap.count,5000);
pace.stop();cam.air=0;send();assert.equal(pace.report().count,0);
for(const field of Object.keys(cam.graphics)){
 for(let i=0;i<120;i++)send();
 assert(pace.report().count>0);
 cam.graphics[field]=field==='shadow'?8192:cam.graphics[field]===0?1:0;
 send();assert.equal(pace.report().count,0,'Stale timing after '+field+' changed');
}
// A scheduled switch happens before physics, even if this RAF ends up
// skipped by the renderer. The browser clock, not the step count, drives it.
function mixedFrame(time,busy=false){
 const want=pace.mixedSurface(time);
 if(want!==null){
  assert.equal(typeof want,'boolean');assert.notEqual(want,gravel);
  gravel=want;
  assert.equal(pace.mixedSurface(time),null)
 }
 now=time;
 return send(0,busy)
}
for(const initial of [false,true]){
 gravel=initial;pace.reset(true,true);
 assert(pace.mixed&&pace.running);
 for(let i=0;i<=2700;i++){
  const end=mixedFrame(i*1000/120);
  if(i===300)assert.equal(pace.report().count,0);
  assert.equal(end,i===2700)
 }
 const test=pace.report();
 assert(test.done&&test.mixed&&!pace.running&&!pace.mixed);
 assert.equal(test.count,2400);assert(Math.abs(test.seconds-20)<1e-9);
 assert(Math.abs(test.fps-120)<1e-9);assert.match(test.scenario,/Mixed/);
 const [titles,...csv]=pace.csv().split('\r\n').map(s=>s.split(','));
 assert.equal(csv.length,test.count);
 for(let i=0;i<test.count;i++){
  const phase=1+Math.floor(i/600),surface=(phase%2?initial:!initial)?'Gravel':'Tarmac';
  assert.equal(test.list[i].phase,phase);assert.equal(test.list[i].surface,surface);
  assert.equal(csv[i].length,titles.length);
  assert.equal(+csv[i][titles.indexOf('phase')],phase);
  assert.equal(csv[i][titles.indexOf('surface')],surface)
 }
 // A post-run draw or pause must not roll the benchmark into a new scenario.
 const final=pace.csv();pace.pause();gravel=!gravel;
 assert.equal(pace.mixedSurface(now+15000),null);
 assert.equal(pace.next(now+15000,0,0,false),null);
 assert.equal(pace.csv(),final);assert(pace.report().done)
}
gravel=false;pace.reset(true,true);
for(let i=0;i<=2250;i++)mixedFrame(i*10,i===751||i===752);
snap=pace.report();
assert(snap.done);assert.equal(snap.seconds,20);assert.equal(snap.held,2);
assert.equal(snap.count,1998);assert.equal(snap.list[500].phase,2);
assert.equal(snap.list[500].surface,'Gravel');assert.equal(snap.list[500].interval,30);
assert.equal(snap.list.find(r=>r.phase===3).now,12510);
// Real setting changes restart a mixed capture, using the surface now under
// the tyres. An interrupted test stays inspectable until ordinary driving.
gravel=false;pace.reset(true,true);
for(let i=0;i<=800;i++)mixedFrame(i*10);
assert(gravel);assert.equal(pace.report().count,550);
cam.light++;mixedFrame(8010);assert(pace.mixed);assert.equal(pace.report().count,0);
for(let i=8020;i<=10520;i+=10)mixedFrame(i);
snap=pace.report();assert.equal(snap.count,1);assert.equal(snap.list[0].surface,'Gravel');
assert.equal(snap.list[0].phase,1);
gravel=false;mixedFrame(10530);assert.equal(pace.report().count,0);
for(let i=10540;i<=13130;i+=10)mixedFrame(i);
pace.stop();assert(!pace.running);assert.equal(pace.mixedSurface(now+9000),null);
assert.equal(pace.report().count,10);assert(!pace.report().done);
send();assert.equal(pace.report().count,0);assert(!pace.report().mixed);
// The original single-surface test never asks the driver to switch.
pace.reset(true);
for(let i=0;i<=2250;i++)mixedFrame(i*10);
snap=pace.report();assert(!snap.mixed&&snap.done);assert.equal(snap.count,2000);
assert(snap.list.every(r=>r.phase===1&&r.surface==='Tarmac'));
// Mixed runs are matched on route, light, camera and scale. Missing GPU
// timestamps can never be substituted with browser callback timings.
const cache=new Map();
function newSeries(){
 return new Function('location','sessionStorage',fs.readFileSync(__dirname+'/source/pacing.js','utf8')+';return drivePacing()')(
  {pathname:'/peak.html'},{setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k)??null})
}
function fixed(name,scale=100,ms=8.4,resident=0){
 const series=newSeries(),lens={mode:0,light:0,air:2,scale,preset:name,graphics:{...quality,resident}};
 series.reset(true,true);
 let loose=false;
 for(let t=0;t<=22500;t+=10){
  loose=series.mixedSurface(t)??loose;
  const row=series.next(t,.02,1,false);if(ms)row.gpu={span:ms};
  series.record(row,now,{s:688+t*.02,direction:1},lens,true,loose,1920,919,{fov:56},0)
 }
 return [series,series.report()]
}
{
 const [one,a]=fixed('Ultra',100,3.28);
 assert.equal(one.compare(a,true).id,'Ultra100');
 const [field,dense]=fixed('Ultra + grass',100,3.58);
 assert.equal(field.compare(dense,true).id,'Field100');
 const [two,b]=fixed('Apex');
 const result=two.compare(b,true);
 assert.equal(result.id,'Apex100');assert.equal(result.scores.Ultra100.p95,3.28);
 assert.equal(result.scores.Apex100.p95,8.4);assert.equal(result.scores.Field100.p95,3.58);
 const [resident,m]=fixed('Apex',100,6.4,1);
 assert.equal(resident.compare(m,true).id,'Resident100');
 const restored=newSeries().compare(m,false).scores;
 assert.equal(restored.Apex100.p95,8.4);assert.equal(restored.Resident100.p95,6.4);
 assert.equal(restored.Ultra100.p95,3.28);
 m.settings.preset='Ultra';assert.equal(resident.compare(m,true).id,'');
 m.settings.preset='Ultra + grass';assert.equal(resident.compare(m,true).id,'');
 assert(b.budgets[0].margin<0&&b.budgets[1].margin>0);
 assert.deepEqual(b.budgets.map(x=>x.over),[2000,0]);
 assert.equal(two.compare(b,false).id,'');
 b.list[10].camera=7;assert.equal(two.compare(b,true).id,'');
 const [three,c]=fixed('Apex',150,0);
 assert.deepEqual(c.budgets,[]);
 assert.equal(three.compare(c,true).scores.Apex150.p95,null);
 c.settings.start=5930;assert.equal(three.compare(c,true).id,'')
}
// Check both shadow timings are summed once, even for repeated partial
// passes. Use the same asynchronous timestamp reader as the application.
async function checkClock(){
 const stages=['shadows','shadows','vehicleShadow','scene','bounce','bounce','meadow'];
 const raw=new BigUint64Array([1n,3n,4n,7n,8n,9n,10n,14n,14n,15n,15n,17n,17n,18n].map(t=>t*1000000n));
 const timer=new Function('GPUBufferUsage','GPUMapMode',fs.readFileSync(__dirname+'/source/pacing.js','utf8')+';return makePassTimer')({},{});
 const gpu={features:new Set(['timestamp-query']),createQuerySet:()=>({}),createBuffer:()=>({
    mapAsync:async()=>{},getMappedRange:()=>raw.buffer,unmap(){}
 })};
 const row={},clock=timer(gpu)(row);
 stages.forEach(name=>clock.stamp(name));clock.read();
 assert.equal(row.query,'pending');
 await Promise.resolve();
 assert.equal(row.query,'ok');
 assert.equal(row.gpu.span,17);
 assert.equal(row.gpu.bounce,3);
 assert.equal(row.gpu.meadow,1);
 assert.equal(row.gpu.shadows,6);
 assert.equal(row.vehicleShadow,1);
 assert.equal(row.gpu.scene,4);
 assert(!('vehicleShadow' in row.gpu))
}
checkClock().then(()=>console.log('Pacing, shadow stages, callback delay, cache reuse, rolling buffer, 250 Hz single and 120 Hz mixed runs, interruptions and CSV passed.')).catch(e=>{console.error(e);process.exitCode=1});
