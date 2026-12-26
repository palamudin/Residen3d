// Drive a complete 600x cycle through the hosted worker at its normal 200 Hz.
// Check signs at both crossings, contact finiteness, cadence and water budget.
const fs=require('node:fs'), assert=require('node:assert/strict')
const html=fs.readFileSync(process.argv[2],'utf8')
const js=JSON.parse(html.match(/^const workerJS=(.*);$/m)[1])
let packet
const scope={postMessage(data){packet=data}}
const w=new Function('self',js+';return w')(scope)
const send=data=>scope.onmessage({data})
send({wave:.91,entrainment:1})
send({sea:{speed:600,extent:.08,breeze:.27,activity:.62}})
let residual=0,prev=0,up=0,down=0
const levels=[-.08,0,.08,0]
for(let tick=6;tick<=14904;tick+=6){
 if(packet)send({buffer:packet.buffer})
 send({tick})
 assert.equal(packet.tick,tick)
 const [height,flow]=packet.tide
 assert(Math.abs(height-prev)<.00021)
 assert(Math.abs(height)<.08001)
 assert(packet.tide.every(Number.isFinite)&&packet.sites.every(Number.isFinite))
 residual=Math.max(residual,Math.abs(packet.mass.residual))
 if(flow>.55) up++
 if(flow<-.55) down++
 if(!(tick%3726)){
  const k=tick/3726
  console.log('Quarter',k,'metres',height.toFixed(4),'flow',flow.toFixed(3),'volume',w.volume().toFixed(4))
  assert(Math.abs(height-levels[k-1])<1e-7)
  if(k===2)assert(flow>.65)
  if(k===4)assert(flow<-.65)
 }
 prev=height
}
assert(up>200&&down>200&&residual<1e-7)
console.log('PASS full 74.52-second cycle with breaking waves. Peak mass residual',residual)
