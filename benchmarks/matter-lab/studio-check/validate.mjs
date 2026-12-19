import {device,api} from './open.mjs';
import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');
const coreSource=['src/resident.js','src/rig.js','src/gpu.js'].map(read).join('\n');
const {core,makeGPU,rigs,baseBytes,filmBytes,refresh}=new Function('binary',coreSource+';return {core:createCore(binary),makeGPU,rigs,baseBytes,filmBytes,refresh:cachedGraph()}')(fs.readFileSync('src/studio.wasm'));
const w=512,h=360, format='rgba8unorm';
const tex=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const rb=device.createBuffer({size:w*h*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
let bad=0;
for(let mat of [0,3]){
 let serial=0;
 const source={...core,get filmSerial(){return serial}};
 const gpu=await makeGPU(device,source,format,read('src/studio.wgsl'));
 new Uint8Array(core.heap,core.body,baseBytes).set(fs.readFileSync('studio-check/data'+mat));
 new Uint8Array(core.heap,core.waterAddr,filmBytes).set(fs.readFileSync('studio-check/hot'+mat));
 const cam={angle:.635,el:.657,flat:false,repeat:false,channel:0};
 const cache=new Function(coreSource+';return cachedGraph()')();
 for(let j=0;j<(mat===3?9:6);j++){
   if(j===1)cam.angle=.13;
   if(j===2)cam.channel=11;
   if(j===3){cam.angle=-.33;cam.channel=0}
   if(j===4){cam.flat=true;cam.channel=0;cam.repeat=true}
   if(j===5)cam.channel=3;
   if(j>=6){
     cam.flat=false;cam.channel=0;serial++;
     new Uint8Array(core.heap,core.waterAddr,filmBytes).set(fs.readFileSync('studio-check/film'+(j-6)));
   }
   core.packetFor(cam,rigs[j<3?0:1],w,h,258,256,155,mat===3);
   const update=cache(source);
   if(update)core.wasm.calculate(2);
   core.wasm.render(w,h,1);
   const st=gpu.draw(tex.createView(),w,h);
   const enc=device.createCommandEncoder();enc.copyTextureToBuffer({texture:tex},{buffer:rb,bytesPerRow:w*4},[w,h]);device.queue.submit([enc.finish()]);
   await rb.mapAsync(GPUMapMode.READ);
   const data=new Uint8Array(rb.getMappedRange()),cpu=new Uint8Array(core.heap,core.out,data.length);
   let sum=0,over=0;
   for(let i=0;i<data.length;i++){let d=Math.abs(data[i]-cpu[i]);sum+=d;if(d>=4)over++}
   const mae=sum/(3*w*h);
   if(mae>0.05||st.update!==update||st.bytes!==(j===0?baseBytes+(mat===3?filmBytes:0)+256:j>=6?filmBytes+256:256))bad++;
   console.log('Material',mat,'case',j,'passes',st.passes,'bytes',st.bytes,'rgb mae',mae.toFixed(4),'over3',over,'gpu ms',st.ms);
   rb.unmap();
 }
 gpu.dispose();
}
tex.destroy();rb.destroy();device.destroy();
process.exitCode=bad?1:0;
