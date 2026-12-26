// node qa/arrival31.cjs [src/workerJS or trusted standalone page]
// Check gain and carrier separately. No GPU or display timing is involved.
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const text=fs.readFileSync(process.argv[2]||'src/workerJS','utf8')
const embedded=text.match(/^const workerJS=(.*);$/m)
const source=embedded?JSON.parse(embedded[1]):text
let packet
const sink={postMessage(data){packet=data}}
const send=data=>sink.onmessage({data})
const {w,DT,NZ,swellChart}=new Function('self',source+';return {w,DT,NZ,swellChart}')(sink)
const first=.91,high=1.43,low=.49,gate=89
const start=500,change=start+300
const delayed=(tick,k)=>tick-Math.round(Math.max(0,7-.1*(k-gate))/DT)
const sourceAt=tick=>tick<=start?first:tick<=change
  ?high+(first-high)*Math.exp(-(tick-start)*DT/1.3)
  :low+(sourceAt(change)-low)*Math.exp(-(tick-change)*DT/1.3)
const input=tick=>tick<=start?first:tick<=change?high:low
const close=(got,want,eps=1e-10)=>{
  if(!(Math.abs(got-want)<eps))assert.fail(`got ${got}, expected ${want}`)
}
const reference=swellChart({...w.opt,first})
let probes=0
function verify(tick,field,inlet){
  const seconds=tick*DT
  close(inlet,sourceAt(delayed(tick,gate)))
  for(const k of [0,1,29,79,88,89,90,117,149,158,159,160,319]){
    const strength=sourceAt(delayed(tick,k))
    for(let j=0;j<NZ;j++){
      const carrier=reference.read(seconds+.1*(k-gate),j)
      close(field[k*NZ+j],strength*carrier,6e-8)
      probes++
    }
  }
}
// Multiple choices before startup set the initial condition immediately.
// Two further commands are in flight together and must reach the gate in order.
send({wave:1.17})
send({wave:first})
let rise=0,fall=0,last=first,peakResidual=0
for(let tick=10;tick<=change+1800;tick+=10){
  if(packet)send({buffer:packet.buffer})
  send({tick})
  assert.equal(packet.tick,tick)
  verify(tick,packet.swell,packet.inlet)
  assert.equal(w.opt.first,packet.inlet)
  assert(packet.sites.every(Number.isFinite))
  peakResidual=Math.max(peakResidual,Math.abs(packet.mass.residual))
  if(!rise&&packet.inlet>last)rise=tick
  if(!fall&&packet.inlet<last)fall=tick
  last=packet.inlet
  if(tick===start||tick===change){
    send({wave:input(tick+1)})
    assert.equal(w.opt.first,last)
  }
}
assert.equal(rise,start+Math.round(7/DT)+10)
assert.equal(fall,change+Math.round(7/DT)+10)
assert(peakResidual<1e-7)
// Exercise multiple history wraps, the full negative tail and convergence.
const opt={...w.opt,first},chart=swellChart(opt)
for(let tick=1;tick<=10000;tick++){
  opt.first=chart.drive(input(tick))
  if(tick%137===0||tick===10000)verify(tick,chart.publish(tick*DT),opt.first)
}
close(opt.first,low)
console.log('PASS initial forcing, split commands, 7 s to inlet, 8.9 s tail and equilibrium.',
 {probes,peakResidual})
