// Offline integration check using the public worker message path. It runs
// the actual water, silt, fold, carrier, gas and packet code at 200 Hz.
// Only give this script trusted builds. Node 24, no required dependencies.
'use strict'
const fs=require('node:fs'), A=require('node:assert/strict')
const [path,power='0.91',air='1',duration='33']=process.argv.slice(2)
const worker=JSON.parse(fs.readFileSync(path,'utf8').match(/^const workerJS=(.*);$/m)[1])
let last
const sink={postMessage(m){last=m}}
const {w,roll,NX,NZ,DX,DZ,DT,PROFILE}=new Function('self',worker+';return {w,roll,NX,NZ,DX,DZ,DT,PROFILE}')(sink)
const f=w.foam,send=data=>sink.onmessage({data})
send({wave:+power,entrainment:+air})
const intervals=[],sum=x=>x.reduce((s,a)=>s+a,0),round=x=>Math.round(x*1000)/1000
let peak=0,held=0,oldPeak=0,pressure=0,head=0,pre=0,arrival=-1,close=-1,merges=0,maxPruned=0,live=0,peakDry=0
for(let i=10;i<=Math.round(+duration/DT);i+=10){
 if(last)send({buffer:last.buffer})
 send({tick:i})
 A.equal(last.tick,i)
 A(Math.abs(last.mass.residual)<1e-8)
 const face=new Float32Array(last.buffer,0,8*PROFILE*(NZ+1))
 A(face.every(Number.isFinite)&&last.swell.every(Number.isFinite))
 A.equal(last.mass.clamped,0)
 merges=Math.max(merges,last.rafts.mergers);maxPruned=Math.max(maxPruned,last.rafts.pruned)
 live=Math.max(live,last.rafts.active)
 let sec=Math.floor((i*DT-.001)/4.65)
 let evt=intervals[sec]??={start:round(sec*4.65),folds:new Set(),contacts:new Set(),toe:0,filmL:0,carriedL:0,mergeL:0}
 let carried=0,meets=0,counter=0,edge=0
 for(let j=0;j<NZ;j++){
   const a=roll.lanes[j]
   if(a.t1>=0&&a.t1>=evt.start)evt.folds.add(j)
   if(f.onset[2*j]>=0&&f.onset[2*j]*DT>=evt.start)evt.contacts.add(j)
   edge+=f.toe[4*j]/NZ
   for(let k=1+j*w.stride;k<=NX+j*w.stride;k++){
     const film=w.h[k]*f.drained[k]*DX*DZ*1000
     if(w.h[k]<=.0001){peakDry=Math.max(peakDry,film);continue}
     if(w.q[k]<-.04*w.h[k])carried+=film
     if(f.meeting[k]>.005){meets+=film;pressure=Math.max(pressure,f.meeting[k])}
     if(f.surfaceU[k]>.09 && w.q[k]<-.02*w.h[k])counter+=film
   }
   for(let k=8*j*PROFILE;k<8*(j+1)*PROFILE;k+=8){
     A(face[k+5]>=0&&face[k+5]<=65535)
     const fresh=(face[k+5]&255)/255
     if(fresh>.01&&face[k+7]>.01&&face[k+4]>.002)head=Math.max(head,Math.min(.027,.002+.016*face[k+3]+.00435*fresh/Math.max(.035,1-fresh)))
   }
 }
 if(arrival<0&&evt.contacts.size>0)arrival=w.t
 if(close<0&&sum(f.collisionAir)>0)close=w.t
 if(arrival<0)pre=Math.max(pre,sum(f.collisionAir))
 const lit=last.air.wet+last.air.drained
 A(Number.isFinite(lit+counter+carried+meets))
 peak=Math.max(peak,lit);oldPeak=Math.max(oldPeak,carried);held=Math.max(held,counter)
 evt.toe=Math.max(evt.toe,edge)
 evt.filmL=Math.max(evt.filmL,lit);evt.carriedL=Math.max(evt.carriedL,carried);evt.mergeL=Math.max(evt.mergeL,meets)
}
console.table(intervals.map(e=>Object.fromEntries(Object.entries(e).map(([k,v])=>[k,v instanceof Set?v.size:round(v)]))))
const stats={power:+power,air:+air,duration:+duration,firstStrike:round(arrival),firstMeetingAir:round(close),meetingAirLitres:round(sum(f.collisionAir)*DZ*1e3),toeAirLitres:round(sum(f.washAir)*DZ*1e3),peakFilmLitres:round(peak),peakReturnLitres:round(oldPeak),peakHeldAgainstBulkLitres:round(held),peakDepthLimitMm:round(1e3*head),merges,maxPruned,live,peakDry}
console.log(stats)
A.equal(peakDry,0)
if(+air===0)A(peak===0&&head===0&&live===0&&held===0)
if(+air===1&&+power===.91&&+duration>=32){
 A.equal(pre,0,"no initial false backwash")
 A(intervals.some(e=>e.contacts.size===NZ))
 A(intervals.slice(0,6).some(e=>!e.folds.size&&e.toe>.5))
 A(held>0&&oldPeak>0&&merges>0&&pressure>0&&head>0&&sum(f.washAir)>0&&sum(f.collisionAir)>0)
}
console.log('PASS water worker through packed surface fields. No GPU or display timing.')
