import assert from 'node:assert/strict'
import {test} from 'node:test'
import {noiseBytes,packFrame,passTimer,rockMips,volumeView,valleyState,valleyWeight} from './gpu.mjs'
import {RADIUS} from './camera.mjs'

test('the map fades to the direct path above and outside the valley',()=>{
  assert.equal(valleyWeight([0,4,18]),1)
  assert.equal(valleyWeight([0,168,0]),.5)
  assert.equal(valleyWeight([0,192,0]),0)
  assert.equal(valleyWeight([598,0,0]),.5)
  assert.equal(valleyWeight([0,0,-650]),0)
  assert.equal(valleyWeight([0,-64000,0]),0)
})

test('a valley map survives view changes and rebuilds only for changed terrain or an explicit reset',()=>{
  const state=valleyState()
  const base={seed:17,detail:9,reuse:true}
  function draw(delta,build){
    const frame={...base,...delta}
    assert.equal(state.needsBuild(frame),build)
    state.submitted(frame,build)
  }
  draw({reuse:false},false)
  assert.deepEqual(state.stats(),{builds:0,hits:0,bytes:0})
  draw({},true)
  draw({width:1440,quality:1,rocks:false,shadows:false,fast:false,snow:500,debug:2},false)
  draw({reuse:false,seed:89},false)
  draw({},false)
  draw({detail:4},true)
  draw({detail:4,seed:16},true)
  draw({},true)
  state.reset()
  draw({},true)
  assert.equal(state.stats().builds,5)
  assert.equal(state.stats().hits,2)
  assert.ok(state.stats().bytes>0)
})

test('Matter mipmaps filter albedo in linear light and preserve both tiles through mip 7',()=>{
  const plane=new Uint8Array(256*128*4)
  for(let i=0;i<plane.length/4;i++){
    const v=i%2?255:0
    plane.set(i%256<128?[v,v,v,v]:[15,42,239,97],4*i)
  }
  const colour=rockMips(plane,true),data=rockMips(plane,false)
  assert.deepEqual(colour.map(level=>level.length),[131072,32768,8192,2048,512,128,32,8])
  assert.deepEqual([...colour.at(-1)],[188,188,188,128,15,42,239,97])
  assert.deepEqual([...data.at(-1)],[128,128,128,128,15,42,239,97])
  assert.throws(()=>rockMips(plane.slice(4),true),/Matter plane/)
})

test('noise volume repeats the seeded byte sequence without extra row padding',()=>{
  const bytes=noiseBytes()
  assert.equal(bytes.length,128**3)
  assert.deepEqual([...bytes.slice(0,8)],[176,183,53,190,77,8,210,208])
  assert.deepEqual([...bytes.slice(-4)],[253,192,107,248])
})

test('3D texture uploads preserve tightly packed Matter and noise rows and slices',t=>{
  if(!('GPUTextureUsage' in globalThis)){
    globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2}
    t.after(()=>{delete globalThis.GPUTextureUsage})
  }
  const uploads=[]
  const device={
    createTexture:desc=>({createView:()=>desc}),
    queue:{writeTexture:(dest,data,layout,size)=>uploads.push({dest,data,layout,size})}
  }
  for(const [size,format,pitch] of [[[80,80,84],'rgba8unorm',320],[[128,128,128],'r8unorm',128]]){
    const bytes=new Uint8Array(pitch*size[1]*size[2])
    const view=volumeView(device,'test',size,format,bytes)
    assert.equal(view.dimension,'3d')
    assert.equal(view.format,format)
    assert.deepEqual(view.size,size)
    const upload=uploads.pop()
    assert.equal(upload.dest.texture.createView(),view)
    assert.deepEqual(upload.size,size)
    assert.deepEqual(upload.layout,{bytesPerRow:pitch,rowsPerImage:size[1]})
    assert.equal(upload.data,bytes)
    assert.throws(()=>volumeView(device,'test',size,format,bytes.subarray(1)),/volume size/)
    assert.equal(uploads.length,0)
  }
})

test('the eight shader vec4s preserve the current viewport, camera and field controls',()=>{
  const params={camera:{eye:[2,3,4],forward:[0,0,-1],right:[1,0,0],up:[0,1,0],fov:90},
    time:12,debug:3,quality:2,seed:46,frame:27,detail:1.5,rocks:true,snow:.25,shadows:false,fast:true}
  const data=new Float32Array(32).fill(NaN)
  packFrame(data,1920,1080,params)
  assert.deepEqual([...data],[2,3,4,12,0,0,-1,1,1,0,0,Math.fround(16/9),0,1,0,RADIUS,
    1920,1080,3,2,46,27,1.5,1,.25,0,1,0,0,0,0,0])
  params.camera.eye=[0,72000,0]
  packFrame(data,360,780,params)
  assert.equal(data[7],Math.fround(780/360))
})

test('oversubscribed timestamp slots skip sampling and drain delivers the original frame IDs',async t=>{
  for(const [key,value] of Object.entries({
    GPUBufferUsage:{QUERY_RESOLVE:1,COPY_SRC:2,COPY_DST:4,MAP_READ:8},GPUMapMode:{READ:1}
  })){
    if(key in globalThis)continue
    globalThis[key]=value
    t.after(()=>{delete globalThis[key]})
  }
  const device={createQuerySet:()=>({}),createBuffer:()=>({
    mapAsync(){return new Promise(resolve=>{this.done=resolve})},
    getMappedRange(){return this.pair.buffer},
    unmap(){this.unmapped=true}
  })}
  const samples=[],errors=[],timer=passTimer(device,e=>errors.push(e))
  const slots=Array.from({length:8},(_,i)=>{
    const slot=timer.take()
    slot.buffer.pair=new BigUint64Array(i===0?[0n,0n]:i===1?[42n,10n]:[1n,1500001n])
    timer.read(slot,i,(ms,frame)=>samples.push([frame,ms]))
    return slot
  })
  assert.equal(timer.take(),undefined)
  const drain=timer.drain()
  for(const slot of [...slots].reverse())slot.buffer.done()
  await drain
  assert.deepEqual(samples,[[7,1.5],[6,1.5],[5,1.5],[4,1.5],[3,1.5],[2,1.5]])
  assert.ok(slots.every(s=>s.buffer.unmapped))
  assert.equal(timer.take(),slots[0])
  assert.deepEqual(errors,[])
})
