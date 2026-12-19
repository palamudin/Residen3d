import fs from 'node:fs';
import {device} from './open.mjs';
const read=f=>fs.readFileSync('src/'+f,'utf8');
const {eventEngine,makeMesh,makeCells,newExperiment,meshGPU}=new Function(['core','cells','events','resident','mesh'].map(k=>read(k+'.js')).join('\n')+';return {eventEngine,makeMesh,makeCells,newExperiment,meshGPU}')();
const code=read('mechanics.wgsl');
const diagnostics=await device.createShaderModule({code}).getCompilationInfo();
for(const m of diagnostics.messages)console.log(m.lineNum,m.message,code.split('\n')[m.lineNum-1]);
if(diagnostics.messages.some(m=>m.type==='error'))process.exit(2);
const core=eventEngine(fs.readFileSync('src/mechanics.wasm'));
const format='rgba8unorm',w=640,h=456;
const gpu=await meshGPU(device,format,code,core);
const out=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const data=device.createBuffer({size:w*h*4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
for(let j of [0,1,2,3,4,5]){
 const c=newExperiment(j),model=makeCells(c.form,c.mat,c.seed,c.air),geo=makeMesh(core,model);
 core.init(model);for(let i=0;i<100;i++)core.tick(c);
 for(const mode of [0,1,2,3,4]){
 const cam=geo.reset();cam.mode=mode;cam.section=mode%2;cam.hide=+(mode===4);
 geo.setup(cam,w,h,core.report[15]);core.wasm.paint(geo.count);
 gpu.draw(out.createView(),w,h,geo,1);
 let enc=device.createCommandEncoder();enc.copyTextureToBuffer({texture:out},{buffer:data,bytesPerRow:w*4},[w,h]);device.queue.submit([enc.finish()]);
 await data.mapAsync(GPUMapMode.READ);const rgb=new Uint8Array(data.getMappedRange()),cpu=new Uint8Array(core.heap,core.wasm.image_ptr(),4*w*h);
 let error=0;for(let i=0;i<rgb.length;i++)error+=Math.abs(rgb[i]-cpu[i]);
 const mae=error/(3*w*h);
 console.log(c.name,mode,geo.count/3,'triangles, RGB MAE',mae.toFixed(3));
 if(mae>5)process.exitCode=1;
 if(process.argv.includes('--images')&&mode===0)fs.writeFileSync('studio-check/gpu'+j+'.rgba',rgb);
 data.unmap()
 }
}
gpu.dispose();out.destroy();data.destroy();device.destroy()
