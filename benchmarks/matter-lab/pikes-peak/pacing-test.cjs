// Run with node pacing-test.cjs. Deterministic clocks, no graphics adapter.
const fs=require('node:fs'),assert=require('node:assert/strict');
let now=100;
const pace=new Function('performance',fs.readFileSync(__dirname+'/source/pacing.js','utf8')+';return drivePacing()')({now:()=>now+2});
let w=1920,gravel=true;
const cam={mode:3,light:1,air:2,scale:150,preset:'Custom',graphics:{shadow:4096,trees:3,sky:2,road:2,light:2,post:2,fog:1,mirror:2,cache:1,rich:1}};
function send(dt=10,held=false){
 now+=dt;
 const row=pace.next(now,.5,1,held);
 if(!row)return;
 row.gpu={span:4,scene:2,bounce:.43};row.query='ok';row.inFlight=1;row.rafOffset=.42;row.vehicleShadow=.15;
 return pace.record(row,now,{s:345,speed:23,roll:Math.PI/90,steer:Math.PI/18,ay:9.81,grounded:4,wheels:[2400,4100,2500,3800].map(load=>({load}))},cam,true,gravel,w,1080,{calls:323,trees:21312,nearTrees:53,passes:4,fov:66,pineParts:22222,shadowUpdate:2,shadowArea:.25},14)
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
send(20,true);send(5,true);send(5);
snap=pace.report();
assert.equal(snap.worst,30);
assert.equal(snap.stalls,1);
assert.equal(snap.held,2);
const last=snap.list.at(-1);
assert.equal(last.raf,3);assert.equal(last.steps,3);assert.equal(last.cpu,3.5);
assert.equal(snap.slow,50);
assert.equal(snap.p99,10);
const rows=pace.csv().split('\r\n').map(line=>line.split(','));
assert(rows.every(row=>row.length===rows[0].length));
assert.deepEqual(rows.at(-1).slice(1,10),['WebGPU','Gravel','1920','1080','345','23','3','1','2']);
for(const [k,v] of Object.entries({roll_deg:2,lateral_g:1,rack_deg:10,tyres_grounded:4,fl_N:2400,rr_N:3800,vertical_fov_deg:66}))assert.equal(+rows.at(-1)[rows[0].indexOf(k)],v);
assert.equal(rows.at(-1)[rows[0].indexOf('preset')],'Custom');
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
 cam.graphics[field]=field==='shadow'?8192:0;
 send();assert.equal(pace.report().count,0,'Stale timing after '+field+' changed');
}
// Check both shadow timings are summed once, even for repeated partial
// passes. Use the same asynchronous timestamp reader as the application.
async function checkClock(){
 const stages=['shadows','shadows','vehicleShadow','scene'];
 const raw=new BigUint64Array([1n,3n,4n,7n,8n,9n,10n,14n].map(t=>t*1000000n));
 const timer=new Function('GPUBufferUsage','GPUMapMode',fs.readFileSync(__dirname+'/source/pacing.js','utf8')+';return makePassTimer')({},{});
 const gpu={features:new Set(['timestamp-query']),createQuerySet:()=>({}),createBuffer:()=>({
    mapAsync:async()=>{},getMappedRange:()=>raw.buffer,unmap(){}
 })};
 const row={},clock=timer(gpu)(row);
 stages.forEach(name=>clock.stamp(name));clock.read();
 assert.equal(row.query,'pending');
 await Promise.resolve();
 assert.equal(row.query,'ok');
 assert.equal(row.gpu.span,13);
 assert.equal(row.gpu.shadows,6);
 assert.equal(row.vehicleShadow,1);
 assert.equal(row.gpu.scene,4);
 assert(!('vehicleShadow' in row.gpu))
}
checkClock().then(()=>console.log('Pacing, shadow stages, callback delay, cache reuse, rolling buffer, 250 Hz run and CSV passed.')).catch(e=>{console.error(e);process.exitCode=1});
