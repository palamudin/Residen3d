// Timestamp queries are optional. Each readback slot stays owned by its
// submitting frame until unmap, even across pauses, surface changes or resets.
function makePassTimer(device){
 if(!device.features.has('timestamp-query'))return null;
 const limit=48,size=limit*8,U=GPUBufferUsage;
 const ring=Array.from({length:6},()=>({
  set:device.createQuerySet({type:'timestamp',count:limit}),
  dst:device.createBuffer({size,usage:U.QUERY_RESOLVE|U.COPY_SRC}),
  staging:device.createBuffer({size,usage:U.COPY_DST|U.MAP_READ}),
  busy:false
 }));
 return row=>{
  if(!row)return null;
  const slot=ring.find(s=>!s.busy);
  if(!slot){row.query='saturated';return null}
  slot.busy=true;row.query='pending';
  const names=[];
  function stamp(name){
   const i=names.length*2;names.push(name);
   return {querySet:slot.set,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}
  }
  return {stamp,
   compute(enc,name){return {beginComputePass:(opts={})=>enc.beginComputePass({...opts,timestampWrites:stamp(name)})}},
   resolve(enc){
    const count=names.length*2;
    enc.resolveQuerySet(slot.set,0,count,slot.dst,0);
    enc.copyBufferToBuffer(slot.dst,0,slot.staging,0,count*8)
   },
   read(){
    const b=slot.staging,n=names.length*2;
    b.mapAsync(GPUMapMode.READ,0,n*8).then(()=>{
     try{
      const t=new BigUint64Array(b.getMappedRange(0,n*8));
      const gpu={bounce:0,probe:0,mirror:0,deform:0,road:0,sky:0,shadows:0,scene:0,volume:0,march:0,post:0};
      const total=Number(t[n-1]-t[0])/1e6;
      if(!(total>0&&total<60000)){row.query='invalid';return}
      for(let i=0;i<n;i+=2){
       if(t[i+1]<t[i]||t[i]<t[0]||t[i+1]>t[n-1]){row.query='invalid';return}
       const stage=names[i>>1];
       const ms=Number(t[i+1]-t[i])/1e6;
       if(stage==='vehicleShadow'){
        // Retain the combined 08 shadow metric. Store its dynamic subset
        // outside the stage list so the table does not double count it.
        row.vehicleShadow=(row.vehicleShadow||0)+ms;
        gpu.shadows+=ms
       }else gpu[stage]=(gpu[stage]||0)+ms
      }
      gpu.span=total;row.gpu=gpu;row.query='ok'
     }finally{b.unmap();slot.busy=false}
    },()=>{slot.busy=false;row.query='failed'})
   }
  }
 }
}

// Capture the raw browser clock. The fixed physics step and its catch-up clamp
// must never change a measured interval. Use a larger ring during timed tests to fit fast displays.
function drivePacing(){
 const samples=new Array(16384);
 let capacity=4096,settings={};
 let n=0,prev=0,submitted=0,warm=0,since=0,queued=0,cpu=0,steps=0,raf=0,scenario='',run=false,done=false;
 const pause=()=>{prev=submitted=warm=raf=0;cpu=steps=queued=0};
 const reset=(test=false)=>{n=0;capacity=test?samples.length:4096;run=test;done=false;since=0;scenario='';pause()};
 const rows=()=>Array.from({length:Math.min(n,capacity)},(_,i)=>samples[(Math.max(0,n-capacity)+i)%capacity]);
 function next(now,work,ticks,busy){
  cpu+=work;steps+=ticks;raf++;
  if(busy){queued++;return null}
  return {now,cpu,steps,queued,raf,query:'unsupported'}
 }
 function record(row,start,model,cam,gpu,gravel,w,h,stats,air){
  const submit=performance.now(),now=row.now;
  const backend=gpu?'WebGPU':'Lite',surface=gravel?'Gravel':'Tarmac',quality=gpu?cam.graphics:null;
  const preset=quality?(cam.preset||'Custom'):'';
  const dust=cam.air??1;
  // Keep all hardware settings constant within a timing window, including
  // changes between two custom profiles with matching output dimensions.
  if(!scenario||settings.backend!==backend||settings.surface!==surface||settings.w!==w||settings.h!==h||
     settings.preset!==preset||settings.dust!==dust||settings.scale!==cam.scale||settings.sun!==cam.light||
     settings.cache!==quality?.cache||settings.rich!==quality?.rich||settings.shadow!==quality?.shadow||
     settings.trees!==quality?.trees||settings.sky!==quality?.sky||settings.road!==quality?.road||
     settings.light!==quality?.light||settings.post!==quality?.post||settings.fog!==quality?.fog||settings.mirror!==quality?.mirror){
   reset(run);
   // Construct display strings only at a boundary, never on the hot path.
   scenario=backend+'  '+w+'×'+h+'  ·  '+surface+'  ·  '+['Dust off','Half-res dust','Full-res dust'][dust]+
    (quality?'  ·  '+preset+'  ·  '+quality.shadow+'² shadows  ·  '+(quality.cache?'Cached':'Redraw all')+
      '  ·  '+(quality.rich?'Enhanced':'Standard'):'');
   settings={backend,surface,w,h,preset,scale:cam.scale,sun:cam.light,dust,...quality}
  }
  row.cpu+=submit-start;
  row.interval=now-prev;row.submit=submit-submitted;
  row.station=model.s;row.speed=model.speed;row.camera=cam.rear?8:cam.mode;
  row.roll=((model.roll||0)+(model.tumbleRoll||0))*180/Math.PI;
  row.lateral=(model.ay||0)/9.81;row.rack=(model.steer||0)*180/Math.PI;
  row.grounded=model.grounded;
  const wheels=model.wheels;
  if(wheels){row.fl=wheels[0].load;row.fr=wheels[1].load;row.rl=wheels[2].load;row.rr=wheels[3].load}
  row.fov=stats.fov;row.light=cam.light;row.dust=dust;row.trees=stats.trees;row.nearTrees=stats.nearTrees??0;row.draws=stats.calls;row.air=air;row.passes=stats.passes||0;
  row.pineParts=stats.pineParts;row.shadowUpdate=stats.shadowUpdate;row.shadowArea=stats.shadowArea;
  if(!warm)warm=now;
  if(prev&&prev-warm>=(run?2500:700)){
   if(!since)since=prev;
   samples[(n++)%capacity]=row;
   if(run&&now-since>=20000){done=true;run=false}
  }
  prev=now;submitted=submit;cpu=steps=queued=raf=0;
  return done
 }
 function report(){
  const list=rows();
  const asc=a=>a.sort((x,y)=>x-y),sum=a=>a.reduce((x,y)=>x+y,0);
  const pct=(a,p)=>a[Math.max(0,Math.ceil(p*a.length)-1)];
  const times=asc(list.map(r=>r.interval));
  const count=list.length;
  const data={list,count,scenario,done};
  if(!count)return data;
  const elapsed=sum(times);
  const vals=key=>asc(list.map(r=>r[key]));
  const stamps=list.filter(r=>r.gpu);
  // Completed callbacks can trail their submitted frames. Pending, missing
  // and unsupported values stay blank and never appear as zero latency.
  const completed=asc(list.map(r=>r.queueMs).filter(Number.isFinite));
  const shadowRows=list.filter(r=>Number.isFinite(r.shadowArea));
  const shadow=shadowRows.length?{
   cached:settings.cache,
   reuse:shadowRows.filter(r=>r.shadowUpdate===0).length/shadowRows.length,
   partial:shadowRows.filter(r=>r.shadowUpdate===2).length,
   full:shadowRows.filter(r=>r.shadowUpdate===1||r.shadowUpdate===3).length,
   redrawn:sum(shadowRows.map(r=>r.shadowArea))/shadowRows.length
  }:null;
  return Object.assign(data,{
   seconds:elapsed/1000,fps:1000*count/elapsed,slow:1000/(sum(times.slice(-Math.ceil(count*.01)))/Math.ceil(count*.01)),
   p50:pct(times,.5),p95:pct(times,.95),p99:pct(times,.99),worst:times.at(-1),
   stalls:times.filter(v=>v>12.5).length,held:sum(list.map(r=>r.queued)),
   callback:pct(completed,.95),completed:completed.length,shadow,
   gpuOver:stamps.filter(r=>r.gpu.span>1000/120).length,
   cpu:pct(vals('cpu'),.95),submit:pct(vals('submit'),.95),timed:stamps.length,
   gpu:stamps.length?Object.fromEntries(Object.keys(stamps[0].gpu).map(k=>{
    const a=asc(stamps.map(r=>r.gpu[k]));return [k,[pct(a,.5),pct(a,.95)]]
   })):null
  })
 }
 function csv(){
  const stages=['span','road','shadows','mirror','scene','volume','march','post','sky','deform','probe','bounce'];
  const header='frame,renderer,surface,width,height,station_m,speed_mps,camera,light,dust_quality,vertical_fov_deg,raf_time_ms,draw_interval_ms,submit_interval_ms,cpu_ms,physics_ticks,raf_callbacks,queue_busy,trees,draws,air_sources,relief_passes,roll_deg,lateral_g,rack_deg,tyres_grounded,fl_N,fr_N,rl_N,rr_N,query,preset,scale_pct,shadow_size,trees_quality,sky_quality,road_quality,lighting_quality,post_quality,fog_quality,mirror_quality,sdf_pines,'+stages.map(k=>'gpu_'+k+'_ms').join(',');
  const {backend,surface,w,h,preset,scale,shadow,trees,sky,road,light,post,fog,mirror}=settings;
  const setup=[backend,surface,w,h],quality=[preset,scale,shadow,trees,sky,road,light,post,fog,mirror];
  const extra=',shadow_cache,rich_detail,shadow_update,shadow_area,sdf_parts,prior_in_flight,completion_callback_ms,raf_start_offset_ms,gpu_vehicle_shadow_ms';
  return [header+extra,...rows().map((r,i)=>[i,...setup,r.station,r.speed,r.camera,r.light,r.dust,r.fov,r.now,r.interval,r.submit,r.cpu,r.steps,r.raf,r.queued,r.trees,r.draws,r.air,r.passes,r.roll,r.lateral,r.rack,r.grounded,r.fl,r.fr,r.rl,r.rr,r.query,...quality,r.nearTrees,...stages.map(k=>r.gpu?.[k]??''),
   settings.cache,settings.rich,r.shadowUpdate,r.shadowArea,r.pineParts,r.inFlight,r.queueMs,r.rafOffset,r.gpu?r.vehicleShadow:undefined
  ].map(v=>typeof v==='number'?Math.round(v*1e5)/1e5:v).join(','))].join('\r\n')
 }
 return {reset,pause,record,next,report,csv,get running(){return run},stop(){run=false;done=false;pause()}}
}
