import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {readFile} from 'node:fs/promises'
import {sunFrames,shadowProject,SHADOW} from './sun-frame.mjs'
import {GI_AXIS} from './transport.mjs'
import {cellCasts,visibleCellIds} from '../cells.mjs'
const old=new Float32Array(40).fill(.5)
const approx=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)

test('near/far stable projections see offscreen casters on the same world sunlight ray',()=>{
  const p=[123.4,157.8,-54.1],ground=()=>45,shadow=sunFrames(p,old,ground)
  assert.deepEqual(shadow.camera,p)
  assert.equal(shadow.frames.length,2)
  for(const [i,{light,frame}] of shadow.frames.entries()){
    assert.equal(frame[35],old[35])
    const surface=[p[0],45,p[2]]
    const one=shadowProject(light,surface)
    assert.ok(Math.abs(one[0])<1/SHADOW.resolution&&Math.abs(one[1])<1/SHADOW.resolution)
    const cast=surface.map((x,k)=>x+GI_AXIS[k]*22)
    const two=shadowProject(light,cast)
    approx(one[0],two[0]);approx(one[1],two[1])
    approx(one[2]-two[2],22/SHADOW.depth[i])
    assert.ok(two[2]>0&&one[2]<1)
    assert.ok(cellCasts({x:0,z:-100,low:40,high:75},light))
    assert.ok(!cellCasts({x:9000,z:9500,low:0,high:110},light))
  }
  assert.ok(visibleCellIds(p[0],p[2],shadow.frames.map(v=>v.light)).size>0)
})
test('wind and receiver position are independent of sun-eye projection',()=>{
  const p=[293,26,277],a=sunFrames(p,old,()=>21),b=sunFrames([293,55,277],old,()=>21)
  assert.deepEqual(a.config,b.config)
  assert.deepEqual(a.frames,b.frames)
  assert.notDeepEqual(a.camera,b.camera)
  for(const v of a.frames)assert.ok(v.frame[33]>p[1]+7000)
  assert.throws(()=>sunFrames([Infinity,0,0],old,()=>0),/Malformed/)
})

test('paired sunlight is opt-in and changes only the spatial comparison kernel',async()=>{
  register('../../graph/wgsl-loader.mjs',import.meta.url)
  const {worldSunOptions,worldSunOptionsFor}=await import('./sun-gpu.mjs')
  const baseline=await readFile(new URL('./sun-sample.wgsl',import.meta.url),'utf8')
  const paired=worldSunOptionsFor(true)
  assert.equal(worldSunOptionsFor(),worldSunOptions)
  assert.equal(worldSunOptionsFor(false),worldSunOptions)
  assert.equal(worldSunOptions.source,baseline)
  assert.deepEqual({...paired,source:baseline},worldSunOptions)
  assert.ok(paired.source.startsWith(baseline.slice(0,baseline.indexOf('  var open='))))
  assert.ok(paired.source.endsWith(baseline.slice(baseline.indexOf('  return vec2f(open/9.'))))
  assert.equal(paired.source.match(/textureSampleCompareLevel\(/g).length,4)
  assert.doesNotMatch(paired.source,/for\s*\(/)
  // Pairing relies on hardware filtering the comparison results.
  const adapter=await readFile(new URL('../../graph/gpu-transform.mjs',import.meta.url),'utf8')
  assert.match(adapter,/compare:'less-equal',minFilter:'linear',magFilter:'linear'/)
})

// Ideal linear interpolation of *comparison results*. A physical device
// may quantize interpolation weights, so this checks the math in isolation.
const texel=1/SHADOW.resolution
function bilinear(visible,u,v){
  const x=u/texel-.5,y=v/texel-.5,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  return (visible(i,j)*(1-a)+visible(i+1,j)*a)*(1-b)+
    (visible(i,j+1)*(1-a)+visible(i+1,j+1)*a)*b
}
function referencePCF(visible,u,v){
  let sum=0
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)sum+=bilinear(visible,u+x*texel,v+y*texel)
  return sum/9
}
function pairAxis(uv){
  const grid=uv/texel-.5,cell=Math.floor(grid),phase=grid-cell,a=2-phase,b=1+phase
  return {lo:(cell-.5+1/a)*texel,hi:(cell+2.5-1/b)*texel,a,b}
}
function pairedPCF(visible,u,v){
  const x=pairAxis(u),y=pairAxis(v)
  const row=v=>bilinear(visible,x.lo,v)*x.a+bilinear(visible,x.hi,v)*x.b
  return (row(y.lo)*y.a+row(y.hi)*y.b)/9
}
test('all 16 independent visibility weights match across horizontal and vertical texel phases',()=>{
  // Varying one lit texel at a time spans every blocker pattern in the footprint.
  for(let j=-1;j<=2;j++)for(let i=-1;i<=2;i++){
    const lit=(x,y)=>Number(x===8+i&&y===2039+j)
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const u=(8.5+x/32)*texel,v=(2039.5+y/32)*texel
      approx(pairedPCF(lit,u,v),referencePCF(lit,u,v),1e-12)
    }
  }
})
test('paired filter preserves shadow edge coverage through texel crossings',()=>{
  const edge=(x,y)=>Number(x>=1024)
  let last=0
  for(let k=-240;k<=240;k++){
    const u=(1024+k/100)*texel,v=.371
    const open=pairedPCF(edge,u,v)
    approx(open,referencePCF(edge,u,v),1e-12)
    approx(open,Math.max(0,Math.min(1,.5+k/300)),1e-12)
    assert.ok(open>=last-1e-12)
    last=open
  }
})
