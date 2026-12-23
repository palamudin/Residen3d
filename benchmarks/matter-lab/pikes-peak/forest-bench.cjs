// node forest-bench.cjs [Pikes-Peak-09-*.csv]
// Deterministic near-forest command counts and static shadow atlas coverage.
// Reads the shipped game and Wasm. No git checkout or graphics device needed.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=name=>fs.readFileSync(__dirname+'/source/'+name,'utf8');
const modules=['route','dem','table','world','frustum','pines','sun-cache','renderer'];
const {rig,lens,forestOnly,makePines,pineRanges,createResidentTreeFrustum,sunWindow,Vadd,Vmul,Vnorm,cross3,END}=
 new Function('GPUBufferUsage','GPUTextureUsage',modules.map(n=>src(n+'.js')).join('\n')+
 ';return {rig,lens,forestOnly,makePines,pineRanges,createResidentTreeFrustum,sunWindow,Vadd,Vmul,Vnorm,cross3,END}')(
 {STORAGE:1,VERTEX:2,COPY_DST:4,INDEX:8},{TEXTURE_BINDING:1,COPY_DST:2});
function samples(file){
 if(!file)return Array.from({length:2400},(_,i)=>({station_m:710+32*i/120,speed_mps:32,roll_deg:0,
  camera:0,width:2560,height:1295,vertical_fov_deg:0,light:0,trees_quality:3,shadow_size:8192,surface:'Tarmac'}));
 const [header,...rows]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
 const keys=header.split(',');
 assert(rows.length,'Empty CSV');
 return rows.map((row,i)=>{
  const cells=row.split(','),r={};
  for(const key of ['station_m','speed_mps','roll_deg','camera','width','height','vertical_fov_deg','light','trees_quality','shadow_size']){
   const v=cells[keys.indexOf(key)];
   assert(v&&Number.isFinite(+v),'Missing '+key+' at frame '+i);
   r[key]=+v
  }
  r.surface=cells[keys.indexOf('surface')];
  if(keys.includes('sdf_parts'))r.recorded=+cells[keys.indexOf('sdf_parts')];
  assert(cells[keys.indexOf('renderer')]==='WebGPU'&&r.width>0&&r.height>0&&r.station_m>=0&&r.station_m<=END&&
    [0,1,2].includes(r.light)&&[0,1,2,3].includes(r.trees_quality)&&[1024,2048,4096,8192].includes(r.shadow_size)&&
    Number.isInteger(r.camera)&&r.camera>=0&&r.camera<=8,'Unsupported WebGPU frame '+i);
  return r
 })
}
// The original 08 draw submitted a fixed 893 quads for each accepted sphere.
function original(cells){
 let x=Infinity,z=Infinity,range=0,batch=[];
 return (eye,r,fr)=>{
  if(!r)return 0;
  if(r!==range||(eye[0]-x)**2+(eye[2]-z)**2>=100){
   x=eye[0];z=eye[2];range=r;batch=[];
   for(const g of cells){
    if(Math.abs(g.x-x)>140+r||Math.abs(g.z-z)>140+r)continue;
    const a=g.buf;
    for(let j=0;j<a.length;j+=8)if((a[j]-x)**2+(a[j+2]-z)**2<=(r+12)**2)
     batch.push({center:{x:a[j],y:a[j+1]+.48*a[j+3],z:a[j+2]},radius:.64*a[j+3]})
   }
  }
  let count=0;
  for(const t of batch)if((t.center.x-eye[0])**2+(t.center.z-eye[2])**2<=r*r&&fr.intersectsSphere(t))count++;
  return count
 }
}
async function bench(file){
 const rows=samples(file),n=rows.length,down=rows[n-1].station_m<rows[0].station_m;
 const fr=await createResidentTreeFrustum(Buffer.from(src('sim.b64'),'base64'));
 const cells=forestOnly(),baseline=original(cells),plan=sunWindow();
 const stub={createRenderPipelineAsync:async()=>({getBindGroupLayout:()=>1}),createBuffer:()=>({destroy(){}}),
  createBindGroup:g=>g,createTexture:()=>({createView:()=>1}),queue:{writeBuffer(){},writeTexture(){}}};
 const pines=await makePines(stub,{},[],cells);
 // Confirm the live inventory never exceeds four trees on a verge
 // even if it spans two terrain tiles or a hairpin.
 const bins=new Map();
 let placed=0,live=0;
 for(const g of cells)for(let j=0;j<g.roadStation.length;j++){
  placed++;
  const row=Math.floor(g.buf[8*j+7]);
  if(!row)continue;
  const station=g.roadStation[j],dist=g.roadDistance[j];
  assert(station>=0&&Math.abs(dist)<=30&&row<=4);
  const k=2*Math.floor(station/7)+(dist<0?1:0),mask=bins.get(k)||0;
  assert(!(mask&(1<<row)));
  bins.set(k,mask|(1<<row));
  live++
 }
 assert(live>0&&live<placed);
 console.log(live,'roadside candidates from',placed,'trees in',bins.size,'occupied verge bins');
 let old=0,quads=0,area=0,oldTrees=0,newTrees=0;
 const pass={setPipeline(){},setBindGroup(){},setVertexBuffer(){},setIndexBuffer(){},drawIndexed(m,k){quads+=m*k/6}};
 const modes=[0,0,0];
 const costs=[],counts=[];
 for(const [i,r] of rows.entries()){
  const car={s:r.station_m,speed:r.speed_mps,roll:r.roll_deg*Math.PI/180,x:0,yaw:down?Math.PI:0,
   pitch:0,impact:0,crashing:false,impactBlend:0,structure:{hubs:new Float32Array(12)}};
  const cam={mode:r.camera===8?2:r.camera,rear:r.camera===8,fov:r.vertical_fov_deg,zoom:1,orbit:0,raise:0};
  const {eye,angle,aim,right,top,p,f}=rig(car,cam,r.surface==='Gravel',i/120);
  fr.setFromProjectionMatrix({elements:lens(eye,aim,right,top,r.height/(r.width*angle),1/angle)},false);
  const prev=quads;
  oldTrees+=baseline(eye,[0,22,42,72][r.trees_quality],fr);
  const start=performance.now();
  pines.draw(pass,eye,pineRanges[r.trees_quality],fr,angle);
  costs.push(performance.now()-start);
  counts.push(pines.parts);newTrees+=pines.submitted;
  assert.equal(pines.parts,quads-prev);
  const L=Vnorm([[.46,.52,-.74],[-.93,.24,-.32],[.55,.85,.27]][r.light]),sr=Vnorm(cross3([0,1,0],L));
  const sm=lens(Vadd(p,Vmul(f,12)),Vmul(L,-1),sr,cross3(L,sr),1/72,1/72,true);
  const job=plan(sm,r.light,r.shadow_size,true);
  modes[job.mode]++;area+=job.area;
  assert.equal(job.area,job.tiles.reduce((s,t)=>s+t.w*t.h,0)/r.shadow_size**2)
 }
 old=oldTrees*893;
 const pair=(a,b)=>[(a/n).toFixed(1),'to',(b/n).toFixed(1),a?'('+((b/a-1)*100).toFixed(2)+'%)':''].join(' ');
 const stats=values=>{
  values.sort((a,b)=>a-b);
  return [.50,.95,.99,1].map(q=>+values[Math.ceil(q*n)-1].toFixed(4)).join(' / ')
 };
 console.log(n,'samples,',down?'downhill':'uphill',file?'CSV':'default wooded run');
 console.log('08 to 10 mean submitted SDF trees',pair(oldTrees,newTrees));
 console.log('Mean proxy quads',pair(old,quads));
 console.log('Mean distinct vertex indices across instances',pair(old*6,quads*4));
 if(rows.every(r=>Number.isFinite(r.recorded)))console.log('CSV to simulated centreline proxy quads',pair(rows.reduce((s,r)=>s+r.recorded,0),quads));
 console.log('Submitted quads P50 / P95 / P99 / max',stats(counts));
 console.log('Host selection ms P50 / P95 / P99 / max (mock GPU)',stats(costs));
 console.log('Static shadow map',modes[1],'full,',modes[2],'partial,',modes[0],'reused. Mean area updated', (100*area/n).toFixed(4)+'%');
 console.log('Centreline at 120 Hz, fixed direction, no orbit, pitch or impact. Static atlas includes cold start and excludes the car. Counts do not measure GPU time or FPS.')
}
bench(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1})
