// Clearwater MIT (Aurélien / Lumaris). Compile untouched author spectrum,
// FFT, displacement, foam and caustics stages on the original CUDA compiler.
// The only CUDA seam connects the caustic light to the shared Tarmac sun.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
const pin='b90e33920710dee66eeab235932b9d413d3546d0c1615b6e19134f85d0435b7c'
const sum=x=>createHash('sha256').update(x).digest('hex')
export const oceanKernels=Object.freeze(['seed_spectrum','spectrum_rows','spectrum_norm','weather_update','evolve_spectrum',
  'chop_spectrum','fft_pass','resolve_surface','chop_surface','ocean_foam','clear_caustics','trace_caustics','filter_caustics'])
export function connectCausticLight(cuda){
  const source=cuda.replace(/\r\n/g,'\n')
  if(sum(source)!==pin)throw Error('Pinned Clearwater CUDA source changed')
  const header='__global__ void trace_caustics(const float4 *surface, unsigned *photons,'
  const a=source.indexOf(header),b=source.indexOf('__global__ void filter_caustics',a)
  if(a<0||b<=a||source.split(header).length!==2)throw Error('Pinned Clearwater caustics entry moved')
  let body=source.slice(a,b)
  for(const [before,after] of [
    ['float depth) {','float depth,float lightX,float lightY,float lightZ) {'],
    ['sun = v3(.08959f, .51504f, -.85247f);','sun = v3(lightX,lightY,lightZ);']
  ]){
    if(body.split(before).length!==2)throw Error('Pinned caustic-light seam changed')
    body=body.replace(before,after)
  }
  return source.slice(0,a)+body+source.slice(b)
}
export async function bakeOceanKernels(upstream,target){
  const {compile,serializableArtifact}=await import(pathToFileURL(join(upstream,'vendor/cuda-webshader/compiler/compiler.js')))
  const raw=(await readFile(join(upstream,'src/clearwater.cu'),'utf8')).replace(/\r\n/g,'\n'),adapt=connectCausticLight(raw)
  const compiled={},result=[]
  for(const entry of oceanKernels){
    const workgroupSize=['spectrum_rows','spectrum_norm'].includes(entry)?[64,1,1]:[8,8,1]
    const a=serializableArtifact(compile(raw,{entry,workgroupSize})),b=serializableArtifact(compile(adapt,{entry,workgroupSize}))
    const exact=JSON.stringify(a)===JSON.stringify(b)
    if(entry==='trace_caustics'?exact:!exact)throw Error('Unrelated Clearwater kernel changed: '+entry)
    compiled[entry]=b
    result.push({entry,exact,sha256:sum(JSON.stringify(b)),bindings:b.metadata.bindings.length})
  }
  const receipt={pin:'3bfdafc15ccc47ab664b67d14ebabb4e04ba8a07',cudaSha256:sum(raw),
    exact:result.filter(item=>item.exact).length,entries:result,sceneRuns:false}
  if(target)await writeFile(target,JSON.stringify(compiled))
  return receipt
}
