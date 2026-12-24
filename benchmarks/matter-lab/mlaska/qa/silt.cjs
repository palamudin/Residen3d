// Run with node qa/silt.cjs. No browser, graphics adapter or npm dependencies.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=fs.readFileSync(__dirname+'/../solver.js','utf8')
let packet
const worker={postMessage(data,transfer){
 assert.equal(transfer[0],data.buffer)
 packet=data
}}
const {w,silt,mobile,makeSilt,advanceTo}=vm.runInThisContext(
 '(self=>{'+source+'\nreturn {w,silt,mobile,makeSilt,advanceTo}})')(worker)
const width=128,offset=513*41*32+288*40,tail=offset+14336*32+96*56*16*2+3072*20*4+8192
assert.equal(silt.out.length,2*width*width)
assert.deepEqual(makeSilt(w).out,silt.out)
const initial=silt.out.slice()
function publish(tick,buffer){
 if(buffer)worker.onmessage({data:{buffer}})
 worker.onmessage({data:{tick}})
 if(buffer)assert.equal(packet.buffer,buffer)
 assert.equal(packet.buffer.byteLength,tail+32768)
 assert.equal(packet.tick,tick)
 assert.deepEqual(new Float32Array(packet.buffer,offset,14336*8),mobile.out)
 assert.deepEqual(new Uint8Array(packet.buffer,tail),silt.out)
 return packet.buffer
}
const buf=publish(9)
assert.deepEqual(silt.out,initial)
publish(10,buf)
assert.ok(silt.out.some((b,k)=>b!==initial[k]))

// Spatial statistics at texel centres. The dry perimeter provides a safe
// clamp colour and the return must be driven by the live wave train.
function stats(a){
 let r=0,r2=0,n=0,g=0,m=0,peak=0,change=0
 for(let j=0;j<width;j++)for(let i=0;i<width;i++){
  const p=2*(j*width+i),x=(i+.5)/2-32,z=(j+.5)/2-54
  const u=z+.008*x*x,red=a[p]/255,green=a[p+1]/255
  if(i===0||j===0||i===127||j===127)assert.equal(red+green,0)
  if(Math.abs(x)<7&&z< -7&&z> -23){
   r+=red;r2+=red*red;n++
   change+=Math.abs(red-initial[p]/255)
  }
  if(Math.abs(x)<7&&u> -2&&u<0){g+=green;m++}
  peak=Math.max(peak,green)
 }
 return {seconds:w.t,bathing:r/n,spread:Math.sqrt(r2/n-(r/n)**2),
         bathingChange:change/n,backwash:g/m,greenMax:peak}
}
const samples=[]
for(const sec of [1,2.75,4,6.5,7,8,9,10,12]){
 advanceTo(sec*200)
 publish(w.tick,buf)
 const v=stats(silt.out)
 assert.ok(v.bathing>.4&&v.bathing<.75&&v.spread>.025)
 assert.ok(v.greenMax<.61)
 if(sec<=4)assert.equal(v.greenMax,0)
 if(sec>=6.5&&sec<=9)assert.ok(v.backwash>.1&&v.backwash<.6)
 samples.push(v)
}
assert.ok(samples.at(-1).bathingChange>.025)
assert.ok(samples.at(-1).backwash<samples[5].backwash)

// Inject a concentrated plume then move it in opposite subcritical currents.
// No further entrainment is possible below the velocity threshold.
function pulse(speed){
 const h=new Float64Array(w.h.length).fill(.20),q=new Float64Array(h.length),s=q.slice()
 const test={stride:w.stride,h,q,s,t:0}
 const tracer=makeSilt(test)
 for(let lane=16;lane<=24;lane++)
  for(let col=71;col<=91;col++)q[lane*w.stride+1+col]=-.18
 function moments(){
  let mass=0,first=0,second=0
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){
   const weight=tracer.out[2*(128*j+i)+1]/255,z=(j+.5)*.5-54
   mass+=weight;first+=weight*z;second+=weight*z*z
  }
  return {mass,z:first/mass,variance:second/mass-(first/mass)**2}
 }
 for(let i=0;i<14;i++){test.t+=.05;tracer.update()}
 const start=moments()
 q.fill(speed*.20)
 for(let i=0;i<28;i++){test.t+=.05;tracer.update()}
 const end=moments()
 assert.ok(start.mass>end.mass&&end.mass>0&&end.variance>start.variance)
 h.fill(.0001);tracer.update()
 assert.equal(tracer.out[2*(104*128+64)+1],0)
 return {speed,start,end}
}
const outward=pulse(-.13),inward=pulse(.13)
assert.ok(outward.end.z<outward.start.z-.12)
assert.ok(inward.end.z>inward.start.z+.12)
console.log(JSON.stringify({samples,outward,inward,tailBytes:silt.out.byteLength,passed:true},null,2))
