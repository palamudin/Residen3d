import assert from 'node:assert/strict'
import test from 'node:test'
import {createRegion} from '../region.mjs'
import {formFactor,buildLinks,buildTerrainTransport,radianceSolution,lightOrigin} from './transport.mjs'

test('two-bounce transport transfers colour from an offscreen caster and respects a blocker',()=>{
  const make=(p,n,albedo,emission=[0,0,0])=>({p,n,area:4,sky:0,sun:0,albedo,emission})
  const patches=[make([0,1,0],[1,0,0],[.8,.8,.8]),make([2,0,0],[0,1,0],[.8,.8,.8]),
    make([4,1,0],[-1,0,0],[.85,.04,.02],[2,.06,.018])]
  assert.ok(formFactor(patches[1],patches[2])>0)
  const link=buildLinks(patches,i=>i===0?[1]:i===1?[2]:[],4)
  const result=radianceSolution(patches,link)
  assert.deepEqual(result.bounce1[0],[0,0,0])
  assert.ok(result.bounce2[0][0]>0&&result.bounce2[0][0]>25*result.bounce2[0][1])
  assert.deepEqual(radianceSolution(patches,buildLinks(patches,()=>[0,1,2],4,()=>false)).indirect[0],[0,0,0])
})
test('planar coplanar emitters do not inject false terrain direct/bounce light',()=>{
  const site=(x)=>({p:[x,0,0],n:[0,1,0],area:4,albedo:[.8,.8,.8]})
  assert.equal(formFactor(site(0),site(3)),0)
})
test('real 20 km world has a stable world-space GI page, bounded energy and nonuniform indirect',t=>{
  const region=createRegion(),origin=lightOrigin(-840,6860)
  const a=buildTerrainTransport(region,origin,{flora:true})
  const b=buildTerrainTransport(region,lightOrigin(-838,6858),{flora:true})
  assert.deepEqual(a.site,b.site);assert.deepEqual(a.links,b.links)
  const out=radianceSolution(a.patches,a)
  let positive=0,min=Infinity,max=0,blocked=0
  assert.ok(a.count>a.base)
  for(let i=0;i<a.base;i++){
    let energy=0
    for(let k=0;k<a.maxLinks;k++)energy+=a.weight[i*a.maxLinks+k]
    assert.ok(energy<=.821)
    const b=out.indirect[i]
    const lum=.2126*b[0]+.7152*b[1]+.0722*b[2]
    if(lum>1e-5)positive++
    min=Math.min(min,lum);max=Math.max(max,lum)
    blocked+=1-a.patches[i].sun
  }
  assert.ok(positive>100&&max-min>.005&&blocked>0)
  t.diagnostic(JSON.stringify({patches:a.patches.length,positive,min,max,shadowedDonors:blocked}))
})
