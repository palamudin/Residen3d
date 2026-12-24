// Run node qa/reentry.cjs [--solver] from the Mlaska directory.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
const engine=read('engine.js')
const make=Function(engine.slice(engine.indexOf('function shoreJets()'),engine.indexOf('function shoreGrid()'))+'\nreturn shoreJets')()
function surface(h,fold=false){
 const vertices=new Float32Array(41*513*8)
 for(let i=0;i<41*513;i++){
  const j=i%513,k=i*8
  vertices[k]=(Math.floor(i/513)-20)*.60
  vertices[k+2]=-4.8+.04*Math.fround(j<48?j:j<384?48+(j-48)/3:160+(j-384)*127/128)
  vertices[k+4]=h
  if(fold&&j>240&&j<330){
   // Three intersections at u=0. The highest sheet owns this landing.
   vertices[k+2]=j<=270?(j-255)*.02:j<=300?(285-j)*.02:(j-315)*.02
   vertices[k+1]=j<=270?.18:j<=300?.18*(300-j)/30:0
  }
 }
 return vertices.buffer
}
const pulse=new Float32Array(40*24),off=pulse.slice()
for(let j=2;j<38;j++)pulse.set([0,0,2.1,1,.14,0],24*j)
function splash(h,hz,fall=0){
 const jets=make(),buffer=surface(h)
 assert.equal(jets.data.length,6144*8)
 jets.emit({tick:0,buffer,sites:pulse})
 assert(jets.count>0)
 const original=jets.data.slice(0,jets.count*8)
 // Pause and redraw at identical simulation time.
 jets.emit({tick:0,buffer,sites:off})
 assert.deepEqual(jets.data.slice(0,jets.count*8),original)
 let hits=0
 const step=200/hz,armed=new Set()
 const frames=[buffer,buffer.slice(0)]
 for(let n=1;n<=hz;n++){
  const tick=n*step,b=frames[n%2]
  if(fall){
   const a=new Float32Array(b)
   for(let i=1;i<a.length;i+=8)a[i]=-fall*tick/200
  }
  jets.emit({tick,buffer:b,sites:off})
  const a=jets.data
  for(let m=0;m<jets.count*8;m+=8){
   const t=a[m+3]
   if(t===0)continue
   const tag=t+','+a[m+4]
   if(armed.has(tag))continue
   armed.add(tag);hits++
   // A returning child must never emit. Match each launch to an original
   // parent's descending filament tip, including its radius-dependent drag.
   let found=false
   for(let j=0;j<original.length;j+=8){
    const r=original[j+7],drag=Math.min(3.4,.004/Math.max(.0005,r)),flight=t/(1+drag*t)
    const x=original[j]+original[j+4]*flight,y=original[j+1]+original[j+5]*flight-4.905*t*t
    const z=original[j+2]+original[j+6]*flight
    if(Math.hypot(x-a[m],z-a[m+2])>.0001||Math.abs(y+fall*t)>.0002)continue
    assert(original[j+5]/(1+drag*t)**2-9.81*t< -fall)
    assert(a[m+7]<.441*r&&a[m+5]>0)
    assert(Math.abs(a[m+1]+fall*t-1.1*a[m+7])<.0001)
    found=true;break
   }
   assert(found,'missing primary impact')
  }
 }
 assert.equal(jets.count,0)
 assert.equal(hits,jets.secondary)
 assert(hits<=5*original.length/8)
 return [...armed].sort()
}
const wet=splash(.10,120)
assert(wet.length>0)
for(const hz of [40,60,144,240])assert.deepEqual(splash(.10,hz),wet)
assert.equal(splash(.0018,120).length,0)
assert.equal(splash(.10,120,4).length,0)
assert(splash(.10,120,-.27).length>0)
const folded=make()
folded.emit({tick:0,sites:pulse,buffer:surface(.10,true)})
assert(folded.count>0)
for(let i=0;i<folded.count;i++)assert(folded.data[i*8+1]>.18,'missed upper face')
console.log('PASS  wet landing, dry bed, receding water, folded lip, single generation, 40–240 Hz and pause')
if(process.argv.includes('--solver')){
 const {w,sites,advanceTo,snapshot}=Function(read('solver.js')+'\nreturn {w,sites,advanceTo,snapshot}')()
 w.opt.first=w.opt.power=.91
 const jets=make(),rows=[surface(0),surface(0)]
 let peak=0
 for(let i=550;i<=950;i+=5){
  advanceTo(i)
  const profile=snapshot(new Float32Array(rows[(i/5)%2]))
  jets.emit({tick:i,buffer:profile.buffer,sites:sites.slice()})
  assert(jets.count<=6144)
  peak=Math.max(peak,jets.count)
  for(let j=0;j<jets.count*8;j++)assert(Number.isFinite(jets.data[j]))
 }
 assert(peak>0&&jets.secondary>0)
 console.log('PASS  solved swash',{peak,children:jets.secondary})
}
