// Run on the trusted built page. Model the controls outside of the renderer.
'use strict'
const assert=require('node:assert/strict')
const page=require('node:fs').readFileSync(process.argv[2]||'Camp-Mlaska-31.html','utf8')
function part(start,end,expose) {
 const a=page.indexOf(start),b=page.indexOf(end,a)
 assert(a>0&&b>a)
 return new Function(page.slice(a,b)+'\nreturn {'+expose+'}')()
}
const {foamNames,inspectFoam}=part('const foamNames=','async function boot(){','foamNames,inspectFoam')
const menu=page.match(/<select id="foamView"[^>]*>([\s\S]*?)<\/select>/)[1]
const ids=Array.from(menu.matchAll(/<option value="(\d+)"/g),m=>+m[1])
assert.deepEqual(ids.slice().sort((a,b)=>a-b),Array.from({length:19},(_,i)=>i))
assert.equal(foamNames.length,ids.length)
for(const id of ids){
 assert(foamNames[id].length>8)
 for(const mask of [false,true])for(const flume of [false,true]){
  const view=inspectFoam(id,mask,flume)
  const eligible=[0,1,2,3,6,7,8,9,10,15].includes(id)
  assert.equal(view.canMask,eligible)
  assert.equal(view.code,id+(eligible&&mask?32:0))
  const flags=['beach','rocks','near','far'].map(k=>!!view[k])
  const expected=id===0&&!mask?[true,true,flume,flume]:[11,12,13,14].map(n=>n===id)
  assert.deepEqual(flags,expected)
 }
}
const {waveForcing,windSeaState}=part('function waveForcing(','function mlaskaSpectrum(','waveForcing,windSeaState')
assert.equal(waveForcing(1,1,.91),.91)
for(let preset=0;preset<=8;preset++){
 assert.equal(waveForcing(preset,0,.7),.7)
 const values=[.62,1,1.32].map(trim=>waveForcing(preset,trim,.7))
 assert(values[0]<values[1]&&values[1]<values[2]&&values[0]>=.25&&values[2]<=1.55)
}
function gust(rate){
 const sample=windSeaState()
 sample(0,1.1)
 assert.deepEqual(sample(0,13),[1.1,1.1,1.1])
 for(let i=1;i<rate;i++)sample(i/rate,13)
 const out=sample(1,13)
 assert(out[0]>out[2]&&out[2]>out[1]&&out[1]>1.1)
 assert.deepEqual(sample(1,0),out)
 return out
}
const a=gust(60),b=gust(120)
a.forEach((n,i)=>assert(Math.abs(n-b[i])<1e-10))
console.log('PASS all 19 layers, mask and spray isolation, 9 swell presets, manual override, pause and 60/120 Hz wind response.')
