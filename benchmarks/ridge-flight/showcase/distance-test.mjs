import test from 'node:test'
import assert from 'node:assert/strict'
import {createRegion,LODS,WORLD} from './region.mjs'
import {seamGrid,seamIndices,cellMesh,createTerrainPager,planCells} from './cells.mjs'
import {distanceStream} from './distance-stream.mjs'

test('all 80 shared seam index buffers reproduce every original attribute in draw order',()=>{
  const region=createRegion(undefined,'rocky')
  for(let l=0;l<LODS.length;l++){
    const g=cellMesh(region,17,19,l),shared=seamGrid(g),bits=new Uint32Array(shared.float.buffer)
    const count=(LODS[l]+1)**2+2*LODS[l]
    assert.equal(shared.float.length,count*g.stride)
    for(let mask=0;mask<16;mask++){
      const source=cellMesh(region,17,19,l,mask),expected=new Uint32Array(source.float.buffer)
      const index=seamIndices(l,mask)
      assert.equal(index.length,source.index.length)
      for(let v=0;v<index.length;v++){
        const a=index[v]*g.stride,b=source.index[v]*g.stride
        for(let k=0;k<g.stride;k++)if(bits[a+k]!==expected[b+k])
          assert.fail('changed LOD '+l+', mask '+mask+', index '+v+', attribute '+k)
      }
    }
  }
})
const plain={ground:(x,z)=>Math.sin(x*.003)+Math.cos(z*.002),normalAt:()=>[0,1,0],
  ecology:(x,z,y)=>({grass:y,sand:x,rock:z,trees:.1,moisture:.3,shrubs:.4})}
test('forecast keeps a stitched fallback until all replacement pages are resident',async()=>{
  const alive=new Set()
  let uploading=false
  const pager=createTerrainPager(plain,{performance120:true,tileReuse:true,turnCache:true,
    upload(g){assert.equal(uploading,true,'upload in frame');alive.add(g);return g},
    release(g){assert.ok(alive.delete(g))},selectMask(g,mask){g.mask=mask;g.index=seamIndices(g.lod,mask)}})
  uploading=true
  const pages=await pager.primeTurns(0,0,async()=>{},null,{stream:true})
  uploading=false
  assert.equal(pages.pages,WORLD.side**2)
  const queue=[]
  pager.forecast([0,0,0],queue)
  assert.ok(queue.length)
  const at=pager.plan(100,50)
  assert.equal(at.stats.compulsoryBuilds,0)
  assert.ok(at.missing)
  const check=p=>{
    const sorted=[...p.draws].sort((a,b)=>a.id-b.id)
    for(const tile of sorted){
      assert.ok(alive.has(tile))
      for(const [offset,edge] of [[-1,1],[1,2],[-WORLD.side,4],[WORLD.side,8]]){
        const other=sorted[tile.id+offset]
        if(!other||Math.abs(tile.i-other.i)>1)continue
        assert.ok(Math.abs(tile.lod-other.lod)<=1)
        assert.equal(!!(tile.mask&edge),other.lod>tile.lod)
      }
    }
  }
  check(at)
  for(const x of [100,130,205,75,0]){
    for(let step=0;step<20;step++){
      const work=[]
      pager.forecast([x,0,50],work)
      uploading=true
      for(const item of work){
        const {i,j,lod}=item.payload
        item.install(seamGrid(cellMesh(plain,i,j,lod)))
      }
      uploading=false
      const p=pager.plan(x,50)
      assert.equal(p.stats.compulsoryBuilds,0)
      check(p)
      if(!p.missing){
        const expected=planCells(x,50)
        assert.deepEqual(p.draws.map(t=>[t.id,t.lod,t.mask]),expected.map(t=>[t.id,t.lod,t.mask]))
        break
      }
      assert.ok(step<19)
    }
  }
  const stats=pager.forecastStats()
  assert.ok(stats.hits&&stats.delayed&&stats.peakAhead<stats.aheadLimit)
  pager.dispose()
  assert.equal(alive.size,0)
})

test('an abrupt two-level boundary at Rocky tick 9478 has its destination before crossing',async()=>{
  const region=createRegion(undefined,'rocky')
  const pager=createTerrainPager(region,{performance120:true,tileReuse:true,turnCache:true,
    upload:g=>({id:g.id,lod:g.lod,mask:g.mask}),release(){},selectMask(g,mask){g.mask=mask}})
  const z=2560.19,pose=[6322,145,z]
  await pager.primeTurns(pose[0],z,async()=>{},null,{stream:true})
  const before=pager.plan(pose[0],z,null,{warm:true})
  assert.equal(before.draws.find(g=>g.id===1207).lod,2)
  const jobs=[]
  pager.forecast(pose,jobs)
  for(const item of jobs){
    const {i,j,lod}=item.payload
    item.install(seamGrid(cellMesh(region,i,j,lod)))
  }
  const after=pager.plan(6322.72,z)
  assert.equal(after.draws.find(g=>g.id===1207).lod,4)
  assert.equal(after.missing,0)
  assert.equal(pager.forecastStats().delayed,0)
  const reverse=pager.plan(pose[0],z)
  assert.equal(reverse.draws.find(g=>g.id===1207).lod,2)
  assert.equal(reverse.missing,0)
  assert.ok(pager.forecastStats().reversals)
  pager.dispose()
})
test('newer positions discard obsolete jobs and requests remain bounded when replies arrive in a burst',async()=>{
  const calls=[],installed=[]
  const worker={postMessage(data){
    if(data.kind==='world')return queueMicrotask(()=>worker.onmessage({data:{ready:'test'}}))
    calls.push(data)
  },terminate(){this.closed=true}}
  const source={forecast([x],jobs){
    for(let n=0;n<(x?20:0);n++){
      const id=x+n
      jobs.push({key:id,margin:n,payload:{kind:'plot',id},ready:()=>installed.includes(id),
        install:data=>{assert.equal(data.id,id);installed.push(id)}})
    }
  }}
  const stream=distanceStream({id:'test'},[source],{makeWorker:()=>worker,failed:assert.fail})
  await stream.prime([0,0,0])
  for(let i=0;i<80;i++)stream.pump([50,0,0])
  assert.equal(calls.length,6)
  stream.pump([100,0,0])
  for(let i=0;i<10&&stream.stats().pending;i++){
    for(const data of calls.splice(0))worker.onmessage({data})
    for(let j=0;j<8;j++)stream.pump([100,0,0])
  }
  assert.deepEqual(installed,Array.from({length:20},(_,i)=>i+100))
  assert.equal(stream.stats().discarded,6)
  stream.dispose();assert.ok(worker.closed)
  assert.equal(stream.pump([200,0,0]),false)
})
test('aborting preflight interrupts a silent pending worker',async()=>{
  const controller=new AbortController()
  const worker={postMessage(){},terminate(){this.stopped=true}}
  const s=distanceStream({},[],{makeWorker:()=>worker,signal:controller.signal,failed:assert.fail})
  const p=s.prime([0,0,0])
  controller.abort()
  await assert.rejects(p,{name:'AbortError'})
  assert.equal(worker.stopped,true)
})
