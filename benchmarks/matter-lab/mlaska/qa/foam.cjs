// Run the same worker as the browser. No browser, packages or GPU required.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const code=fs.readFileSync(__dirname+'/../solver.js','utf8')
const createWorker=new Function('self',code+
  '\nreturn {w,shore,DT,DX,DZ,NX,NZ,PROFILE,silt,mobile,advanceTo}')
let last
const worker={postMessage(message){last=message}}
const send=data=>worker.onmessage({data})
const {w,shore,DT,DX,DZ,NX,NZ,PROFILE,mobile,silt}=createWorker(worker)
const names=['fine','coarse','wet','drained']
const total=stocks=>names.reduce((s,k)=>s+stocks[k],0)
function close(x,y,tol=1e-6){
  assert.ok(Math.abs(x-y)<tol,`${x} versus ${y} (tolerance ${tol})`)
}
function run(pool,count){for(let i=0;i<count;i++)pool.step()}

// Isolate vertical exchange in a hydrostatic 115 mm column.
const pool=shore({foam:true,train:false,first:0,power:0,oblique:0})
const i=pool.stride*20+98,air=pool.foam
run(pool,10)
assert.equal(total(air.litres()),0)
close(pool.h[i],.115)
pool.opt.entrainment=0
air.fine[i]=air.coarse[i]=.04
const initial=air.litres()
close(initial.fine,.04*.115*DX*DZ*1000)
run(pool,2)
const first=air.litres()
assert.ok(first.fine>first.coarse && first.coarse>0)
assert.ok(first.wet>first.drained && first.drained>0)
assert.ok(total(first)<=total(initial) && total(first)>.999*total(initial))
run(pool,58)
const later=air.litres()
assert.ok(later.wet>first.wet && later.drained>first.drained)
assert.ok(total(later)<total(first) && later.coarse<first.coarse)
assert.equal(Math.max(...air.source),0)
assert.equal(Math.max(...pool.q),0)
// Hold the same still-water columns and step only the 100 Hz exchanges.
// A second column contains only drained foam, so it has no replenishment.
air.drained[i+1]=.05
for(let t=1;t<=350;t++)air.fields(pool.tick+2*t)
close(air.drained[i+1],.025)
air.drained[i+1]=0
const aged=air.litres()
assert.ok(aged.drained>aged.wet && total(aged)<total(later))
for(let t=351;t<=2800;t++)air.fields(pool.tick+2*t)
const tail=air.litres()
assert.ok(total(tail)<.008*total(initial))
const dry=pool.stride*20+NX
assert.equal(pool.h[dry],0)
for(const k of names)air[k][dry]=.02
run(pool,2)
for(const k of names)assert.equal(air[k][dry],0)

// Test a signed transfer in each direction across the periodic seam.
for(const sign of [-1,1]){
  const a=1,b=(NZ-1)*pool.stride+1,donor=sign>0?a:b,receiver=sign>0?b:a
  for(const [j,k] of names.entries()){air[k][donor]=.01*(j+1);air[k][receiver]=0}
  const before=air.litres(),h=pool.h[donor],delta=h*.15
  air.reset()
  air.advect(a,b,donor,sign*delta/DT)
  pool.h[donor]=h-delta;pool.h[receiver]=h+delta
  air.integrate(donor,h,DT);air.integrate(receiver,h,DT)
  for(const [j,k] of names.entries()){
    close(air.litres()[k],before[k])
    close(air[k][receiver],.01*(j+1)*delta/(h+delta))
  }
  pool.h[a]=pool.h[b]=h
}

// Compare every liquid field with a simulation which has no air module.
const plain=shore({...w.opt,foam:false})
send({tick:550})
run(plain,550)
assert.equal(last.tick,550)
assert.equal(last.inlet,1.06)
assert.equal(w.opt.power,.88)
assert.deepEqual(w.save().fields,plain.save().fields)
assert.deepEqual(w.budget(),plain.budget())
assert.deepEqual(last.air,w.foam.litres())
// Rising but unbroken. Compression is a geometric signal.
assert.equal(total(last.air),0)
assert.equal(last.rafts.active,0)
assert(last.sites.every(x=>x===0))
assert(last.onset.every(x=>x<0))
assert(Math.max(...w.foam.source)>.1)
for(let tick=560;tick<=800;tick+=10)send({tick})
run(plain,250)
assert.equal(last.tick,800)
assert.deepEqual(w.save().fields,plain.save().fields)
assert.deepEqual(w.budget(),plain.budget())
assert.deepEqual(last.air,w.foam.litres())
for(const k of names){
  assert.ok(last.air[k]>0)
  assert.ok(w.foam[k].every(x=>Number.isFinite(x)&&x>=0&&x<=.310001))
}
const crest=last.air
const bytes=32*PROFILE*(NZ+1)
assert.equal(last.buffer.byteLength,bytes+NX*NZ+mobile.out.byteLength+96*56*16*2+3072*20*4+8192+silt.out.byteLength)
assert.ok(last.rafts.active>0)
const packet=new Float32Array(last.buffer,0,bytes/4)
assert.ok(packet.every(Number.isFinite))
let wetVertices=0,drainedVertices=0
for(let j=0;j<=NZ;j++)for(let k=0;k<PROFILE;k++){
  const base=(j*PROFILE+k)*8,p=packet[base+5]
  assert.ok(Number.isInteger(p)&&p>=0&&p<=65535)
  assert.ok(packet[base+3]>=0&&packet[base+3]<=1)
  if((p&255)>64)wetVertices++
  if((p>>>8)>64)drainedVertices++
}
assert.ok(wetVertices>0&&drainedVertices>0)
// All fields repeat at the seam except the displayed alongshore position.
for(let b=0;b<8*PROFILE;b++)if(b%8)assert.equal(packet[b],packet[b+8*NZ*PROFILE])
const oldBuffer=last.buffer
send({buffer:oldBuffer})
send({entrainment:0,halfLife:1.75})
send({tick:810})
assert.equal(last.buffer,oldBuffer)
assert.equal(w.opt.entrainment,0)
assert.equal(w.opt.halfLife,1.75)
assert.ok(last.air.wet+last.air.drained>0)

// Save all tracer fields and control values, then replay the next steps.
const checkpoint=w.save()
run(w,18)
const after=w.save()
w.opt.entrainment=1;w.opt.halfLife=4
w.load(checkpoint)
run(w,18)
assert.deepEqual(w.save(),after)

// A compressed incoming wave with entrainment disabled must produce spray
// drive but no submerged gas or surface film. Commands ease on solver ticks.
const quiet={postMessage(message){last=message}}
const demo=createWorker(quiet)
quiet.onmessage({data:{wave:1.08,entrainment:0,halfLife:3.5}})
assert.equal(demo.w.opt.first,1.08)
assert.equal(demo.w.opt.power,1.08)
quiet.onmessage({data:{tick:360}})
assert.ok(Math.max(...demo.w.foam.source)>.05)
assert.equal(total(last.air),0)
assert.equal(last.rafts.active,0)
const off=new Float32Array(last.buffer,0,bytes/4)
for(let b=0;b<off.length;b+=8){assert.equal(off[b+3],0);assert.equal(off[b+5],0)}
quiet.onmessage({data:{wave:.37}})
assert.equal(demo.w.opt.first,1.08)
demo.advanceTo(620)
const expected=.37+(1.08-.37)*Math.exp(-1)
quiet.onmessage({data:{tick:620}})
close(last.inlet,expected,1e-12)
close(demo.w.opt.power,expected,1e-12)
assert.equal(total(last.air),0)
demo.advanceTo(890)
quiet.onmessage({data:{tick:890}})
assert.equal(total(last.air),0)
assert(last.sites.some(x=>x>0))
console.log(JSON.stringify({units:'litres',isolated:{initial,ms10:first,ms300:later,ms3800:aged,ms28300:tail},
  postImpactAtTick800:crest,wetVertices,drainedVertices,bytes:last.buffer.byteLength,
  waveAfterOneTimeConstant:last.inlet,liquidBitIdentical:true,replayBitIdentical:true},null,2))
