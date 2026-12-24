// Run node qa/interpolate.cjs. Optional --solver also exercises a real fold.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const make=Function(source('pacing.js')+'\nreturn makeShoreSampler')()
const wave=513*41*32,loose=28672*32,bins=96*56*16*2,rafts=bins+3072*20*4+8192
const gravel=wave+288*40,base=gravel+loose,rec=base+bins,bend=rec+3072*48
const sample=make(wave,loose,rafts)
function packet(tick,v){
 const buffer=new ArrayBuffer(base+rafts+32768)
 const bytes=new Uint8Array(buffer)
 bytes[wave]=100*v;bytes[base]=1+v;bytes[base+rafts-1]=9+v;bytes[base+rafts]=80*v
 new Float32Array(buffer,0,8).set([1,2*v,3+.25*v,v,4*v,v?255*256:255,6*v,7*v])
 new Float32Array(buffer,gravel,8).set([v,v,v,1,2,3,4*v,5])
 new Float32Array(buffer,rec,24).set([.125*v,0,1,1,1,0,0,1,.2,1,0,0, .1*v,0,1,1,1,0,0,1,.6*v,1,0,0])
 new Float32Array(buffer,bend,1)[0]=2*v
 const sites=Float32Array.of(1+.25*v,0,1,1,2,0, 6*v,v,v,v,v,v, 4*v,0,1,1,2,0)
 return {tick,buffer,sites,surge:v,stones:2*v}
}
const a=packet(8,0),b=packet(10,1),saved=structuredClone([a,b])
const p=sample(a,b,8.5),f=new Float32Array(p.buffer),u=new Uint8Array(p.buffer)
assert.deepEqual([p.tick,p.surge,p.stones],[8.5,.25,.5])
assert.deepEqual([...f.slice(0,8)],[1,.5,3.0625,.25,1,191+256*64,1.5,1.75])
assert.deepEqual([u[wave],u[base],u[base+rafts-1],u[base+rafts]],[25,1,9,20])
assert.deepEqual([...f.slice(gravel/4,gravel/4+8)],[.25,.25,.25,1,2,3,1,5])
assert.deepEqual([f[rec/4],f[bend/4],f[rec/4+12]],[.03125,.5,0])
assert.deepEqual([p.sites[0],p.sites[6],p.sites[9],p.sites[12]],[1.0625,6,.25,0])
f[0]=123 // emulate grid.fit
assert.deepEqual(sample(a,a,8),a)
assert.deepEqual(sample(a,b,10),b)
assert.deepEqual([a,b],saved)
assert.equal(p.sites[0],1.0625)
new Float32Array(b.buffer)[8*512+2]=3 // distant extreme motion must not freeze this lane
assert.equal(new Float32Array(sample(a,b,8.5).buffer)[1],.5)
assert.equal(new Float32Array(sample(a,b,9.5).buffer)[1],1.5)
console.log('PASS  packed film, contacts, carriers, stone pose, wetness, silt, remap and source isolation')
if(process.argv.includes('--solver')){
 let result
 const self={postMessage:p=>{result=structuredClone(p)}}
 Function('self',source('solver.js'))(self)
 const run=tick=>{while(!result||result.tick<tick)self.onmessage({data:{wave:.91,tick}});return result}
 const x=run(915),y=run(920),r=sample(x,y,917)
 const A=new Float32Array(x.buffer),B=new Float32Array(y.buffer),C=new Float32Array(r.buffer)
 for(let i=0;i<wave/4;i+=8){
   for(const k of [1,2,3,4,6,7])assert(Math.abs(C[i+k]-(.6*A[i+k]+.4*B[i+k]))<1e-6)
 }
 assert.notDeepEqual(new Uint8Array(r.buffer,0,wave),new Uint8Array(x.buffer,0,wave))
 assert.notDeepEqual(new Uint8Array(x.buffer,0,wave),new Uint8Array(y.buffer,0,wave))
 console.log('PASS  solver packets at 915 and 920, continuous across the former chart change')
}
