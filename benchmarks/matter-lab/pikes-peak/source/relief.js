// Wheel-scale relief ring. Four independent compute dispatches with separate
// pass boundaries. Only newly visible rows and tyre edits invalidate the cache.
const roadLookupWGSL=`
fn tread(u:f32,s:f32)->f32{
 let d=clamp(s*12.+48.,0.,262142.);
 let tile=floor(d/4096.);
 let p=vec2f(256.5+clamp(u,-6.3,6.3)*40.,.5+d-tile*4096.);
 return (textureSampleLevel(tracks,clampSam,p/vec2f(512,4097),i32(tile),0.).r*255.-128.)*.00015;
}
fn spillAt(uv:vec2f)->f32{
 let d=clamp(uv.y*3.,0.,65534.);
 let tile=floor(d/2048.);
 let p=vec2f(32.5+clamp(uv.x,-6.2,6.)*5.+tile*64.,.5+d-tile*2048.);
 return textureSampleLevel(spill,clampSam,p/vec2f(2048,2049),0.).r;
}
`;
const reliefCode=`
@group(0) @binding(0) var<uniform> update:vec4i;
@group(0) @binding(1) var repeatSam:sampler;
@group(0) @binding(2) var clampSam:sampler;
@group(0) @binding(3) var material:texture_2d_array<f32>;
@group(0) @binding(4) var tracks:texture_2d_array<f32>;
@group(0) @binding(5) var spill:texture_2d<f32>;
@group(0) @binding(6) var<storage,read_write> bed:array<f32>;
@group(0) @binding(7) var outCache:texture_storage_2d<rgba16float,write>;
`+roadLookupWGSL+`
fn row(j:u32)->i32{return update.x+i32(j);}
// w codes the grid. Level 2 doubles cross-track detail, level 3
// doubles longitudinal detail too. The same 85.33 m ring remains resident.
fn across()->i32{return select(1,2,update.w>=2);}
fn alongRoad()->i32{return select(1,2,update.w>=3);}
fn index(x:i32,y:i32)->u32{
 let w=1024*across();
 return u32((y&(4096*alongRoad()-1))*w+clamp(x,0,w-1));
}
fn uv(id:vec3u)->vec2f{return vec2f((f32(id.x)/f32(across())-512.)*.0125,f32(row(id.y))/(48.*f32(alongRoad())));}
fn address(id:vec3u)->u32{return index(i32(id.x),row(id.y));}
fn elev(x:i32,y:i32)->f32{return bed[index(x,y)];}
fn cut(uv0:vec2f)->f32{return tread(uv0.x,uv0.y);}
@compute @workgroup_size(16,8) fn formation(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let t=uv(id);
 let warp=textureSampleLevel(material,repeatSam,fract(t*vec2f(.021,.009)),1,3.).gb;
 let coarse=textureSampleLevel(material,repeatSam,fract(t*vec2f(.043,.018)+.033*warp),1,2.).r;
 let grit=spillAt(t);
 let size=select(.003+grit*.014,.007+grit*.003,update.z==1);
 bed[address(id)]=(coarse-.52)*size;
}
// 25 x 83.33 mm pressure cells -> 12.5 x 20.83 mm relief or finer. Each gather
// covers four exact samples. At station 4095 the extra texel of a layer
// holds the next layer's first row. Clamp outside the ends of the route.
fn pressureQuad(x:i32,r:i32)->vec4f{
 let layer=clamp(r>>12u,0,63);
 let tc=vec2f(f32(x+1),f32(min(262143,r+1)-layer*4096))/vec2f(512,4097);
 return round(textureGather(0,tracks,clampSam,tc,layer)*255.)-128.;
}
// Harmonic tangents stop at local extrema. A lip cannot fill a rut or
// grow an overshoot, and the signed pressure at every sample is preserved.
fn tangent(a:vec4f,b:vec4f)->vec4f{
 return sign(a)*max(vec4f(0),2.*a*b)/max(abs(a+b),vec4f(.0001));
}
fn cubic(a:vec4f,b:vec4f,c:vec4f,d:vec4f,t:f32)->vec4f{
 let gap=c-b;
 let left=tangent(b-a,gap);let right=tangent(gap,d-c);
 return b+t*(left+t*(3.*gap-2.*left-right+t*(left+right-2.*gap)));
}
@compute @workgroup_size(16,8) fn compaction(@builtin(global_invocation_id) id:vec3u){
 if(update.z==0||i32(id.y)>=update.y){return;}
 let sx=2*across();let sy=4*alongRoad();
 let col=i32(id.x)/sx;
 let r=(row(id.y)>>select(2u,3u,sy==8))+48;
 let a=pressureQuad(col-1,r-1);let b=pressureQuad(col+1,r-1);
 let c=pressureQuad(col-1,r+1);let d=pressureQuad(col+1,r+1);
 let h=cubic(vec4f(a.wz,b.wz),vec4f(a.xy,b.xy),vec4f(c.wz,d.wz),vec4f(c.xy,d.xy),f32(row(id.y)&(sy-1))/f32(sy));
 let worn=cubic(h.xxxx,h.yyyy,h.zzzz,h.wwww,f32(i32(id.x)&(sx-1))/f32(sx)).x;
 bed[address(id)]-=worn*.00015;
}
@compute @workgroup_size(16,8) fn mineral(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let t=uv(id);let j=address(id);
 let loose=max(f32(update.z),spillAt(t));
 let band=textureSampleLevel(material,repeatSam,fract(t*vec2f(.068,.032)),1,4.);
 let shift=.26*(band.gb-.5);
 let sharp=select(0.,select(.45,.92,update.w==3),update.w>=2);
 let sand=textureSampleLevel(material,repeatSam,fract(t*.279+shift),1,1.85-sharp).r;
 let salt=textureSampleLevel(material,repeatSam,fract(t*.637+shift),1,2.15-sharp).r;
 let seal0=textureSampleLevel(material,repeatSam,fract(t*.425+shift),0,2.23-sharp).r;
 let seal1=textureSampleLevel(material,repeatSam,fract(vec2f(dot(t,vec2f(.357,.268)),dot(t,vec2f(-.268,.357)))-shift*.81),0,2.21-sharp).r;
 let seal=mix(seal0,seal1,smoothstep(.39,.64,band.a));
 let pressure=cut(t)*f32(update.z);
 let load=smoothstep(.0009,.008,pressure);
 let heave=smoothstep(.00012,.0018,-pressure);
 let treadBar=smoothstep(.48,.82,.28*salt+.46*sand+.26*seal);
 let grains=select(vec2f(.013,.014),vec2f(.004,.0045),update.z==1);
 bed[j]+=mix((seal-.53)*.003,dot(vec2f(sand-.52,salt-.51),grains)*(1.-.58*load+.52*heave)-.0007*load*treadBar,loose);
}
@compute @workgroup_size(16,8) fn horizon(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let x=i32(id.x);let y=row(id.y);
 let mid=elev(x,y);
 let l=elev(x-1,y);let r=elev(x+1,y);let f=elev(x,y+1);let b=elev(x,y-1);
 let slope=vec2f((l-r)*40.*f32(across()),(b-f)*24.*f32(alongRoad()));
 let n1=max(0.,(r+l+f+b)*.25-mid);
 let n2=max(0.,(elev(x-10*across(),y)+elev(x+10*across(),y)+elev(x,y-6*alongRoad())+elev(x,y+6*alongRoad()))*.25-mid);
 let occlusion=select(vec2f(25.,10.5),vec2f(54.,30.),update.z==1);
 let ao=clamp(exp(-dot(vec2f(n1,n2),occlusion)),.31,1.);
 textureStore(outCache,vec2i(x,y&(4096*alongRoad()-1)),vec4f(slope,ao,mid));
}`;
async function makeRelief(device,inputs,cache){
 const u=GPUBufferUsage;
 let heights,level=1,sx=1,sy=1;
 const module=device.createShaderModule({code:reliefCode});
 const pipelines=await Promise.all(['formation','compaction','mineral','horizon'].map(entryPoint=>
   device.createComputePipelineAsync({label:'Road / '+entryPoint,layout:'auto',compute:{module,entryPoint}})));
 const params=Array.from({length:3},()=>device.createBuffer({size:16,usage:u.UNIFORM|u.COPY_DST}));
 let oldStart,oldLayer,jobs;
 function link(view,quality){
  level=quality;sx=quality>=2?2:1;sy=quality===3?2:1;
  oldStart=oldLayer=undefined;
  heights?.destroy();
  heights=device.createBuffer({size:sx*sy*1024*4096*4,usage:u.STORAGE});
  jobs=params.map(param=>{
  const resources=[{buffer:param},inputs[1],inputs[2],inputs[4],inputs[5],inputs[14],{buffer:heights},view];
  const groups=[[0,1,2,3,5,6],[0,2,4,6],[0,1,2,3,4,5,6],[0,6,7]].map((a,i)=>
   device.createBindGroup({layout:pipelines[i].getBindGroupLayout(0),entries:a.map(binding=>({binding,resource:resources[binding]}))}));
  return {param,groups}
  })
 }
 link(cache,1);
 const refresh=(enc,s,gravel,low,high)=>{
  const base=(Math.floor(s*48/32)*32-1728)*sy,stop=base+4096*sy,layer=+gravel;
  const work=[];
  if(layer!==oldLayer||Math.abs(base-oldStart)>3960*sy)work.push([base,stop]);
  else{
   if(base>oldStart)work.push([oldStart+(4096-9)*sy,stop]);
   if(base<oldStart)work.push([base,oldStart+9*sy]);
   // Eight relief rows of cubic support plus six sampled by horizon.
   if(gravel&&low<=high)work.push([((low-preGrid)*4-14)*sy,((high-preGrid)*4+15)*sy])
  }
  oldStart=base;oldLayer=layer;
  let count=0;
  for(const [a,b] of work){
   const first=Math.max(a,base),length=Math.min(b,stop)-first;
   if(length<=0)continue;
   const {param,groups}=jobs[count++];
   device.queue.writeBuffer(param,0,new Int32Array([first,length,layer,level]));
   for(let i=0;i<4;i++){
    const pass=enc.beginComputePass({label:pipelines[i].label});
    pass.setPipeline(pipelines[i]);pass.setBindGroup(0,groups[i]);
    pass.dispatchWorkgroups(64*sx,Math.ceil(length/8));pass.end()
   }
  }
  return count*4
 };
 refresh.link=link;return refresh
}
