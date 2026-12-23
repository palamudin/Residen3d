// Exercise the history transform, clipping state and resource lifetime with
// the renderer’s own perspective projection. No adapter or npm install needed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const from=name=>fs.readFileSync(__dirname+'/source/'+name,'utf8');
const {lens,makeBounce,bounceCamera}=new Function('GPUBufferUsage','GPUTextureUsage',
 from('renderer.js').split('const crashViews')[0]+'\n'+from('bounce.js')+
 ';return {lens,makeBounce,bounceCamera}')({UNIFORM:1,COPY_DST:2},{RENDER_ATTACHMENT:1,TEXTURE_BINDING:2});
const camera=bounceCamera();
const frame=new Float32Array(168),cam={mode:0,light:0};
function view(x,y,z,angle=0){
 const aim=[Math.sin(angle),0,-Math.cos(angle)],right=[Math.cos(angle),0,Math.sin(angle)],up=[0,1,0];
 frame.set(lens([x,y,z],aim,right,up,1.125,2));
 frame.set([x,y,z,frame[35]+1/120,...aim,.5,...right,16/9,...up,0],32)
}
view(-1000,3360,8698,Math.PI/4);
assert.equal(camera.step(frame,cam)[12],0);
const vp=frame.slice(0,16);
view(-999.75,3360,8697.5,Math.PI/4-.03);
const packet=camera.step(frame,cam);
assert(packet[12]>.8);
for(const [x,y,z] of [[1.2,1.7,-3],[5,1,-50],[-3,.6,-17]]){
 const p=[x+frame[32],y+frame[33],z+frame[34],1];
 for(const [i,r] of [[0,0],[4,1],[8,3]]){
  const clipped=packet[i]*x+packet[i+1]*y+packet[i+2]*z+packet[i+3];
  const expected=p.reduce((sum,a,j)=>sum+vp[4*j+r]*a,0);
  assert(Math.abs(clipped-expected)<.001)
 }
}
for(const cut of [
 ()=>cam.rear=true,()=>cam.rear=false,()=>cam.mode=7,()=>cam.light=2,
 ()=>frame[47]=1,()=>frame[110]=0.5,()=>frame[39]=.68,()=>frame[35]+=.5,
 ()=>frame[35]=0,()=>frame[32]+=5,()=>frame[36]*=-1,
 ()=>cam.inspect=true,()=>cam.section=1,()=>frame[155]=1,()=>frame[160]=1,
 ()=>frame[161]=1,()=>frame[161]=0,()=>frame[162]=1,()=>frame[163]=1,()=>frame[164]=1,
 ()=>frame[164]=0,()=>camera.reset()
]){
 cut();assert.equal(camera.step(frame,cam)[12],0);assert(camera.step(frame,cam)[12]>0)
}
async function lifecycle(){
 let created=0,destroyed=0,draws=0,lastRead,lastWrite,stage,trust,dimensions,firstReturn;
 const bindings={1:{},6:{},8:{},9:{},12:{}};
 const device={
  createBuffer:()=>({}),
  createRenderPipelineAsync:async()=>({getBindGroupLayout(){}}),
  createTexture:({size})=>{dimensions=size;created++;return {createView:()=>({}),destroy(){destroyed++}}},
  createBindGroup:({entries})=>Object.fromEntries(entries.map(e=>[e.binding,e.resource])),
  queue:{writeBuffer(buf,off,packet){trust=packet[12]}}
 };
 const enc={beginRenderPass({colorAttachments,timestampWrites,label}){
  lastWrite=colorAttachments[0].view;stage=timestampWrites;
  assert.equal(stage,'bounce');
  return {setPipeline(){},setBindGroup(_,g){
   if(label==='Diffuse first return'){
    assert.equal(g[8],bindings[8]);assert.equal(g[9],bindings[9]);
    assert.equal(g[40],undefined);assert.equal(g[43],undefined);
    firstReturn=lastWrite;return
   }
   lastRead=g[40];
   assert.equal(g[43],firstReturn??bindings[8]);assert.notEqual(g[43],lastWrite);
   firstReturn=null;
   for(const i of [1,6,8,9,12])assert.equal(g[i],bindings[i])
  },draw(n){assert.equal(n,3);draws++},end(){}}
 }};
 const finish=()=>({link(){this.target=bindings[40]}});
 const a=finish(),b=finish(),pass=await makeBounce(device,{},bindings);
 const draw=()=>pass.render(enc,frame,cam,{stamp:x=>x});
 pass.resize(2560,1295,a,b);
 assert.equal(draw(),a);assert.equal(created+draws,0);
 frame[148]=1;
 assert.equal(draw(),a);assert.equal(trust,0);assert.equal(lastWrite,a.target);
 assert.equal(lastRead,b.target);assert.equal(stage,'bounce');assert.notEqual(lastWrite,lastRead);
 assert.deepEqual(dimensions,[640,324]);
 for(let k=0;k<60;k++){
  const history=lastWrite;
  assert.equal(draw().target,lastWrite);
  assert.equal(lastRead,history);assert.notEqual(lastRead,lastWrite);assert(trust>.8)
 }
 assert.equal(created,2);
 bindings[6]={};draw();assert.equal(trust,0);
 bindings[8]={};bindings[9]={};pass.resize(2560,1296,a,b);draw();assert.equal(trust,0);
 assert.equal(created,2);
 pass.resize(1280,720,a,b);draw();assert.equal(created,4);assert.equal(destroyed,2);
 assert.deepEqual(dimensions,[320,180]);
 frame[161]=1;draw();assert.equal(trust,0);assert.equal(created,6);assert.equal(destroyed,4);
 assert.deepEqual(dimensions,[640,360]);
 const old=lastWrite;
 draw();assert.equal(old,lastRead);assert.notEqual(lastWrite,lastRead);assert(trust>.8);
 bindings[12]={};draw();assert.equal(trust,0);assert.equal(created,6);
 pass.resize(1281,721,a,b);draw();assert.equal(trust,0);
 assert.deepEqual(dimensions,[641,361]);
 pass.resize(1282,722,a,b);draw();assert.equal(trust,0);assert.equal(created,8);
 frame[161]=0;draw();assert.equal(trust,0);assert.equal(created,10);
 assert.deepEqual(dimensions,[321,181]);
 frame[161]=1;
 frame[148]=0;const count=draws;
 assert.equal(draw().target,bindings[8]);assert.equal(draws,count);assert.equal(created,destroyed);
 frame[148]=1;draw();assert.equal(trust,0);assert.equal(draws,count+1);
 assert.deepEqual(dimensions,[641,361]);
 const baseline=created;
 frame[164]=1;draw();assert.equal(trust,0);assert.equal(draws,count+3);
 assert.equal(created,baseline+1);assert.equal(created-destroyed,3);
 draw();assert(trust>.8);assert.equal(draws,count+5);
 bindings[12]={};draw();assert.equal(trust,0);assert.equal(created,baseline+1);
 frame[164]=0;draw();assert.equal(draws,count+8);assert.equal(trust,0);
 assert.equal(created-destroyed,2);
 frame[164]=1;frame[161]=0;draw();assert.equal(draws,count+9);
 assert.equal(created-destroyed,2);assert.deepEqual(dimensions,[321,181]);
 frame[148]=0;draw();assert.equal(created,destroyed);
 console.log('Diffuse history reprojection, camera cuts, cloud rebinds, Apex, texture reuse and resizes passed.')
}
lifecycle().catch(e=>{console.error(e);process.exitCode=1})
