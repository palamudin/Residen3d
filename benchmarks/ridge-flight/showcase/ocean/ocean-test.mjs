import assert from 'node:assert/strict'
import test from 'node:test'
import {initializeOpenOcean} from './fft-driver.mjs'
import {withOpenOcean} from './weather-adapter.mjs'
import {cloudSun} from '../cloud-field.mjs'
import {readFileSync} from 'node:fs'

const keys={
  seed_spectrum:['seed'],spectrum_rows:['seed','rows'],spectrum_norm:['rows','scales'],weather_update:['weather'],
  evolve_spectrum:['seed','scales','output','weather','spectralEnergy'],chop_spectrum:['input','output'],fft_pass:['input','output'],
  resolve_surface:['input','surface'],chop_surface:['input','displacement','surface'],ocean_foam:['surface','displacement','previous','next','weather'],
  clear_caustics:['photons'],trace_caustics:['surface','photons'],filter_caustics:['photons','caustics']
}
function fake(){
  let id=0
  const log=[],writes=[]
  const buffer=data=>({id:++id,gpuBuffer:{size:typeof data==='number'?data:data.byteLength},destroy(){}})
  const device={createBuffer:desc=>buffer(desc.size),queue:{writeBuffer:(_,off,a)=>writes.push([off,...a])}}
  const runtime={createBuffer:buffer,async kernel(a){
    return {artifact:a,bind(resources,input){
      return {name:a.name,resources,input,setScalars(other){this.input=other}}
    }}
  },batch(){
    const all=[]
    return {dispatch(cmd,grid){
      all.push({entry:cmd.name,values:{...cmd.input},grid,ids:Object.values(cmd.resources).map(b=>b.id)})
    },submit(){log.push(all)}}
  },idle:async()=>{},dispose(){}}
  const artifacts=Object.fromEntries(Object.entries(keys).map(([name,binds])=>[name,{name,metadata:{bindings:binds.map(name=>({name}))}}]))
  return {log,writes,device,maker:()=>runtime,artifacts}
}
test('the authored three-cascade FFT, full foam ping-pong and caustics share an exact bounded replay clock',async()=>{
  globalThis.GPUBufferUsage={UNIFORM:1,COPY_DST:2}
  const f=fake()
  const ocean=await initializeOpenOcean(f.device,1,f.artifacts,f.maker)
  const tick0=await ocean.advance(0,130,-50)
  assert.deepEqual(tick0.cascades,[4.6,37,293])
  assert.equal(tick0.foamBuffer,1);assert.equal(tick0.prepared,1)
  const steady=await ocean.advance(0,130.4,-51)
  assert.equal(steady.prepared,0)
  assert.equal(f.log.length,3)
  assert.equal(f.log[1].filter(c=>c.entry==='fft_pass').length,32)
  assert.ok(f.log[1].filter(c=>c.entry==='fft_pass').every(c=>c.grid.join(',')==='32,32,3'))
  const currentSun=f.log[2].find(c=>c.entry==='trace_caustics').values
  assert.deepEqual([currentSun.lightX,currentSun.lightY,currentSun.lightZ],cloudSun())
  const progress=[]
  const moved=await ocean.advance(16,130,-50,{progress:text=>progress.push(text)})
  assert.equal(moved.tick,16);assert.equal(moved.prepared,16)
  assert.ok(progress.length>=2)
  const stepOutputs=f.log.filter(b=>b.some(v=>v.entry==='ocean_foam')).map(b=>b.find(v=>v.entry==='ocean_foam').ids.slice(2,4))
  for(let i=1;i<stepOutputs.length;i++)assert.deepEqual(stepOutputs[i],[...stepOutputs[i-1]].reverse())
  assert.equal(f.log[1].find(c=>c.entry==='resolve_surface').grid[2],3)
  await assert.rejects(ocean.advance(12,130,-50),/Restart/)
  ocean.release()
})
test('world optical integration has one sea path and uses shared HDR sources, no independent shoreline solver',()=>{
  const raw=readFileSync(new URL('../weather.wgsl',import.meta.url),'utf8')
  const mapped=withOpenOcean(raw)
  assert.match(mapped,/waterT=heightSolve\(frame.eye,ray,flat\)/)
  assert.match(mapped,/refract\(ray,n,1.\/1.3335\)/)
  assert.match(mapped,/textureLoad\(surface,ij,i\)/)
  assert.match(mapped,/waveAt\(bottom.xz\*512.\/4.6,512,0u,2u\)/)
  assert.doesNotMatch(mapped,/let w=textureSampleLevel\(turbulence/)
  assert.equal(mapped.split('fn aerial(').length,2)
  assert.throws(()=>withOpenOcean(mapped),/source seam missing/)
})
