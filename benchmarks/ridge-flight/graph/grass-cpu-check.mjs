// Narrow CPU serialization/placement diagnostic. This is not the route, not a
// browser, not a GPU benchmark. Run in an otherwise quiet Node.js process.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {growTile} from '../vendor/ridge/src/coast/meadow.js?resident-bench'
import {createResidentGrass} from './grass-bridge.mjs'
const c=await createResidentGrass(readFileSync(new URL('./grass.wasm',import.meta.url)))
const fine=(x,z)=>15+.07*Math.sin(x*.9)+.13*Math.cos(z*.5)
const heights={Meadow:fine,Headland:fine,Harbour:fine}
const tiles=Array.from({length:120},(_,i)=>[i%11-5,Math.floor(i/11)+43])
function work(mode,hash){
  let count=0
  for(const [x,z] of tiles){
    const {blades,flowers}=growTile(x,z,heights,mode==='resident'?c:null)
    for(const entries of [blades,flowers]){
      // The final typed payload is part of the original JS preparation cost.
      const data=entries instanceof Float32Array?entries:new Float32Array(entries)
      count+=data.length/8
      if(hash)hash.update(new Uint8Array(data.buffer,data.byteOffset,data.byteLength))
    }
  }
  return count
}
const stock=createHash('sha256'),resident=createHash('sha256')
const instances=work('stock',stock)
assert.equal(work('resident',resident),instances)
const input=stock.digest('hex')
assert.equal(resident.digest('hex'),input)
for(const path of ['stock','resident','resident','stock'])work(path)
const data=[]
for(const mode of ['stock','resident','resident','stock','resident','stock','stock','resident']){
  globalThis.gc?.()
  const a=performance.now(),n=work(mode),ms=performance.now()-a
  assert.equal(n,instances)
  data.push({mode,ms})
}
console.log(JSON.stringify({scope:'Cloud Node.js diagnostic: exact seeded output of 120 synthetic terrain tiles, CPU placement/packet preparation only; not route CPU/GPU/FPS',runtime:process.versions.node,typedPayloadSha256:input,instancesPerRun:instances,warmupPasses:4,gcBeforeRuns:!!globalThis.gc,data},null,2))
