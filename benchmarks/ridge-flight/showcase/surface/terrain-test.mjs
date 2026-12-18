import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRegion,WORLD,LODS} from '../region.mjs'
import {cellMesh,cellAt,planCells,EDGE} from '../cells.mjs'
import {flightDomain} from '../world-flight.mjs'
import {reviewCases,reviewSequence} from '../review-path.mjs'
import {validateTape} from '../../flight/tape.mjs'
import {BASIN} from './watershed.mjs'
import {makeSurfaceAtlas} from './material-atlas.mjs'
import {compareSkyline,views} from './skyline-check.mjs'

const profile=createRegion(undefined,'watershed'),old=createRegion(),sum=a=>a.reduce((n,v)=>n+v,0)
const f=x=>Number(x.toFixed(4))
const point=(a,b,t)=>[a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t]

test('directed catchment descends, preserves a flat natural lake and gives a distinct flight surface version',t=>{
  const w=profile.watershed,pairs=new Map(w.channels.map(s=>[s.id,s]))
  assert.ok(w.channels.length>300&&w.lake.nodes.length>=4)
  let joins=0,maxRise=-Infinity
  for(const s of w.channels){
    const chain=new Set([s.id])
    let p=s
    while(pairs.has(p.to)){
      assert.ok(!chain.has(p.to),'Cycle in drainage')
      const next=pairs.get(p.to)
      maxRise=Math.max(maxRise,next.b.h-p.b.h)
      p=next;chain.add(p.id)
    }
    assert.ok(s.b.h<s.a.h)
    if(pairs.has(s.to))joins++
  }
  assert.ok(joins>300&&maxRise<0)
  const lb=w.lake,checks=lb.nodes.map(k=>[BASIN.x0+(k%BASIN.cols)*BASIN.step,
    BASIN.z0+Math.floor(k/BASIN.cols)*BASIN.step])
  assert.ok(checks.every(([x,z])=>profile.surfaceAt(x,z).water===lb.level&&profile.bedHeightAt(x,z)<profile.heightAt(x,z)))
  const [x,z]=checks[0],wet=profile.surfaceAt(x,z)
  assert.equal(wet.drainage,'lake')
  assert.ok(wet.waterDepth>0&&wet.height<wet.water)
  assert.ok(Math.abs(profile.heightAt(x,z)-wet.water)<1e-5)
  assert.equal(profile.ecology(x,z).biome,'water')
  assert.equal(profile.ecology(x,z).trees,0)
  assert.notEqual(flightDomain(profile).id,flightDomain(old).id)
  t.diagnostic(JSON.stringify({joins,maxRiseMetres:f(maxRise),...w.report}))
})

test('dry corridor and reserved parcels share the same triangulated mesh/contact field',t=>{
  const w=profile.watershed,grades=[],crossings=[]
  for(const s of w.roads){
    grades.push(Math.abs(s.a.h-s.b.h)/Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z))
    for(const k of [0,.25,.5,.75,1]){
      const [x,z]=point(s.a,s.b,k),v=profile.surfaceAt(x,z)
      if(v.waterDepth>0){crossings.push(s.id);assert.equal(v.road,0)}
      else assert.ok(v.road>.96)
    }
  }
  assert.ok(grades.length>40&&w.pads.length>=1)
  assert.ok(crossings.length>0&&crossings.every(id=>w.bridges.some(x=>x.roadId===id)))
  assert.ok(Math.max(...grades)<=w.report.gradeLimit+1e-10)
  for(const pad of w.pads){
    const ys=[]
    for(const [dx,dz] of [[0,0],[8,0],[-8,0],[0,8],[0,-8]]){
      const x=pad.x+dx,z=pad.z+dz
      assert.equal(profile.surfaceAt(x,z).water,null)
      ys.push(profile.heightAt(x,z))
    }
    assert.ok(Math.max(...ys)-Math.min(...ys)<.08)
  }
  const near=w.roads[10].a,[cx,cz]=cellAt(near.x,near.z),fine=cellMesh(profile,cx,cz,0)
  assert.equal(fine.stride,16)
  for(let i=0;i<fine.float.length;i+=fine.stride){
    const [x,h,z]=fine.float.subarray(i,i+3)
    assert.ok(Math.abs(h-profile.heightAt(x,z))<1e-6)
  }
  t.diagnostic(JSON.stringify({maxGrade:f(Math.max(...grades)),wetCrossingSegments:[...new Set(crossings)],parcelCount:w.pads.length}))
})

test('mountain profile reduces geometric skyline error without uniformly upgrading the world',t=>{
  const matched=views.slice(0,2).map(v=>({...v,y:Math.max(v.y,old.heightAt(v.x,v.z)+210,profile.heightAt(v.x,v.z)+210)}))
  for(const [i,v] of matched.entries()){
    const before=compareSkyline(old,v),after=compareSkyline(profile,v)
    assert.ok(after.errorPx.p95<before.errorPx.p95*.62,JSON.stringify({before,after}))
    const vanilla=planCells(v.x,v.z),refined=planCells(v.x,v.z,null,0,profile)
    const bins=LODS.map((_,lod)=>refined.filter(p=>p.lod===lod).length)
    const triangles=plan=>sum(plan.map(p=>2*LODS[p.lod]**2)),cost=triangles(refined)/triangles(vanilla)
    assert.ok(bins.at(-1)>180&&cost<3.5,JSON.stringify({bins,cost}))
    for(const g of refined){
      const east=refined.find(q=>q.i===g.i+1&&q.j===g.j)
      if(!east)continue
      assert.ok(Math.abs(east.lod-g.lod)<=1)
      assert.equal(Boolean(g.mask&EDGE.east),east.lod>g.lod)
    }
    t.diagnostic(JSON.stringify({view:i,old:before.errorPx,new:after.errorPx,cellLODs:bins,maxWorldTriangleRatio:f(cost)}))
  }
})

test('every terrain station flies and records the same revision; old tapes cannot certify the new terrain',t=>{
  const env=flightDomain(profile,0,false,true),original=flightDomain(old,0,false,true)
  const paths=reviewCases(env).map(c=>reviewSequence(c.id,env,(x,z)=>Math.max(0,profile.heightAt(x,z))))
  const run=paths.map(p=>({id:p.id,frames:p.sequence.length,contact:p.final.contactTicks,minimumAGL:f(Math.min(...p.sequence.map(x=>x.agl)))}))
  for(const p of paths){
    assert.equal(p.tape.worldRevision,env.id)
    assert.throws(()=>validateTape(p.tape,original),/compatible/)
  }
  assert.ok(run.every(r=>r.frames>60&&r.contact===0&&r.minimumAGL>1))
  t.diagnostic(JSON.stringify(run))
})

test('procedural material roles are reproducible and normal/roughness/AO survive separation',()=>{
  const a=makeSurfaceAtlas(WORLD.seed),b=makeSurfaceAtlas(WORLD.seed),sha=data=>createHash('sha256').update(data).digest('hex')
  assert.equal(a.size,256)
  assert.notEqual(sha(a.colour),sha(a.material))
  assert.equal(sha(a.colour),sha(b.colour));assert.equal(sha(a.material),sha(b.material))
  for(let i=0;i<a.material.length;i+=4){
    assert.ok(a.material[i+2]>=162)
    assert.ok(a.material[i+3]>=200&&a.colour[i+3]===255)
  }
})

test('same new directional input replays deterministically in both terrain profiles without reusing their IDs',async()=>{
  const {createPilot,PROFILE,IDLE}=await import('../../flight/controller.mjs')
  const {createRecorder,replayer}=await import('../../flight/tape.mjs')
  const identities=[]
  for(const terrain of [old,profile]){
    const domain=flightDomain(terrain),heightAt=(x,z)=>Math.max(0,terrain.heightAt(x,z))
    const pilot=createPilot({domain,heightAt}),tape=createRecorder({domain,profile:pilot.profile})
    assert.equal(pilot.profile,PROFILE)
    for(const [input,steps] of [
      [[0,0,0,0,-100,0,0,0,0],22],
      [[0,127,0,0,0,0,0,0,0],170],
      [[0,0,0,0,0,0,46,-28,1],75],
      [IDLE,190]
    ]){
      for(let k=0;k<steps;k++)pilot.step(input)
      tape.record(input,steps)
    }
    const record=tape.export(),one=replayer(record,heightAt,domain)
    for(const tick of [19,128,263,record.ticks])one.advance(tick)
    assert.deepEqual(one.pilot.pose(),pilot.pose())
    assert.deepEqual(one.pilot.snapshot(),pilot.snapshot())
    assert.ok(pilot.snapshot().aimYaw<-.35&&pilot.snapshot().yaw<-.04&&pilot.snapshot().contactTicks===0)
    identities.push(record.worldRevision)
  }
  assert.notEqual(...identities)
})
