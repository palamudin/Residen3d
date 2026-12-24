// Reproduce the dry blink at the second break. Read the actual dual-packet
// display sampler at 120 Hz. Pass another checkout to measure without the
// build 18 assertions, e.g. node qa/landing.cjs ../mlaska16.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const root=process.argv[2]||path.join(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
let received
const self={postMessage:p=>{received=structuredClone(p)}}
const {w,roll,mobile,rafts,PROFILE,NZ}=Function('self',read('solver.js')+
  '\nreturn {w,roll,mobile,rafts,PROFILE,NZ}')(self)
const floats=8*PROFILE*(NZ+1),row=PROFILE*8
const sample=Function(read('pacing.js')+'\nreturn makeShoreSampler')()(floats*4,mobile.out.byteLength,rafts.byteLength)
const get=tick=>{
 while(!received||received.tick<tick)self.onmessage({data:{tick,wave:.91}})
 assert.equal(received.tick,tick)
 return received
}
let firstTouch=Infinity,before=0,leaks=0,offGrid=0,active=0,missing=0,longest=0
const runs=new Uint16Array(NZ),bad=[]
function windowAt(first,end,lo,hi){
 let a=get(first),b=get(first+5)
 const previous=new Float32Array(NZ).fill(-10)
 runs.fill(0)
 for(let frame=0;frame<=Math.round((end-first)*.6);frame++){
  const tick=first+frame*5/3
  if(tick>b.tick){a=b;b=get(a.tick+5)}
  const packet=sample(a,b,tick)
  const p=new Float32Array(packet.buffer,0,floats)
  // Inspect the full period before contact including the packet
  // which straddles it. The swell and the fold are both evolving.
  for(const hit of roll.lanes)if(hit.contact1>=0)firstTouch=Math.min(firstTouch,Math.round(hit.contact1*200))
  if(tick<firstTouch){
   before++
   let wet=false
   for(let i=0;i<p.length;i+=8)if(p[i+3]>0||p[i+5]!==0){wet=true;break}
   if(wet||packet.sites.some((v,k)=>k%6===3&&v>0))leaks++
  }
  for(let j=lo;j<=hi;j++){
   let u=-Infinity,k=-1
   for(let i=j*row;i<(j+1)*row;i+=8){
     if(p[i+4]>=.0055&&p[i+2]>u){u=p[i+2];k=i}
   }
   const moved=u-previous[j]
   previous[j]=u
   // Use the moving contour and liquid supply to select the break.
   // Reject earlier retreating films stranded on higher ground.
   const hit=roll.lanes[j].contact1
   const age=tick/200-hit
   if(hit<=0||age<.025||age>.7||k<0||moved<.0005||p[k+6]<=0){
     runs[j]=0;continue
   }
   active++
   if(frame%3)offGrid++
   if((p[k+5]&255)<11&&p[k+3]<.04){
     if(bad.length<6)bad.push([j,+((tick/200).toFixed(5))])
     missing++;longest=Math.max(longest,++runs[j])
   }else runs[j]=0
  }
 }
}
windowAt(600,840,0,39)
windowAt(1500,1830,0,39)
windowAt(2430,2750,0,39)
console.log(JSON.stringify({firstTouch,before,leaks,active,offGrid,missing,longest,bad},null,2))
if(!process.argv[2]){
 assert.equal(w.opt.first,.91)
 assert.equal(leaks,0)
 assert(active>400&&offGrid>200)
 assert.equal(missing,0)
}
