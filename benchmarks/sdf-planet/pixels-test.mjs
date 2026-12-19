import {test} from 'node:test'
import assert from 'node:assert/strict'
import {RADIUS} from './camera.mjs'
import {usesCheckerboard,adaptiveAltitude} from './gpu.mjs'
import {workSize} from '../pixel-work/pipeline.mjs'

const limits={maxTextureDimension2D:8192,maxComputeWorkgroupsPerDimension:65535,
  maxStorageBufferBindingSize:128*1024*1024,maxBufferSize:256*1024*1024}

test('cover the all-edges case before allocation, including odd and thin targets',()=>{
  assert.deepEqual(workSize(1920,1080,limits),{width:1920,height:1080,stride:960,count:1036800,bytes:16588816})
  assert.equal(workSize(3840,2160,limits).count,4147200)
  assert.equal(workSize(7680,4320,limits),null)
  assert.equal(workSize(8193,1,limits),null)
  assert.equal(workSize(0,1,limits),null)
  assert.equal(workSize(1,1,limits).bytes,32)
  for(const [w,h] of [[17,33],[1023,1],[1,109],[256,2],[320,181]]){
    const {stride,count}=workSize(w,h,limits)
    assert.equal(count,Math.ceil(w/2)*h)
    const visited=new Uint8Array(w*h)
    for(let i=0;i<count;i++){
      const y=Math.floor(i/stride),x=2*(i%stride)
      for(const p of [x+(y&1),x+1-(y&1)])if(p<w)visited[p+y*w]++
    }
    assert.ok(visited.every(n=>n===1))
  }
})

test('the indirect dispatch ceiling and the extra counter word both constrain capacity',()=>{
  const one={...limits,maxComputeWorkgroupsPerDimension:2}
  assert.ok(workSize(32,16,one))
  assert.equal(workSize(34,16,one),null)
  assert.equal(workSize(1,17,one),null)
  const exact=4+4*128
  assert.ok(workSize(32,8,{...limits,maxStorageBufferBindingSize:exact}))
  for(const key of ['maxBufferSize','maxStorageBufferBindingSize'])
    assert.equal(workSize(32,8,{...limits,[key]:exact-1}),null)
})

test('adaptive sampling follows radial altitude, independent of map reuse and time',()=>{
  const active=(eye,pixels='adaptive',debug=0)=>usesCheckerboard({camera:{eye},pixels,debug})
  const h=adaptiveAltitude
  assert.equal(active([0,h-.001,0]),false)
  assert.equal(active([0,h,0]),true)
  assert.equal(active([RADIUS+h,-RADIUS,0]),true)
  assert.equal(active([0,-2*RADIUS-h,0]),true)
  assert.equal(active([0,0,0],'checker'),true)
  assert.equal(active([0,h,0],'full'),false)
  assert.equal(active([0,h,0],'invalid'),false)
  assert.equal(active([0,h,0],'adaptive',5),true)
  for(let debug=1;debug<=4;debug++)assert.equal(active([0,h,0],'checker',debug),false)
})
