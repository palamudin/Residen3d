// Run the exact shipped solver in a private context. No graphics or browser required.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const source=fs.readFileSync(__dirname+'/solver.js','utf8')
const n=Number(process.argv[2]||60)
const metrics=vm.runInThisContext(source+`
let crestCount=[],maxResidual=0,ret=0,maxCFL=0;
const packet=new Float32Array(8*41*513)
for(let tick=100;tick<=${Math.ceil(n*200)};tick+=100){
 advanceTo(tick);snapshot(packet)
 if(!packet.every(Number.isFinite)||!w.h.every(h=>h>=0&&Number.isFinite(h)))throw Error('Invalid field at '+tick)
 const m=w.budget()
 maxResidual=Math.max(maxResidual,Math.abs(m.residual));maxCFL=Math.max(maxCFL,m.largest)
 ret=Math.max(ret,...w.loads)
 if(tick%1000===0)crestCount.push(roll.stats().large)
}
;({seconds:w.t,maxResidual,maxCFL,peakLoad:ret,breakingLaneEvents:roll.stats().large,crestCount,budget:w.budget()})`)
console.log(JSON.stringify(metrics,null,2))
assert.ok(metrics.maxCFL<=.430001)
assert.ok(metrics.maxResidual<1e-5)
if(n>12){assert.ok(metrics.breakingLaneEvents>40);assert.ok(metrics.budget.reaction>0)}
