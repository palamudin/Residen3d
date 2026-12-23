// node qa/sea-state.cjs   •   Actual 200 Hz Counterflow worker, no GPU or npm.
// This measures the local water strip. It does not measure the offshore FFT.
'use strict'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {Worker,workerData,parentPort}=require('node:worker_threads')
const read=file=>fs.readFileSync(__dirname+'/../'+file,'utf8')
const {climates,waveForcing}=vm.runInThisContext('(()=>{'+read('weather.js')+'\nreturn {climates,waveForcing}})()')
const names=[...read('shell.html').split('id="climate">')[1].split('</select>')[0].matchAll(/<option\b[^>]*>([^<]+)</g)].map(m=>m[1])
assert.equal(names.length,climates.length)
const cases=climates.map((v,i)=>({name:names[i],wind:v[3],rain:v[2],gain:waveForcing(v[3],v[2])}))
const calm=cases[6],windy=cases[1],squall=cases[3]
cases.push({name:'Lower limit',wind:0,rain:0,gain:waveForcing(0,0)},
           {name:'Upper limit',wind:20,rain:1,gain:waveForcing(20,1)},
           {...calm,name:'Live change',next:squall.gain})
assert.ok(calm.gain<windy.gain&&windy.gain<squall.gain)
assert.equal(cases.at(-3).gain,.25)
assert.equal(cases.at(-2).gain,1.55)
for(const c of cases)assert.ok(c.gain>=.25&&c.gain<=1.55,c.name)
assert.ok(waveForcing(6,1)>waveForcing(6,0))
assert.ok(waveForcing(6,0,.62)<waveForcing(6,0,1.32))

function run(solver,c){
 const worker={}
 const {w,advanceTo,mobile,roll,DT,DX,GATE,NZ,PROFILE,snapshot}=solver(worker)
 const set=wave=>worker.onmessage({data:{wave}})
 set(c.gain)
 assert.equal(w.opt.first,c.gain)
 assert.equal(w.opt.power,c.gain)
 const packet=new Float32Array((NZ+1)*PROFILE*8)
 const first=1+Math.ceil((-1.5-GATE)/DX),last=1+Math.floor((-.5-GATE)/DX)
 const interval=Math.round(.1/DT),change=Math.round(5/DT)
 let peak=0,peakMoving=0,maxResidual=0,r2=0,n=0,peakFoam=0
 const crest=[0,0]
 for(let tick=interval;tick<=Math.round(12/DT);tick+=interval){
   if(c.next&&tick===change+interval){
     // A live switch can change the target, but cannot reset the existing train.
     const before=w.volume()
     set(c.next)
     assert.equal(w.tick,change)
     assert.equal(w.volume(),before)
     assert.equal(w.opt.first,c.gain)
   }
   advanceTo(tick)
   if(c.next&&tick===change+interval)assert.ok(w.opt.first>c.gain&&w.opt.first<c.next)
   // Highest free surface at the first interior cell and RMS elevation
   // 0.5–1.5 m seaward of the nominal shore, over all 40 lanes at 10 Hz.
   const k=Number(tick>change)
   for(let lane=0;lane<NZ;lane++){
     const a=lane*w.stride
     crest[k]=Math.max(crest[k],w.h[a+1]+w.bed[a+1])
     for(let i=a+first;i<=a+last;i++){const eta=w.h[i]+w.bed[i];r2+=eta*eta;n++}
   }
   const motion=mobile.read()
   peakMoving=Math.max(peakMoving,motion.active)
   peak=Math.max(peak,motion.surge)
   if(tick%(interval*5)===0){
     snapshot(packet)
     assert.ok(packet.every(Number.isFinite)&&w.h.every(h=>h>=0&&Number.isFinite(h)),c.name)
     const gas=w.foam.litres()
     assert.ok(Object.values(gas).every(v=>v>=0&&Number.isFinite(v)))
     peakFoam=Math.max(peakFoam,gas.wet+gas.drained)
     maxResidual=Math.max(maxResidual,Math.abs(w.budget().residual))
   }
 }
 const {largest,nsub,clamped}=w.budget(),folds=roll.stats()
 assert.ok(largest<=.430001&&clamped<1e-8&&maxResidual<1e-7,c.name)
 assert.ok(crest[0]>0&&Number.isFinite(r2)&&r2>0&&Number.isFinite(peak)&&peak<=1,c.name)
 if(c.next){
   assert.ok(crest[1]>crest[0]&&Math.abs(w.opt.first-c.next)<.01)
   assert.equal(w.opt.power,w.opt.first)
 }
 return {...c,endGain:w.opt.first,firstCrestM:crest[0],secondCrestM:crest[1],
   nearshoreRmsM:Math.sqrt(r2/n),mainFolds:folds.large,precursorFolds:folds.small,
   peakMoving,peakSurge:peak,peakFoamL:peakFoam,maxCFL:largest,substeps:nsub,maxResidualM3:maxResidual}
}

// Reuse the compiled solver within each batch. Limit concurrency on desktops.
if(parentPort){
 const solver=vm.runInThisContext('self=>{'+read('solver.js')+'\nreturn {w,advanceTo,mobile,roll,DT,DX,GATE,NZ,PROFILE,snapshot}}')
 parentPort.postMessage(workerData.map(i=>[i,run(solver,cases[i])]))
}else{
 const count=Math.min(3,require('node:os').availableParallelism())
 const batches=Array.from({length:count},()=>[])
 cases.forEach((_,i)=>batches[i%count].push(i))
 Promise.all(batches.map(batch=>new Promise((resolve,reject)=>{
   const thread=new Worker(__filename,{workerData:batch})
   thread.once('message',resolve)
   thread.once('error',reject)
 }))).then(results=>{
   const rows=results.flat().sort((a,b)=>a[0]-b[0]).map(pair=>pair[1])
   for(const metric of ['firstCrestM','nearshoreRmsM','peakFoamL']){
     assert.ok(rows[6][metric]<rows[1][metric]&&rows[1][metric]<rows[3][metric],metric)
   }
   assert.ok(rows[3].mainFolds>0&&rows[3].peakMoving>rows[6].peakMoving)
   assert.equal(rows.at(-1).firstCrestM,rows[6].firstCrestM)
   console.log(JSON.stringify({secondsPerCase:12,sampleHz:10,gasSampleHz:2,liveChangeAt:5,rows},null,2))
 })
}
