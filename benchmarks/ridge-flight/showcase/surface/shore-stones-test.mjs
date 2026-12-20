import test from 'node:test'
import assert from 'node:assert/strict'
import {createRegion} from '../region.mjs'
import {shoreStoneTile,stoneWindow,stoneFootprint,STONE_FLOATS,STONE_TILE,CONTACT_SIDE} from './shore-stones.mjs'

const rock=createRegion(undefined,'rocky')
const i=Math.floor(2180/STONE_TILE),z0=rock.shoreZ(2180)+14,j=Math.floor(z0/STONE_TILE)
test('coastal stones are world anchored, partially buried and small enough to step over',()=>{
  const data=shoreStoneTile(rock,i,j)
  assert.ok(data?.length>STONE_FLOATS)
  assert.deepEqual(data,shoreStoneTile(rock,i,j))
  for(let k=0;k<data.length;k+=STONE_FLOATS){
    const [x,y,z,r,c,s,h,w]=data.subarray(k,k+8)
    const ground=rock.heightAt(x,z)
    assert.ok(y<ground&&y+h>ground)
    assert.ok(h<=.144&&h<r&&w<=r)
    assert.ok(Math.abs(c*c+s*s-1)<1e-6)
  }
  assert.equal(shoreStoneTile(rock,i,120),null)
})
test('stone footprint crosses positive and negative tile boundaries continuously',()=>{
  const read=(a,b)=>a===-1&&b===0?new Float32Array([0,.5,8,.2,1,0,.08,.16,0,0,0,0]):null
  const a=stoneFootprint(-1,0,read),b=stoneFootprint(0,0,read)
  const k=(CONTACT_SIDE/2)*CONTACT_SIDE
  assert.ok(a[k+CONTACT_SIDE-1]>240&&b[k]>240)
  assert.equal(stoneFootprint(1,0,read),null)
})
test('shore buffers are reused across turns and disposed exactly once',()=>{
  const buffers=new Set()
  const shore=stoneWindow(rock,()=>{
    const b={destroy:()=>assert.ok(buffers.delete(b))}
    buffers.add(b);return b
  })
  const pose=[2180,4,z0]
  const patch=shore.prepare(pose)
  assert.ok(patch.total>500)
  assert.equal(shore.prepare([2180,52,z0]),null)
  assert.equal(shore.prepare(pose).active,patch.active)
  for(let k=0;k<62;k++){
    const x=2180+k*16
    const next=shore.prepare([x,3,rock.shoreZ(x)+14])
    assert.ok(next.active.every(page=>buffers.has(page.buffer)))
    assert.ok(shore.stats().pages<=384)
  }
  shore.dispose();assert.equal(buffers.size,0)
})
