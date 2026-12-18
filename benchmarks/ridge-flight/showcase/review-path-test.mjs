import assert from 'node:assert/strict'
import test from 'node:test'
import {createRegion} from './region.mjs'
import {flightDomain} from './world-flight.mjs'
import {reviewSequence,REVIEW_CASES} from './review-path.mjs'
import {replayer} from '../flight/tape.mjs'
test('three coherent review cuts use the actual controller, reliably exercise high/near/water regimes and never touch ground',()=>{
  const region=createRegion(),domain=flightDomain(region,1,true,true),height=(x,z)=>Math.max(0,region.heightAt(x,z))
  let seenIn={}; const result=[]
  for(const route of REVIEW_CASES){
    const proof=reviewSequence(route.id,domain,height),again=replayer(proof.tape,height,domain)
    assert.equal(proof.final.contactTicks,0)
    assert.ok(proof.final.pulses>0)
    assert.deepEqual(proof.sequence.filter(f=>f.capture).map(f=>f.tick),route.checkpoints)
    const seen=seenIn[route.id]=new Set(),heightList=[]
    for(const f of proof.sequence){
      assert.deepEqual(again.advance(f.tick),f.pose)
      seen.add(region.ecology(f.pose[0],f.pose[2]).biome)
      heightList.push(f.agl)
    }
    assert.ok(proof.final.position[0]!==proof.tape.start.x||proof.final.position[2]!==proof.tape.start.z)
    result.push([route.id,Math.min(...heightList),Math.max(...heightList)])
  }
  assert.ok(seenIn.uplands.has('upland')&&seenIn.woodland.has('woodland')&&seenIn.sea.has('water'))
  assert.ok(result.find(q=>q[0]==='woodland')[1]<10)
})
