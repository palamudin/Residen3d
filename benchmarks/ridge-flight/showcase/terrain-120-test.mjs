import test from 'node:test'
import assert from 'node:assert/strict'
import {createTerrainPager} from './cells.mjs'

// Cheap immutable terrain makes large camera cuts, all-visible and empty
// views practical without any renderer or externally installed dependencies.
const region={
  ground:(x,z)=>Math.sin(x*.003)+Math.cos(z*.002),
  normalAt:()=>[0,1,0],
  ecology:(x,z,y)=>({grass:y,sand:x,rock:z,trees:.1,moisture:.3,shrubs:.4})
}
const box=(x,z)=>[.0005,0,0,0,0,0,.0001,0,0,.0005,0,0,-x*.0005,-z*.0005,.5,1]
const mirror=m=>m.map((v,i)=>i>=4&&i<8?-v:v)
for(const tileReuse of [false,true])test('Pager parity over cuts and budgeted seams, tile reuse '+tileReuse,()=>{
  function lane(performance120){
    const uploads=[],releases=[]
    const pager=createTerrainPager(region,{performance120,tileReuse,vertexBudget:6000,
      upload(g){uploads.push(g);return [g.id,g.lod,g.mask]},release:r=>releases.push(r)})
    return {pager,uploads,releases}
  }
  const a=lane(false),b=lane(true)
  for(const [x,z,warm,count] of [[0,0,true,2],[750,0,false,1],[6400,-7200,false,2],[6400,-7200,true,2],
    [2000,6500,false,0],[-9000,8000,false,2],[-9000,8000,true,2],[-9000,8000,false,2],[9000,9000,true,1]]){
    const view=box(x,z),clips=count?[view,mirror(view),box(-x,-z)]:[]
    const step=({pager})=>pager.plan(x,z,clips,{warm,viewCount:count})
    const before=b.pager.prefetchStats?.().generatedAhead
    assert.deepEqual(step(a),step(b))
    assert.deepEqual(a.releases,b.releases)
    assert.deepEqual(a.uploads,b.uploads)
    if(tileReuse){
      assert.deepEqual(a.pager.sampleStats(),b.pager.sampleStats())
      const next=b.pager.prefetchStats()
      if(before>0)assert.ok(next.generatedAhead-before<=96)
      assert.ok(next.peakSlots<=next.slots)
    }
    for(const pool of [a,b])pool.uploads.length=pool.releases.length=0
  }
  assert.throws(()=>b.pager.plan(0,0,[],{viewCount:1}),/view count/)
  a.pager.dispose();b.pager.dispose()
  assert.deepEqual(a.releases,b.releases)
})
