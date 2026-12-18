import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {neutralSdr,presentLinear} from '../grade.mjs'

test('one shared neutral grade leaves TAA history linear and rolls off SDR highlights without clipping foliage eagerly',()=>{
  const source=readFileSync(new URL('../../vendor/ridge/src/coast/temporal.wgsl',import.meta.url),'utf8')
  const mapped=presentLinear(source)
  assert.ok(mapped.includes('vec4f(neutralSdr(result),1.),vec4f(result,linearDepth)'))
  assert.throws(()=>presentLinear(mapped),/output anchor changed/)
  assert.deepEqual(neutralSdr([0,0,0]),[0,0,0])
  let last=0
  for(const x of [.01,.04,.18,.5,.6,.7,1,1.5,2,4,8]){
    const [red,green,blue]=neutralSdr([x,x,x])
    assert.equal(red,green);assert.equal(green,blue);assert.ok(red>last&&red<=1);last=red
  }
  const green=neutralSdr([.18,.32,.05])
  assert.ok(green[1]>green[0]&&green[0]>green[2])
  const pale=neutralSdr([9.5,10,9.2])
  assert.ok(Math.max(...pale)-Math.min(...pale)<.05)
})
