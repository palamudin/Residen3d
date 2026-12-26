// Exercise the shipped tide/season controls through the live worker.
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync(process.argv[2],'utf8'),code=JSON.parse(html.match(/^const workerJS=(.*);$/m)[1])
const sky=html.slice(html.indexOf('let calendarMonth='),html.indexOf('function localSun('))
const smooth=(a,b,v)=>{let x=Math.max(0,Math.min(1,(v-a)/(b-a)));return x*x*(3-2*x)}
const climate=new Function('smooth',sky+';return (m,...a)=>{calendarMonth=m;return marineState(...a)}')(smooth)
const peak=climate(7,14,0,0,4),dusk=climate(7,19.5,0,0,4),winter=climate(1,14,0,0,4)
assert(peak.activity>.90&&dusk.activity===0&&winter.activity<.01)
assert(climate(4,14,0,0,4).bloom>peak.bloom)
let packet
const sink={postMessage(x){packet=x}}
const {w,silt}=new Function('self',code+';return {w,silt}')(sink),send=data=>sink.onmessage({data})
send({wave:.48});send({sea:{...peak,speed:0,seek:0,extent:.1}})
function sample(){
 let fine=0,sand=0,count=0
 for(let k=0;k<128*128;k++){
  const z=(Math.floor(k/128)+.5)*.5-54
  if(z<-5){fine+=silt.out[2*k]/255;count++}
  if(z>-5)sand+=silt.out[2*k+1]/255
 }
 return {height:w.opt.level,current:w.opt.current,volume:w.volume(),sand,fine:fine/count}
}
let largest=0,before=0,rise,fall,settled,high,low,grain=0
for(let tick=10;tick<=4000;tick+=10){
 if(packet) send({buffer:packet.buffer})
 send({tick})
 assert.equal(packet.tick,tick)
 assert(Math.abs(packet.tide[0]-before)<.0024)
 assert(Math.abs(packet.tide[0])<=.10001)
 assert(packet.tide.every(Number.isFinite))
 assert.equal(packet.tide[0],w.opt.level)
 largest=Math.max(largest,Math.abs(packet.mass.residual))
 before=packet.tide[0]
 if(tick===600)rise=sample()
 if(tick===1200){high=sample();send({sea:{...dusk,seek:180}})}
 if(tick===2200)fall=sample()
 if(tick===3300)low=sample()
 if(tick===4000)settled=sample()
 grain=Math.max(grain,sample().sand)
}
console.log({peak,dusk,winter,rise,high,fall,low,settled,largest})
assert(Math.abs(high.height-.10)<1e-6&&Math.abs(low.height+.10)<1e-6)
assert(rise.current>.35&&fall.current<-.6&&Math.abs(settled.current)<.002)
assert(high.volume>low.volume)
assert(settled.fine<high.fine*.6)
assert(grain>.5)
assert(largest<1e-7)
console.log("PASS: high ↔ low through the active inlet, dusk settling, signed flow, suspended sand and water budget.")
