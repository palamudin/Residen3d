// Exercise the same deterministic full-tick emitter used for the rendered surface.
const fs=require('node:fs'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8')
const engine=read('engine.js')
const shoreJets=new Function(engine.slice(engine.indexOf('function shoreJets('),engine.indexOf('async function boot('))+'; return shoreJets')()
const {w,sites,snapshot,advanceTo,PROFILE,NZ,restColumn}=new Function(read('solver.js')+';return {w,sites,snapshot,advanceTo,PROFILE,NZ,restColumn}')()
const data=new Float32Array(PROFILE*(NZ+1)*8)
function checkBend(){
 const stream=shoreJets()
 const pool=new Float32Array(data.length)
 for(let i=0;i<pool.length;i+=8){
   pool[i]=(Math.floor(i/8/PROFILE)-20)*.60
   pool[i+2]=-4.8+.04*restColumn[i/8%PROFILE]
   pool[i+4]=.1
 }
 const active=new Float32Array(sites.length)
 // A line at elevation 0.32 m on the curved beach, away from rocks.
 for(let row=2;row<38;row++)active.set([1.55,.32,2,1,.12,0],row*24)
 for(let t=1;t<=40;t++)stream.emit({tick:t,buffer:pool.buffer,sites:active})
 let worst=0
 assert(stream.count>150)
 for(let i=0;i<stream.count*8;i+=8){
   const x=stream.data[i],z=stream.data[i+2]
   worst=Math.max(worst,Math.abs(z+.008*x*x-1.55))
 }
 assert(worst<1e-6)
 const activeCount=stream.count
 const empty=new Float32Array(active.length)
 // Allow the last parent to land and its children to exhaust their lifetime.
 for(let t=41;t<=280;t++)stream.emit({tick:t,buffer:pool.buffer,sites:empty})
 assert.equal(stream.count,0)
 return {jets:activeCount,maxBendError_m:worst,afterDrain:stream.count}
}
const bend=checkBend(),stream=shoreJets(),batch=shoreJets()
const wave=+(process.argv[2]||.91)
w.opt.first=w.opt.power=wave
let peak=0,sitePeak=0
const frames=[]
for(let tick=320;tick<=1120;tick+=5){
 advanceTo(tick);snapshot(data)
 const sample={tick,sites:sites.slice(),buffer:data.buffer.slice(0)}
 stream.emit(sample);batch.emit(sample)
 assert.equal(stream.count,batch.count)
 assert.deepEqual(stream.data,batch.data)
 const old=stream.count
 stream.emit(sample)
 assert.equal(stream.count,old)
 assert(stream.data.subarray(0,8*stream.count).every(Number.isFinite))
 peak=Math.max(peak,stream.count)
 let swash=0,double=0,plunge=0
 for(let j=0;j<NZ;j++){
  const i=j*24
  if(sites[i+3]>.1)swash++
  if(sites[i+15]>.1||sites[i+21]>.1)plunge++
  if(sites[i+3]>.1&&Math.max(sites[i+9],sites[i+15],sites[i+21])>.1)double++
 }
 sitePeak=Math.max(sitePeak,double)
 if([550,650,730,750,790,875,995,1120].includes(tick))frames.push({tick,swash,plunge,double,jets:stream.count})
}
assert(peak>0&&peak<6144&&sitePeak>0)
console.log(JSON.stringify({wave,bend,peak,sitePeak,capacity:6144,repeatable:true,frames},null,2))
