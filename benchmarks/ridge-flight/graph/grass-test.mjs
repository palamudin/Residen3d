import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createResidentGrass} from './grass-bridge.mjs'
import {transformRidgeGrass} from './grass-transform.mjs'

const raw=new URL('../vendor/ridge/src/coast/meadow.js',import.meta.url)
const wasm=new URL('./grass.wasm',import.meta.url)

test('Residen3d grass preserves exact author blades and flowers at seven addresses on three substrates',{skip:!existsSync(raw)},async()=>{
  const original=readFileSync(raw,'utf8').replaceAll('\r\n','\n')
  // This unit test doesn't instantiate a GPU or render. Reuse the exact author
  // tile function, no fake reference generator; shader is not used by this call.
  const w=transformRidgeGrass(original)
    .replace("from 'three'",'from '+JSON.stringify(import.meta.resolve('three')))
    .replace("import source from './meadow.wgsl?raw'",'const source="not used by tile generation";')
  const {growTile}=await import('data:text/javascript;base64,'+Buffer.from(w).toString('base64'))
  const c=await createResidentGrass(readFileSync(wasm))
  const addresses=[[0,0],[0,10],[-3,22],[-4,49],[25,415],[40,600],[25,-45]]
  const surfaces=[()=>40,(x,z)=>18+Math.sin(x)*.08+Math.cos(z)*.09,(x,z)=>x<0||z<0?-Infinity:10+((x+z)%3)*.020]
  let bladeCount=0,flowerCount=0
  for(const f of surfaces)for(const [east,north] of addresses){
    const field={Meadow:f,Headland:f,Harbour:f}
    const expected=growTile(east,north,field),actual=growTile(east,north,field,c)
    assert.deepEqual(actual.blades,new Float32Array(expected.blades))
    assert.deepEqual(actual.flowers,new Float32Array(expected.flowers))
    bladeCount+=actual.blades.length/8;flowerCount+=actual.flowers.length/8
  }
  assert.ok(bladeCount>10000&&flowerCount>1000)
  assert.equal(c.generated,21)
  assert.throws(()=>c.grow(1.5,0),/Invalid/)
  assert.throws(()=>transformRidgeGrass('fake'),/anchor/)
})
