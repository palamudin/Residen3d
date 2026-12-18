// Compile a world-facing camera/coverage seam around the pinned MIT Mud source.
// The author's standalone .cu and browser host are never edited.
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const hashes={
  main:'1d39d2e09518f5cf8917da808af6b11c11a8c7920d6947cb57db45fc26890d7a',
  cuda:'051dec6d113e02c1b7c18263363cf3ec1ef252e2fcf3933cdc9354f8d1f80b8d'
}
const sha=content=>createHash('sha256').update(content).digest('hex')
function between(input,start,end){
  if(input.split(start).length!==2)throw Error('Pinned Mud start anchor changed: '+start)
  const from=input.indexOf(start),to=input.indexOf(end,from+start.length)
  if(to<0)throw Error('Pinned Mud end anchor changed: '+end)
  return input.slice(from,to)
}
function replace(input,a,b){
  if(input.split(a).length!==2)throw Error('Pinned Mud insertion anchor changed: '+a)
  return input.replace(a,b)
}
export function adaptMudCuda(source){
  source=source.replace(/\r\n/g,'\n')
  if(sha(source)!==hashes.cuda)throw Error('Pinned Mud CUDA content changed')
  // Initialize the author display ray with a Ridge inverse projection. Preserve
  // the entire bounded slab solve, every material sample, and the final output.
  const a=between(source,'  float sx = ((float)(i % width)','  float3 col = make_float3(0.012f')
  let output=replace(source,a,`  float x = ((float)(i % width) + 0.5f) / (float)width * 2.0f - 1.0f;
  float y = 1.0f - ((float)(i / width) + 0.5f) / (float)rows * 2.0f;
  float4 r0 = rayFrame[0], r1 = rayFrame[1], r2 = rayFrame[2], r3 = rayFrame[3];
  float4 eye = rayFrame[4];
  float qw = r0.w*x+r1.w*y+r2.w+r3.w;
  float3 ro = make_float3(eye.x,eye.y,eye.z);
  float3 rd = norm(make_float3(
    (r0.x*x+r1.x*y+r2.x+r3.x)/qw,
    (r0.y*x+r1.y*y+r2.y+r3.y)/qw,
    (r0.z*x+r1.z*y+r2.z+r3.z)/qw));
`)
  output=replace(output,'unsigned int *pixels, int textureSize, int chainLength, int detailN, int n, int width,\n                       int rows, float yaw, float pitch, float distance,','unsigned int *pixels, float *hitDepth, const float4 *rayFrame,\n                       int textureSize, int chainLength, int detailN, int n, int width, int rows,')
  output=replace(output,'float footprint=t*1.25f/(float)rows','float footprint=t*eye.w/(float)rows')
  // Original stage floor is not part of Ridge. Preserve the author's exact
  // screen-space shading of mud, concrete and riders; suppress only no-hit rays.
  const floor=between(output,'  } else {\n    float tt = (-0.23f - ro.y) / rd.y;','  if (diagnostic == 0)')
  output=replace(output,floor,`  } else {
    hitDepth[i] = 100000.0f;
    pixels[i] = 0u;
    return;
  }
  hitDepth[i] = t;
`)
  return output
}
export function liftMudHost(source){
  source=source.replace(/\r\n/g,'\n')
  if(sha(source)!==hashes.main)throw Error('Pinned Mud host changed')
  const state=between(source,'const state = {','const camera = ')
  const alloc=between(source,'  a = rt.createBuffer(n * n * 16);','  pixels = rt.createBuffer(canvas.width')
  const solve=between(source,'function dispatch(batch, name, buffers, scalars, count = n * n)','async function frame(now)')
  return {state,alloc,solve}
}
export async function prepareMudWorld(vendor,target){
  const at=p=>path.join(vendor,p)
  const {compile,serializableArtifact}=await import(pathToFileURL(at('vendor/cuda-webshader/compiler/compiler.js')))
  const {KERNELS}=await import(pathToFileURL(at('src/kernels.js')))
  const clean=p=>readFile(at(p),'utf8').then(s=>s.replaceAll('\r\n','\n'))
  const original=await clean('src/mud.cu')
  const host=liftMudHost(await clean('src/main.js'))
  const world=serializableArtifact(compile(adaptMudCuda(original),{entry:'render',workgroupSize:[128,1,1]}))
  const originalKernels={}
  for(const entry of KERNELS){
    if(entry==='render')continue
    originalKernels[entry]=JSON.parse(await readFile(at('generated/'+entry+'.json'),'utf8'))
    const compiled=serializableArtifact(compile(original,{entry,workgroupSize:[128,1,1]}))
    if(JSON.stringify(compiled)!==JSON.stringify(originalKernels[entry]))throw Error('Pinned Mud kernel failed source check: '+entry)
  }
  await writeFile(path.join(target,'mud-kernels.generated.json'),JSON.stringify({...originalKernels,render:world}))
  // Emit the exact author source slices as an ES module, never eval at runtime.
  // Structural host changes are the lifecycle, deterministic ticks and view/depth.
  await writeFile(path.join(target,'mud-host.generated.mjs'), `
import {GpuRuntime} from '../vendor/mud/vendor/cuda-webshader/runtime/runtime.js';
import artifacts from './mud-kernels.generated.json';
export async function openMud(device){
const n=512,detailN=1024,textureSize=4096,chainLength=(textureSize*textureSize*4-1)/3;
${host.state}
const diag={simulationSteps:0};
const bindings=new Map();
const rt=await GpuRuntime.create({device,uniformCapacity:262144,onError:error=>{failure=error}});
let failure;
const kernels={};
try {
for(const [name,artifact] of Object.entries(artifacts))kernels[name]=await rt.kernel(artifact);
let a,b,flux,solidFlux,structure,structureScratch,mixture,mixtureScratch,residue,objects,objectScratch,
material,materialScratch,textureMap,drive,colours,coloursScratch,coordinates,coordinatesScratch,swipes,swipesScratch,
selected=0,held=0,targetX=0,targetZ=0,brush=0,bx=0,bz=0,brushVX=0,brushVZ=0,demo=true,
simTime=0,accumulator=0,resetPending=false,regeneratePending=false;
${host.alloc}
${host.solve}
let width=0,rows=0,pixels,hitDepth;
const rayFrame=rt.createBuffer(80,{label:'Shared Ridge Mud inverse camera'});
const camera=new Float32Array(20);
let tick=0;
reset();generateTexture();await rt.idle();
if(failure)throw failure;
return {
  resize(w,h){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)throw Error('Invalid Mud view');
    if(width===w&&rows===h)return;
    if(pixels){rt.destroyBuffer(pixels);rt.destroyBuffer(hitDepth);bindings.clear();}
    width=w;rows=h;
    pixels=rt.createBuffer(w*h*4,{label:'Original Mud packed RGB'});
    hitDepth=rt.createBuffer(w*h*4,{label:'Mud camera-ray depth'});
  },
  advance(next){
    if(failure)throw failure;
    if(!Number.isInteger(next)||next<0)throw Error('Invalid Mud tick');
    if(next===tick)return;
    if(next<tick){reset();tick=0;}
    // At 60 route poses per second the original 120 Hz model advances two base
    // steps per pose. Preserve the author's four substeps during demo motion
    // and one unchanged fine material advection after the paired body steps.
    while(tick<next){
      const batch=rt.batch();
      step(batch,1/120);step(batch,1/120);surfaceStep(batch,1/60);
      batch.submit();tick++;
    }
  },
  render(frame,anchor){
    if(failure)throw failure;
    if(!pixels||!hitDepth)throw Error('Mud targets not allocated');
    camera.set(frame.subarray(16,32));
    camera.set([frame[32]-anchor[0],frame[33]-anchor[1],frame[34]-anchor[2],2/frame[39]],16);
    rt.write(rayFrame,camera);
    const batch=rt.batch();
    dispatch(batch,'render',{field:a,materialMap:material,objects,textureMap,pixels,mixture,residue,colours,coordinates,swipes,hitDepth,rayFrame},
      {n,textureSize,chainLength,detailN,width,rows,textureScale:state.textureScale,bump:state.bump,wetness:state.wetness,view:state.view,selected,time:simTime},width*rows);
    batch.submit();
    return {color:pixels.gpuBuffer,depth:hitDepth.gpuBuffer};
  },
  dispose(){rt.dispose();},
  get tick(){return tick;},
};
} catch(error){rt.dispose(); throw error;}
}
`)
  return {sourceSha256:sha(original),worldShaderSha256:sha(world.wgsl),unalteredKernelCount:KERNELS.length-1,renderBindingCount:world.metadata.bindings.length}
}
