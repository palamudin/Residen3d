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
fn index(x:i32,y:i32)->u32{return u32((y&4095)*1024+clamp(x,0,1023));}
fn uv(id:vec3u)->vec2f{return vec2f((f32(id.x)-512.)*.0125,f32(row(id.y))/48.);}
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
@compute @workgroup_size(16,8) fn compaction(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let t=uv(id);let j=address(id);
 let worn=cut(t);
 let l=cut(t-vec2f(.035,0));let r=cut(t+vec2f(.035,0));
 let crown=max(0.,max(l,r)-worn);
 bed[j]+=select(0.,-worn+.105*crown,update.z==1);
}
@compute @workgroup_size(16,8) fn mineral(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let t=uv(id);let j=address(id);
 let loose=max(f32(update.z),spillAt(t));
 let band=textureSampleLevel(material,repeatSam,fract(t*vec2f(.068,.032)),1,4.);
 let shift=.26*(band.gb-.5);
 let sand=textureSampleLevel(material,repeatSam,fract(t*.279+shift),1,1.85).r;
 let salt=textureSampleLevel(material,repeatSam,fract(t*.637+shift),1,2.15).r;
 let seal0=textureSampleLevel(material,repeatSam,fract(t*.425+shift),0,2.23).r;
 let seal1=textureSampleLevel(material,repeatSam,fract(vec2f(dot(t,vec2f(.357,.268)),dot(t,vec2f(-.268,.357)))-shift*.81),0,2.21).r;
 let seal=mix(seal0,seal1,smoothstep(.39,.64,band.a));
 let load=smoothstep(.0009,.008,cut(t)*f32(update.z));
 let treadBar=smoothstep(.48,.82,.28*salt+.46*sand+.26*seal);
 let grains=select(vec2f(.013,.014),vec2f(.004,.0045),update.z==1);
 bed[j]+=mix((seal-.53)*.003,dot(vec2f(sand-.52,salt-.51),grains)*(1.-.58*load)-.0007*load*treadBar,loose);
}
@compute @workgroup_size(16,8) fn horizon(@builtin(global_invocation_id) id:vec3u){
 if(i32(id.y)>=update.y){return;}
 let x=i32(id.x);let y=row(id.y);
 let mid=elev(x,y);
 let l=elev(x-1,y);let r=elev(x+1,y);let f=elev(x,y+1);let b=elev(x,y-1);
 let slope=vec2f((l-r)*40.,(b-f)*24.);
 let n1=max(0.,(r+l+f+b)*.25-mid);
 let n2=max(0.,(elev(x-10,y)+elev(x+10,y)+elev(x,y-6)+elev(x,y+6))*.25-mid);
 let ao=clamp(exp(-n1*25.-n2*10.5),.31,1.);
 textureStore(outCache,vec2i(x,y&4095),vec4f(slope,ao,mid));
}`;
async function makeRelief(device,inputs,cache){
 const u=GPUBufferUsage;
 const heights=device.createBuffer({size:1024*4096*4,usage:u.STORAGE});
 const module=device.createShaderModule({code:reliefCode});
 const pipelines=await Promise.all(['formation','compaction','mineral','horizon'].map(entryPoint=>
   device.createComputePipelineAsync({label:'Road / '+entryPoint,layout:'auto',compute:{module,entryPoint}})));
 const jobs=Array.from({length:3},()=>{
  const param=device.createBuffer({size:16,usage:u.UNIFORM|u.COPY_DST});
  const resources=[{buffer:param},inputs[1],inputs[2],inputs[4],inputs[5],inputs[14],{buffer:heights},cache];
  const groups=[[0,1,2,3,5,6],[0,2,4,6],[0,1,2,3,4,5,6],[0,6,7]].map((a,i)=>
   device.createBindGroup({layout:pipelines[i].getBindGroupLayout(0),entries:a.map(binding=>({binding,resource:resources[binding]}))}));
  return {param,groups}
 });
 let oldStart,oldLayer;
 return (enc,s,gravel,low,high)=>{
  const base=Math.floor(s*48/32)*32-1728,stop=base+4096,layer=+gravel;
  const work=[];
  if(layer!==oldLayer||Math.abs(base-oldStart)>3960)work.push([base,stop]);
  else{
   if(base>oldStart)work.push([oldStart+4096-9,stop]);
   if(base<oldStart)work.push([base,oldStart+9]);
   if(gravel&&low<=high)work.push([(low-preGrid)*4-9,(high-preGrid)*4+10])
  }
  oldStart=base;oldLayer=layer;
  let count=0;
  for(const [a,b] of work){
   const first=Math.max(a,base),length=Math.min(b,stop)-first;
   if(length<=0)continue;
   const {param,groups}=jobs[count++];
   device.queue.writeBuffer(param,0,new Int32Array([first,length,layer,0]));
   for(let i=0;i<4;i++){
    const pass=enc.beginComputePass({label:pipelines[i].label});
    pass.setPipeline(pipelines[i]);pass.setBindGroup(0,groups[i]);
    pass.dispatchWorkgroups(64,Math.ceil(length/8));pass.end()
   }
  }
  return count*4
 }
}
