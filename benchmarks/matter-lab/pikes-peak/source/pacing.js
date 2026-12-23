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
      const gpu={bounce:0,probe:0,mirror:0,deform:0,road:0,sky:0,shadows:0,scene:0,volume:0,march:0,post:0,meadow:0};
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
 const options=['material','indirect','forest','weather','multibounce','aa','meadow','reflections'];
 const samples=new Array(16384);
 let capacity=4096,settings={};
 let n=0,prev=null,submitted=0,warm=null,since=null,queued=0,cpu=0,steps=0,raf=0,scenario='',run=false,done=false;
 let timed=false,mixed=false,first=false,requested=false;
 const phaseMs=5000,duration=4*phaseMs,epsilon=.000001;
 const pause=()=>{run=false;prev=warm=since=null;submitted=raf=cpu=steps=queued=0};
 function reset(test=false,alternate=false){
  pause();n=0;capacity=test?samples.length:4096;timed=run=test;done=false;
  mixed=!!(test&&alternate);scenario=''
 }
 // A submission measures the full interval ending at its RAF timestamp.
 // At exactly 5 s, the final interval of leg 1 has just elapsed. At 120 Hz
 // this gives four sets of 600 draws, independent of clock origin.
 const phaseAt=now=>!mixed||since===null?1:Math.max(1,Math.min(4,Math.ceil((now-since-epsilon)/phaseMs)));
 const gravelAt=now=>phaseAt(now)%2===1?first:!first;
 function mixedSurface(now){
  if(!run||!mixed||since===null)return null;
  const wanted=gravelAt(now);
  if(wanted===requested)return null;
  requested=wanted;
  return wanted
 }
 const rows=()=>Array.from({length:Math.min(n,capacity)},(_,i)=>samples[(Math.max(0,n-capacity)+i)%capacity]);
 function next(now,work,ticks,busy){
  if(done)return null;
  cpu+=work;steps+=ticks;raf++;
  if(busy){queued++;return null}
  return {now,cpu,steps,queued,raf,query:'unsupported'}
 }
 function record(row,start,model,cam,gpu,gravel,w,h,stats,air){
  if(done)return true;
  const submit=performance.now(),now=row.now;
  const backend=gpu?'WebGPU':'Lite',surface=gravel?'Gravel':'Tarmac',quality=gpu?cam.graphics:null;
  const preset=quality?(cam.preset||'Custom'):'';
  const dust=cam.air??1;
  // Keep all hardware settings constant within a timing window, including
  // changes between two custom profiles with matching output dimensions.
  // Only the scheduled switches belong to a mixed run. A manual surface
  // or graphics change starts a new warm-up on the newly selected surface.
  const changed=mixed?gravelAt(now)!==gravel:settings.surface!==surface;
  if(!scenario||(timed&&!run)||settings.backend!==backend||changed||settings.w!==w||settings.h!==h||
     settings.preset!==preset||settings.dust!==dust||settings.scale!==cam.scale||settings.sun!==cam.light||
     settings.cache!==quality?.cache||settings.rich!==quality?.rich||settings.shadow!==quality?.shadow||
     settings.grade!==quality?.grade||settings.sss!==quality?.sss||
     settings.trees!==quality?.trees||settings.sky!==quality?.sky||settings.road!==quality?.road||
     settings.light!==quality?.light||settings.post!==quality?.post||settings.fog!==quality?.fog||settings.mirror!==quality?.mirror||
     settings.material!==quality?.material||settings.indirect!==quality?.indirect||settings.forest!==quality?.forest||
     settings.weather!==quality?.weather||settings.multibounce!==quality?.multibounce||settings.aa!==quality?.aa||
     settings.meadow!==quality?.meadow||settings.reflections!==quality?.reflections||settings.resident!==quality?.resident){
   reset(run,mixed);
   first=requested=gravel;
   // Construct display strings only at a boundary, never on the hot path.
   const route=mixed?'Mixed · '+surface+' → '+(gravel?'Tarmac':'Gravel')+' ×2':surface;
   scenario=backend+'  '+w+'×'+h+'  ·  '+route+'  ·  '+['Dust off','Half-res dust','Full-res dust'][dust]+
    (quality?'  ·  '+preset+'  ·  '+quality.shadow+'² shadows  ·  '+(quality.cache?'Cached':'Redraw all')+
      '  ·  '+(quality.rich?'Enhanced':'Standard')+'  ·  Grass '+(quality.resident?'Resident':'Rebuild'):'');
   settings={backend,surface,w,h,preset,scale:cam.scale,sun:cam.light,dust,...quality,
    start:model.s,direction:model.direction}
  }
  row.cpu+=submit-start;
  row.interval=now-prev;row.submit=submit-submitted;
  row.station=model.s;row.speed=model.speed;row.camera=cam.drone?9:cam.rear?8:cam.mode;
  row.roll=((model.roll||0)+(model.tumbleRoll||0))*180/Math.PI;
  row.lateral=(model.ay||0)/9.81;row.rack=(model.steer||0)*180/Math.PI;
  row.grounded=model.grounded;
  const wheels=model.wheels;
  if(wheels){row.fl=wheels[0].load;row.fr=wheels[1].load;row.rl=wheels[2].load;row.rr=wheels[3].load}
  row.fov=stats.fov;row.light=cam.light;row.dust=dust;row.trees=stats.trees;row.nearTrees=stats.nearTrees??0;row.draws=stats.calls;row.air=air;row.passes=stats.passes||0;
  row.pineParts=stats.pineParts;row.shadowUpdate=stats.shadowUpdate;row.shadowArea=stats.shadowArea;
  row.grassDraws=stats.grassDraws;row.blades=stats.blades;row.blooms=stats.blooms;row.shrubs=stats.shrubs;row.cards=stats.cards;row.grassOverflow=stats.grassOverflow;
  // Reuse is known at submission. Cache counts arrive asynchronously.
  row.grassReused=gpu?+!!stats.grassReused:undefined;
  row.grassTilesBuilt=stats.grassTilesBuilt;row.grassTilesHit=stats.grassTilesHit;row.grassRootsBuilt=stats.grassRootsBuilt;row.grassUncached=stats.grassUncached;
  if(warm===null)warm=now;
  if(since!==null){
   row.surface=surface;row.phase=phaseAt(now);
   samples[(n++)%capacity]=row;
   if(run&&now-since>=duration-epsilon){done=true;run=false}
  }else if(now-warm>=(run?2500:700)-epsilon)since=now;
  prev=now;submitted=submit;cpu=steps=queued=raf=0;
  return done
 }
 function report(){
  const list=rows();
  const asc=a=>a.sort((x,y)=>x-y),sum=a=>a.reduce((x,y)=>x+y,0);
  const pct=(a,p)=>a[Math.max(0,Math.ceil(p*a.length)-1)];
  const times=asc(list.map(r=>r.interval));
  const count=list.length;
  const data={list,count,scenario,done,mixed,settings};
  if(!count)return data;
  const elapsed=sum(times);
  const vals=key=>asc(list.map(r=>r[key]));
  const stamps=list.filter(r=>r.gpu);
  const spans=asc(stamps.map(r=>r.gpu.span));
  const budgets=spans.length?[120,117].map(hz=>{
   const target=1000/hz;
   return {hz,target,margin:target-pct(spans,.95),over:spans.filter(v=>v>target).length}
  }):[];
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
   // RAF callbacks may be skipped while two GPU submissions are in flight.
   // Neither browser clock measures presentation at the panel.
   rafHz:1000*sum(list.map(r=>r.raf))/elapsed,budgets,gpuOver:budgets[0]?.over??0,
   cpu:pct(vals('cpu'),.95),submit:pct(vals('submit'),.95),timed:stamps.length,
   gpu:stamps.length?Object.fromEntries(Object.keys(stamps[0].gpu).map(k=>{
    const a=k==='span'?spans:asc(stamps.map(r=>r.gpu[k]));return [k,[pct(a,.5),pct(a,.95)]]
   })):null
  })
 }
 function csv(){
  const stages=['span','road','shadows','mirror','scene','volume','march','post','sky','deform','probe','bounce'];
  const header='frame,renderer,surface,width,height,station_m,speed_mps,camera,light,dust_quality,vertical_fov_deg,raf_time_ms,draw_interval_ms,submit_interval_ms,cpu_ms,physics_ticks,raf_callbacks,queue_busy,trees,draws,air_sources,relief_passes,roll_deg,lateral_g,rack_deg,tyres_grounded,fl_N,fr_N,rl_N,rr_N,query,preset,scale_pct,shadow_size,trees_quality,sky_quality,road_quality,lighting_quality,post_quality,fog_quality,mirror_quality,sdf_pines,'+stages.map(k=>'gpu_'+k+'_ms').join(',');
  const {backend,w,h,preset,scale,shadow,trees,sky,road,light,post,fog,mirror}=settings;
  const quality=[preset,scale,shadow,trees,sky,road,light,post,fog,mirror];
  const extra=',shadow_cache,rich_detail,shadow_update,shadow_area,sdf_parts,prior_in_flight,completion_callback_ms,raf_start_offset_ms,gpu_vehicle_shadow_ms,phase,alpine_grade,foliage_transmission,'+options.join(',')+',gpu_meadow_ms,grass_draws,blades_delayed,cards,grass_overflow,blooms_delayed,woody_delayed'+
   ',grass_resident,grass_reused,grass_tiles_built_delayed,grass_tiles_hit_delayed,grass_roots_built_delayed,grass_uncached_delayed';
  const values=options.map(k=>settings[k]);
  return [header+extra,...rows().map((r,i)=>[i,backend,r.surface,w,h,r.station,r.speed,r.camera,r.light,r.dust,r.fov,r.now,r.interval,r.submit,r.cpu,r.steps,r.raf,r.queued,r.trees,r.draws,r.air,r.passes,r.roll,r.lateral,r.rack,r.grounded,r.fl,r.fr,r.rl,r.rr,r.query,...quality,r.nearTrees,...stages.map(k=>r.gpu?.[k]??''),
   settings.cache,settings.rich,r.shadowUpdate,r.shadowArea,r.pineParts,r.inFlight,r.queueMs,r.rafOffset,r.gpu?r.vehicleShadow:undefined,r.phase,settings.grade,settings.sss,
   ...values,r.gpu?.meadow,r.grassDraws,r.blades,r.cards,r.grassOverflow,r.blooms,r.shrubs,
   settings.resident,r.grassReused,r.grassTilesBuilt,r.grassTilesHit,r.grassRootsBuilt,r.grassUncached
  ].map(v=>typeof v==='number'?Math.round(v*1e5)/1e5:v).join(','))].join('\r\n')
 }
 // Summaries belong to this tab and this copy of the benchmark. Never store
 // a custom run or a camera change in the fixed-route slots.
 const scores={};
 function compare(a,publish=false){
  const s=a.settings;
  let key='peak-ab-16',saved=false;
  try{
   key+=':'+location.pathname;
   const prior=JSON.parse(sessionStorage.getItem(key));
   if(prior)for(const scale of [100,150,200])for(const prefix of ['Ultra','Field','Apex','Resident']){
    const k=prefix+scale;
    const old=prior[k];
    if(old&&[old.w,old.h,old.fps,old.raf,old.timed,old.count].every(Number.isFinite))scores[k]??=old
   }
   saved=true
  }catch{}
  let id='';
  if(publish&&a.done&&a.mixed&&s.backend==='WebGPU'&&s.surface==='Tarmac'&&s.direction===1&&
     Math.abs(s.start-688)<.5&&s.sun===0&&['Ultra','Apex','Ultra + grass'].includes(s.preset)&&
     (!s.resident||s.preset==='Apex')&&[100,150,200].includes(s.scale)&&a.list.at(-1)?.phase===4&&
     a.list.every(r=>r.camera===0&&Math.abs(r.fov-56)<.01)){
   id=(s.resident?'Resident':s.preset==='Ultra + grass'?'Field':s.preset)+s.scale;
   scores[id]={w:s.w,h:s.h,fps:a.fps,raf:a.rafHz,timed:a.timed,count:a.count,p95:a.gpu?.span?.[1]??null};
   if(saved)try{sessionStorage.setItem(key,JSON.stringify(scores))}catch{saved=false}
  }
  return {scores,id,saved}
 }
 return {reset,pause,record,next,report,csv,mixedSurface,compare,get mixed(){return run&&mixed},
  get running(){return run},stop(){done=false;pause()}}
}
