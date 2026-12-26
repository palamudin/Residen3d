// Node 24. Compare a trusted pair of releases, including repeated seeks.
const fs=require('node:fs'),assert=require('node:assert/strict')
function worker(file) {
 const worker=JSON.parse(fs.readFileSync(file,'utf8').match(/^const workerJS=(.*);$/m)[1])
 return Function('self',worker+';return {opt:w.opt,chart:swellChart(w.opt),incoming}')({})
}
const a=worker(process.argv[2]||'source.html'),b=worker(process.argv[3]||'ready/Camp-Mlaska-26.html')
let samples=0,extrapolation=0,peak=0
for(const time of [0,1.21,1.22,7.85,9.35,14.8,68.912,12.4,50.3,14971.055,14.8,0,300,19.2]){
 let left=a.chart.publish(time),right=b.chart.publish(time)
 assert.equal(right.length,320*40)
 assert.deepEqual(left,right)
 samples+=left.length
 for(const k of [0,1,55,236,280,317,319]){
  for(let j=0;j<40;j++){
   const actual=right[k*40+j]
   const expect=b.opt.first*b.chart.read(time+.1*(k-89),j)
   peak=Math.max(peak,Math.abs(actual-expect))
   extrapolation++
  }
 }
}
assert(peak<1e-6)
console.log('PASS. Central chart samples bit-identical',samples,'extended timing probes',extrapolation,'peak absolute error',peak)
