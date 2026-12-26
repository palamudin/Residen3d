'use strict'
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const txt=fs.readFileSync(process.argv[2]||'Camp-Mlaska-32.html','utf8')
const a=txt.indexOf('function shorePacking('),b=txt.indexOf('// Keep the solver clock',a)
const packing=new Function(txt.slice(a,b)+';return shorePacking')()
const body=key=>JSON.parse(txt.match(new RegExp('^const '+key+'=(.*);$','m'))[1])
const raw=txt.match(/^const assets=(.*);$/m)[1],assets=JSON.parse(raw)
let model
const world={postMessage(x){model=x}}
new Function('self',body('worldJS'))(world)
const words=Uint8Array.from(zlib.gunzipSync(Buffer.from(assets.bed,'base64')))
world.onmessage({data:words.buffer})
const bed=packing(model.packing)
assert.equal(bed.length,23040)
const pockets=bed.filter((v,i)=>v>0&&i%2===1).length
assert(pockets>1500&&pockets<288*40)
const worker=body('workerJS')
function make(){
 let packet,posts=0
 const self={postMessage(p){packet=p;posts++}}
 const exposed=new Function('self',worker+';return {w,NX,NZ,DT,DX,DZ,makeFroth}')(self)
 return {send(data){self.onmessage({data});return packet},get posts(){return posts},...exposed}
}
const {NX,NZ,DT,DX,DZ,makeFroth,w}=make(),stride=NX+2
function fixture({speed,r,cover,depth,claim=0,meeting=0}){
 const vec=()=>new Float64Array(stride*NZ)
 const h=vec(),q=vec(),f=makeFroth(h,vec(),q,stride,{...w.opt},vec())
 const map=new Uint8Array(bed.length)
 const row=20,col=126,i=row*stride+1+col
 h[i]=depth;q[i]=speed*depth;map[2*(row*NX+col)]=r;map[2*(row*NX+col)+1]=cover
 f.setShingle(map)
 f.toe[row*4]=1.5
 f.meeting[i]=meeting
 f.breakWave(10,{now:new Float32Array(8*NZ),lanes:Array.from({length:NZ},()=>({t1:-1,contact0:-1,contact1:-1,last:0}))})
 return {birth:f.births().shingle,wet:f.wet[i],air:f.fine[i]+f.coarse[i]}
}
const args={speed:.91,r:60,cover:158,depth:.013}
const affirmative=fixture(args)
assert(affirmative.birth>0&&affirmative.wet>0&&affirmative.air>0)
for(const control of [{speed:-.91},{speed:.15},{speed:0},{r:0},{cover:0},{depth:0},{depth:.20},{meeting:.1}]){
 assert.equal(fixture({...args,...control}).birth,0,JSON.stringify(control))
}
const active=make(),control=make()
active.send({shingleBed:bed});control.send({shingleBed:bed})
active.send({wave:.91,entrainment:1,shingleFoam:true});control.send({wave:.91,entrainment:1,shingleFoam:false})
let lastA,lastB,coverPeak=0,tickPeak=0,latest=0,firstBirth=0,newWhileNoLip=0,patchesOff=0,patchesOn=0,maskPeak=0
const events=[]
for(let tick=10;tick<=2600;tick+=10){
 if(lastA)active.send({buffer:lastA.buffer})
 if(lastB)control.send({buffer:lastB.buffer})
 lastA=active.send({tick});lastB=control.send({tick})
 assert.equal(lastA.tick,tick)
 assert.deepEqual(lastA.mass,lastB.mass)
 assert.deepEqual(lastA.sites,lastB.sites)
 assert.deepEqual(lastA.onset,lastB.onset)
 assert.deepEqual(active.w.pack(),control.w.pack())
 assert.equal(lastB.foamBirths.shingle,0)
 for(const k of ['toe','collision','roller'])assert(Math.abs(lastA.foamBirths[k]-lastB.foamBirths[k])<Math.max(.1,lastB.foamBirths[k]*.025),k)
 assert.equal(lastA.buffer.byteLength,lastB.buffer.byteLength)
 const changed=lastA.foamBirths.shingle-latest
 if(changed>0&&!firstBirth)firstBirth=tick
 if(changed>0&&lastA.onset.every(a=>a<0))newWhileNoLip+=changed
 latest=lastA.foamBirths.shingle
 const pack=new Float32Array(lastA.buffer,0,8*513*41)
 let orange=0,white=0
 for(let i=5;i<pack.length;i+=8){
   const code=pack[i]|0
   if(code>>16)orange++
   if((code&65535)!==0)white++
 }
 if(orange>coverPeak){coverPeak=orange;tickPeak=tick}
 maskPeak=Math.max(maskPeak,white)
 if(tick%100===0)events.push([tick*DT,...['shingle','toe','collision','roller'].map(k=>+lastA.foamBirths[k].toFixed(4)),orange,white])
 if(tick===2000){
   const count=active.posts
   assert.equal(active.send({shingleFoam:false}),lastA,'a checkbox-only command must not publish another shore packet')
   assert.equal(active.posts,count)
   assert.equal(active.w.tick,tick)
   patchesOff=lastA.foamBirths.shingle;patchesOn=white
 }
 if(tick>2000)assert.equal(lastA.foamBirths.shingle,patchesOff)
}
assert(firstBirth>0&&coverPeak>0&&patchesOn>0&&patchesOff>0)
assert(newWhileNoLip>0,'independent shingle source must not require a wave tracker')
assert(Math.abs(lastA.mass.residual)<1e-8)
console.log(JSON.stringify({pockets,affirmative,firstBirthSeconds:firstBirth*DT,newWithoutActiveTrackedLipL:newWhileNoLip,diagnosticPeakSamples:coverPeak,tickPeak,allSurfacePeakSamples:maskPeak,shingleBirthBeforeDisableL:patchesOff,finalCandidate: lastA.air,finalControl:lastB.air,lastLedger:lastA.foamBirths,events,mass:lastA.mass},null,2))
