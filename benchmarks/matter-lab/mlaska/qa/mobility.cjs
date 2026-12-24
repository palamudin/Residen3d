// Check response to the actual Counterflow train, including periods of backwash.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const solver=fs.readFileSync(__dirname+'/../solver.js','utf8')
const {w,advanceTo,mobile}=vm.runInThisContext('(()=>{'+solver+'\nreturn {w,advanceTo,mobile}})()')
let start=mobile.out.slice(),prev=start.slice(),seen=new Uint8Array(start.length/8)
let maxStep=0,peakMoving=0,minMoving=1e6,peak=0,toward=0,away=0,maxTravel=0,count=0,stopped=0
let samples=[]
for(let frame=1;frame<=480;frame++){
 advanceTo(frame*5)
 let v=mobile.out,x=mobile.read()
 assert.ok(Number.isFinite(x.stones)&&x.stones>=0&&x.stones<=1)
 if(frame%20===0)samples.push({t:w.t,...x})
 peakMoving=Math.max(peakMoving,x.active);minMoving=Math.min(minMoving,x.active)
 peak=Math.max(peak,x.stones)
 for(let j=0;j<v.length;j+=8){
  let dx=v[j]-start[j],dz=v[j+2]-start[j+2],step=v[j+2]-prev[j+2]
  let travel=Math.sqrt(dx*dx+dz*dz)
  // Pocket size falls with grain diameter. Include a small allowance
  // for erosion, the slanted beach and the first 12 s of transport.
  const diameter=2*v[j+3],bound=diameter>=.038?.022:diameter>=.021?.29:.41
  assert.ok(travel<bound&&Number.isFinite(v[j+1]+v[j+6]),[diameter,travel,bound])
  maxTravel=Math.max(maxTravel,travel)
  maxStep=Math.max(maxStep,Math.abs(step))
  if(travel>.002&&!seen[j/8]){seen[j/8]=1;count++}
  if(step>.0002)toward++
  if(step<-.0002)away++
  if(seen[j/8]&&Math.abs(step)<.00001)stopped++
 }
 prev.set(v)
}
assert.ok(toward>1000&&away>1000&&stopped>500&&count>1000&&maxStep<.030&&maxTravel>.069&&peakMoving>5000)
console.log(JSON.stringify({seconds:w.t,mobile:start.length/8,count,peakMoving,minMoving,maxTravel,maxStep,peak,toward,away,stopped,samples},null,2))
