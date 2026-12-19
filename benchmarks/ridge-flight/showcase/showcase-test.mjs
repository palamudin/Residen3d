import test from 'node:test'
import assert from 'node:assert/strict'
import {WORLD,LODS,BIOMES,createRegion} from './region.mjs'
import {VERTEX_FLOATS,EDGE,planCells,cellMesh,createTerrainPager} from './cells.mjs'
import {flightDomain} from './world-flight.mjs'
import {createPilot,IDLE,RIDGE_DOMAIN} from '../flight/controller.mjs'
import {createRecorder,replayer,validateTape} from '../flight/tape.mjs'

const region=createRegion()

test('actual 400 km² world and distinct deterministic coast-to-mountain biomes',()=>{
  assert.equal((WORLD.x1-WORLD.x0)*(WORLD.z1-WORLD.z0)/1e6,400)
  assert.equal(WORLD.cell*WORLD.side,20000)
  const names=new Set(),h=[]
  for(let x=-9950;x<10000;x+=100)for(let z=-9950;z<10000;z+=100){
    const y=region.heightAt(x,z)
    h.push(y);names.add(region.ecology(x,z,y).biome)
  }
  assert.deepEqual([...names].sort(),[...BIOMES].sort())
  assert.ok(Math.min(...h)<-70&&Math.max(...h)>1300)
  assert.equal(region.ground(-2400,6800),createRegion().ground(-2400,6800))
  assert.notEqual(region.ground(-2400,6800),createRegion(WORLD.seed+1).ground(-2400,6800))
})
test('all 1600 cells cover exactly once with the complete detail ladder and stitched neighbours',()=>{
  const plan=planCells(0,0),by=new Map(plan.map(t=>[t.i+','+t.j,t]))
  assert.equal(by.size,1600)
  assert.deepEqual([...new Set(plan.map(t=>t.lod))],[0,1,2,3,4])
  for(const t of plan){
    for(const [dx,dz,edge] of [[1,0,EDGE.east],[-1,0,EDGE.west],[0,1,EDGE.north],[0,-1,EDGE.south]]){
      const neighbor=by.get((t.i+dx)+','+(t.j+dz))
      if(neighbor){
        assert.ok(Math.abs(t.lod-neighbor.lod)<=1)
        assert.equal(Boolean(t.mask&edge),neighbor.lod>t.lod)
      }
    }
  }
})
test('LOD edge positions and all attributes interpolate the paired coarse edge',()=>{
  const left=cellMesh(region,20,32,1,EDGE.east)
  const right=cellMesh(region,21,32,2)
  const a=LODS[1],b=LODS[2]
  const vertex=(geo,n,x,z)=>geo.float.slice((x+z*(n+1))*VERTEX_FLOATS,(x+z*(n+1)+1)*VERTEX_FLOATS)
  for(let z=0;z<=a;z++){
    const full=vertex(left,a,a,z),v=Math.floor(z/2),p=vertex(right,b,0,v)
    if(z%2===0)assert.deepEqual(full,p)
    else{
      const q=vertex(right,b,0,v+1)
      assert.deepEqual(full,p.map((x,k)=>x+(q[k]-x)*.5))
    }
  }
})
test('close mesh uses the same sampled triangle as flight terrain collision',()=>{
  const mesh=cellMesh(region,18,25,0,0),n=LODS[0],stride=VERTEX_FLOATS
  const raw=(i,j)=>mesh.float.slice((j*(n+1)+i)*stride,(j*(n+1)+i+1)*stride)
  for(const [i,j,u,v] of [[12,23,.32,.39],[14,24,.72,.28],[0,0,.001,.5],[61,63,.44,.95]]){
    const [x,a,z]=raw(i,j),b=raw(i+1,j)[1],c=raw(i,j+1)[1],d=raw(i+1,j+1)[1]
    const s=WORLD.cell/n
    const wanted=u>=v?a*(1-u)+b*(u-v)+d*v:a*(1-v)+c*(v-u)+d*u
    assert.ok(Math.abs(region.heightAt(x+s*u,z+s*v)-wanted)<1e-8)
  }
})
test('moving pager keeps complete terrain and makes local cell transitions; no parallel copies in selected set',()=>{
  let released=0
  const a=createTerrainPager(region,{upload:m=>[m.id,m.lod,m.mask],release(){released++}})
  const first=a.plan(-5400,2650,null,{warm:true})
  assert.ok(first.ready);assert.equal(first.draws.length,1600)
  const moved=a.plan(3800,6280)
  assert.ok(moved.missing>0);assert.ok(moved.upgrades>0&&moved.upgrades<=8)
  assert.equal(new Set(moved.draws.map(x=>x[0])).size,1600)
  const previous=new Map(first.draws.map(x=>[x[0],x]))
  const changed=moved.draws.filter(x=>previous.get(x[0]).join(',')!==x.join(','))
  assert.ok(changed.length>0&&changed.length<32)
  a.dispose()
  assert.ok(released>=1600)
})
test('the shared controller and tape fly in the expanded bounds; cannot use the wrong world replay',()=>{
  const domain=flightDomain(region),heightAt=region.heightAt,p=createPilot({heightAt,domain})
  const r=createRecorder({domain})
  for(let i=0;i<720;i++){
    const input=i<170?IDLE:i<171?[23,0,1,0,0,0,0,0,0]:[23,-10,0,0,0,0,0,0,0]
    p.step(input);r.record(input)
  }
  const tape=r.export(),replay=replayer(tape,heightAt,domain)
  replay.advance(240);replay.advance(720)
  assert.deepEqual(replay.pilot.snapshot(),p.snapshot())
  assert.ok(p.snapshot().position[2]>RIDGE_DOMAIN.z[1])
  assert.throws(()=>validateTape(tape),/not a compatible/)
})

test('opt-in terrain budget spreads fine tiles without opening holes or half-stitching edges',()=>{
  const options={upload:g=>[g.id,g.lod,g.mask,g.float.byteLength],release(){}}
  const a=createTerrainPager(region,options),b=createTerrainPager(region,{...options,vertexBudget:5500})
  try{
    const start=[-1250,5800],end=[-400,6700]
    const before=a.plan(...start,null,{warm:true})
    assert.deepEqual(before.draws,b.plan(...start,null,{warm:true}).draws)
    assert.equal(before.stats.upgradeVertices,0)
    assert.equal(before.stats.compulsoryBuilds,1600)
    assert.ok(before.stats.compulsoryVertices>40000)
    assert.equal(before.stats.vertexBudget,null)
    const heavy=a.plan(...end),paced=b.plan(...end)
    assert.ok(paced.stats.upgradeVertices>0&&paced.stats.upgradeVertices<heavy.stats.upgradeVertices)
    assert.ok(paced.stats.vertexBudgetDeferred>0)
    assert.equal(paced.stats.vertexBudget,5500)
    assert.equal(new Set(paced.draws.map(m=>m[0])).size,1600)
    let prev=paced
    for(let i=0;i<20&&prev.missing;i++){
      const next=b.plan(...end)
      assert.ok(next.missing<=prev.missing)
      assert.equal(next.draws.length,1600)
      const tiles=new Map(next.draws.map(g=>[g[0],g]))
      for(const [id,lod,mask] of tiles.values()){
        if(id%40<39){
          const [,other,otherMask]=tiles.get(id+1)
          assert.ok(Math.abs(lod-other)<=1)
          assert.equal(Boolean(mask&2),other>lod)
          assert.equal(Boolean(otherMask&1),lod>other)
        }
      }
      prev=next
    }
    assert.ok(prev.missing<paced.missing)
  }finally{a.dispose();b.dispose()}
})
