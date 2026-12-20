import test from 'node:test'
import assert from 'node:assert/strict'
import {pageUpload} from './page-upload.mjs'
import {detailRuns,distantShape,detailDiameters} from './ridge-distance.mjs'

test('bounded uploads respect byte offsets, disjoint shared worker spans and exhausted pages',t=>{
  const original=globalThis.GPUBufferUsage
  globalThis.GPUBufferUsage={COPY_DST:2}
  t.after(()=>{globalThis.GPUBufferUsage=original})
  const device={createBuffer:({size,usage})=>{assert.equal(usage,6);return new Uint8Array(size)},
    queue:{writeBuffer(buffer,offset,source,start,length){
      assert.ok(length<=12)
      buffer.set(new Uint8Array(source,start,length),offset)
    }}}
  const shared=new Uint32Array(new SharedArrayBuffer(100))
  for(let i=0;i<25;i++)shared[i]=i
  const p=pageUpload(device,[shared.subarray(0,0),shared.subarray(3,11),shared.subarray(18,20)],4,12)
  assert.equal(p.bytes,40)
  assert.equal(p.done,false)
  assert.equal(p.step(),12)
  while(!p.done)p.step()
  assert.equal(p.step(),0)
  assert.deepEqual([...new Uint32Array(p.buffer.buffer)],[3,4,5,6,7,8,9,10,18,19])
  assert.equal(pageUpload(device,[],4).buffer,null)
  assert.throws(()=>pageUpload(device,[new Uint8Array(7)],4),/Unaligned/)
})

test('Ridge near and distant draws preserve original ordered instance ranges',()=>{
  const clip=new Float32Array(16);clip[11]=-1
  const boxes=new Float64Array([0,0,-90,1,1,-80, 0,0,-90,1,1,-80, 0,0,-41,1,1,-40,
    0,0,-70,1,1,-68, 0,0,-90,1,1,-80])
  const packed={boxes,blockSize:64}
  const ranges=[0,192,256,21],out=[]
  const widths=[2,2,2,2,2]
  assert.deepEqual(detailRuns(packed,widths,ranges,{clip,scale:20},out),
    [0,128,true,128,64,false,256,21,true])
  assert.deepEqual(detailRuns(packed,widths,ranges,{clip,scale:50},out),[0,192,false,256,21,false])
  assert.deepEqual(detailRuns(packed,widths,ranges,{clip,scale:10},out),[0,192,true,256,21,true])
  const names={count:1,getX:()=>1,getY:()=>0,getZ:()=>0}
  const g={attributes:{position:names,normal:names}}
  assert.equal(distantShape(g,9),null)
  assert.equal(distantShape(g,10),null)
  assert.deepEqual([...detailDiameters(g,10,[0,0,0,0,2,1,1,1,0,0,0,0,1,4,1,1],64)],[8])
})
