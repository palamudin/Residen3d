// Run node qa/swash.cjs [inlet]. Pass an earlier local checkout as the
// second argument to print the identical profile measurements for reference.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.argv[3]||path.join(__dirname,'..')
const solver=fs.readFileSync(path.join(root,'solver.js'),'utf8')
const {w,advanceTo,snapshot,sites,roll}=Function(solver+'\nreturn {w,advanceTo,snapshot,sites,roll}')()
const inlet=Number(process.argv[2]||.91)
w.opt.first=w.opt.power=inlet
const buffer=new Float32Array(513*41*8),prev=buffer.slice()
const samples=[]
let jumps=0,peakStep=0,contact=0,aligned=0,minH=1,maxHeight=0
for(let tick=550;tick<=2900;tick+=5){
 advanceTo(tick);snapshot(buffer)
 let maxMove=0
 for(let k=0;k<buffer.length;k+=8){
  if(tick>550)maxMove=Math.max(maxMove,Math.abs(buffer[k+2]-prev[k+2]))
  minH=Math.min(minH,buffer[k+4])
 }
 if(maxMove>.5)jumps++
 peakStep=Math.max(peakStep,maxMove)
 prev.set(buffer)
 let sum=0,opaque=0,high=0
 for(let j=14;j<=30;j++){
  let edge=-5,deep=-5,crest=-5,foam=-5
  for(let k=j*513*8;k<(j+1)*513*8;k+=8){
   const y=buffer[k+1],u=buffer[k+2],h=buffer[k+4]
   if(h<.004)continue
   edge=Math.max(edge,u)
   if(h>=.023)deep=Math.max(deep,u)
   if(u> -2.3&&u<.05)crest=Math.max(crest,y)
   if((buffer[k+5]&255)>20)foam=Math.max(foam,u)
  }
  if(sites[24*j+3]>.35&&sites[24*j+2]>.5){
   contact++
   if(foam>=edge-.04)aligned++
  }
  sum+=edge;opaque+=deep;high+=crest
 }
 samples.push({s:tick/200,edge:sum/17,deep:opaque/17,crest:high/17})
 maxHeight=Math.max(maxHeight,high/17)
}
const range=(a,b,k='edge')=>samples.filter(r=>r.s>=a&&r.s<=b).map(r=>r[k])
const max=(...a)=>Math.max(...range(...a)),min=(...a)=>Math.min(...range(...a))
const stats={inlet,jumps,peakStep,contact,aligned,maxHeight,firstPeak:max(3,7),firstLow:min(6.5,8.5),secondPeak:max(8.5,12.5),secondLow:min(11.6,13.85),waves:roll.stats(),volume:w.budget()}
console.log(JSON.stringify(stats))
assert(minH>=0&&Number.isFinite(peakStep))
assert(w.budget().largest<=.430001&&Math.abs(w.budget().residual)<1e-7)
if(!process.argv[3]&&inlet===.91){
 assert(stats.firstPeak>1.65&&stats.secondPeak>1.65)
 assert(stats.firstLow<.5&&stats.secondLow<.5)
 assert(jumps===0)
 assert(contact>50&&aligned/contact>.90)
 assert(w.budget().infiltrated>0)
}
