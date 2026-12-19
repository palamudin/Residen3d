import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRegion,WORLD,LODS} from '../region.mjs'
import {cellMesh,cellAt,planCells,EDGE,createTerrainSamples} from '../cells.mjs'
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

test('rocky terrain cuts asymmetric gullies without replacing the watershed, roads, shore or prior terrain',t=>{
  const rocky=createRegion(undefined,'rocky'),w=profile.watershed
  assert.notEqual(rocky.id,profile.id)
  assert.deepEqual(rocky.watershed.report,w.report)
  assert.deepEqual(rocky.watershed.lake,w.lake)
  assert.ok(rocky.rock.report.incisions>=60&&rocky.rock.report.attachedSpurs>=100)
  let protectedSamples=0
  function unchanged(x,z){
    const before=profile.surfaceAt(x,z),after=rocky.surfaceAt(x,z)
    assert.deepEqual(after,before)
    protectedSamples++
  }
  for(const line of [...w.roads,...w.channels])for(const u of [0,.3,.6,1]){
    const [x,z]=point(line.a,line.b,u)
    const s=profile.surfaceAt(x,z)
    if(s.water!==null||s.roadId!==null)unchanged(x,z)
  }
  for(const p of w.pads)for(const [x,z] of [[p.x,p.z],[p.x-8,p.z+8],[p.x+8,p.z-8]])unchanged(x,z)
  for(let x=-9500;x<=9500;x+=500)for(const z of [-110,0,18,80].map(k=>profile.shoreZ(x)+k))unchanged(x,z)
  assert.ok(protectedSamples>=1000)

  let weakestDryDrop=Infinity,localReverse=0,maxLocalReverse=0
  for(const g of rocky.rock.segments){
    weakestDryDrop=Math.min(weakestDryDrop,g.a.y-g.b.y)
    const rise=rocky.heightAt(g.b.x,g.b.z)-rocky.heightAt(g.a.x,g.a.z)
    if(rise>0){localReverse++;maxLocalReverse=Math.max(maxLocalReverse,rise)}
  }
  assert.ok(weakestDryDrop>=2.7&&localReverse<=9&&maxLocalReverse<6)
  const sample=rocky.rock.segments.filter(g=>g.mode==='main').sort((g,h)=>{
    const dst=p=>Math.hypot((p.a.x+p.b.x)*.5-2422,(p.a.z+p.b.z)*.5-8089)
    return dst(g)-dst(h)
  })[0]
  const [x,z]=point(sample.a,sample.b,.5),L=Math.hypot(sample.b.x-sample.a.x,sample.b.z-sample.a.z)
  const nx=(sample.a.z-sample.b.z)/L,nz=(sample.b.x-sample.a.x)/L
  const section=[-1.3,-.65,0,.65,1.3].map(u=>{
    const X=x+nx*u*sample.w,Z=z+nz*u*sample.w
    return f(rocky.heightAt(X,Z)-profile.heightAt(X,Z))
  })
  assert.ok(section[2]<-22&&Math.abs(section[1]-section[3])>5&&section[0]>0&&section[4]>0,section.join())
  const [cx,cz]=cellAt(x,z),mesh=cellMesh(rocky,cx,cz,0)
  for(let i=0;i<mesh.float.length;i+=mesh.stride){
    const [x,y,z]=mesh.float.subarray(i,i+3)
    assert.equal(rocky.heightAt(x,z),y)
  }
  t.diagnostic(JSON.stringify({...rocky.rock.report,protectedSamples,rawMinimumDownhillMetres:f(weakestDryDrop),
    reverseDrySegmentsAfterAllCuts:localReverse,worstDryReverseMetres:f(maxLocalReverse),crossSectionMetres:section}))
})

test('rock station keeps a safe sightline, records a new revision, and preserves existing route inputs',t=>{
  const rocky=createRegion(undefined,'rocky'),ride=(r,site)=>flightDomain(r,0,false,true,site)
  const domain=ride(rocky,'rock'),prior=ride(profile,'ridge')
  const paths=reviewCases(domain).map(c=>reviewSequence(c.id,domain,(x,z)=>Math.max(0,rocky.heightAt(x,z))))
  const clearance=Object.fromEntries(paths.map(p=>[p.id,f(Math.min(...p.sequence.map(v=>v.agl)))]))
  assert.equal(Object.keys(clearance).length,5)
  assert.ok(paths.every(p=>p.final.contactTicks===0&&clearance[p.id]>12))
  assert.ok(domain.start.pitch<-.30&&domain.start.y-rocky.heightAt(domain.start.x,domain.start.z)>=118-1e-6)
  const h=(x,z)=>Math.max(0,profile.heightAt(x,z))
  for(const p of paths.filter(p=>p.id!=='rock')){
    const priorTape=reviewSequence(p.id,prior,h).tape
    assert.deepEqual(p.tape.segments,priorTape.segments)
    assert.equal(p.tape.ticks,priorTape.ticks)
    assert.throws(()=>validateTape(p.tape,prior),/compatible/)
  }
  t.diagnostic(JSON.stringify({clearanceMetres:clearance,rockStart:domain.start}))
})

test('height and bed caching is exact and bounded across old and enhanced coast variants',async()=>{
  const {createLatticeCache}=await import('./lattice-cache.mjs')
  let calls=0
  const c=createLatticeCache((x,z)=>{calls++;return Math.sqrt(x*x+z*z)},{
    originX:-100,originZ:-100,step:7.8125,maxTiles:2
  })
  const a=c(0,0);assert.equal(c(0,0),a);assert.equal(calls,1)
  c(32,0);c(64,0)
  assert.equal(c(0,0),a);assert.equal(calls,4)
  for(const profile of ['original','rocky','rich']){
    const cached=createRegion(undefined,profile),exact=createRegion(undefined,profile,{cacheHeights:false})
    for(let k=0;k<900;k++){
      const x=(k*977.31)%20000-10000,z=(k*218.91)%20000-10000
      assert.equal(cached.heightAt(x,z),exact.heightAt(x,z))
      assert.equal(cached.bedHeightAt(x,z),exact.bedHeightAt(x,z))
      assert.equal(cached.heightAt(x,z),exact.heightAt(x,z))
    }
    for(const x of [-10000,10000])for(const z of [-10000,10000])assert.equal(cached.heightAt(x,z),exact.heightAt(x,z))
  }
})

test('rich Rocky adds contour detail and vegetation without disturbing roads, pads or lakes',async t=>{
  const {plantPlot}=await import('../planting.mjs')
  const stock=createRegion(undefined,'rocky'),rich=createRegion(undefined,'rich')
  assert.notEqual(stock.id,rich.id);assert.deepEqual(stock.watershed.report,rich.watershed.report)
  let changed=0,peak=0,protectedCount=0
  for(let i=0;i<8000;i++){
    const x=(i*264.721)%20000-10000,z=(i*561.419)%20000-10000
    const a=stock.surfaceAt(x,z),b=rich.surfaceAt(x,z)
    if(a.water!==null||a.roadId!==null||a.padId!==null){assert.deepEqual(a,b);protectedCount++}
    const d=Math.abs(a.height-b.height);if(d>0){changed++;peak=Math.max(peak,d)}
  }
  assert.ok(changed>100&&peak>1&&peak<10,JSON.stringify({changed,peak,protectedCount}))
  assert.ok(protectedCount>30)
  const count=[0,0,0,0]
  for(let j=78;j<140;j+=4)for(let i=10;i<155;i+=7){
    for(const [k,kind] of ['tree','shrub'].entries()){
      const before=plantPlot(stock,i,j,kind),after=plantPlot(rich,i,j,kind)
      count[k]+=before.length;count[k+2]+=after.length
      for(const {ground,transform:a} of after)assert.equal(rich.ecology(a[0],a[2],ground).noFoliage,false)
    }
  }
  assert.ok(count[2]>count[0]*1.10&&count[3]>count[1]*1.10,count.join('/'))
  t.diagnostic(JSON.stringify({changed,peak,protectedCount,tree:[count[0],count[2]],shrub:[count[1],count[3]]}))
})

test('the Ridge detail option grows deterministic groves on valid terrain and preserves author stands',async()=>{
  const {extendRidgeCanopy}=await import('../ridge-canopy.mjs')
  const width=64,depth=64,metres=8,x=400,z=400,canopy=new Float32Array(width*depth)
  for(let j=0;j<depth;j++)for(let i=0;i<width;i++)if(i%6===2)canopy[i+j*width]=.8
  const grid={width,depth,metres,x,z,canopy}
  const heightAt=(x,z)=>58+.2*(x-400)
  const native=Array.from({length:20},(_,i)=>{
    const x=460+i%4*62,z=460+Math.floor(i/4)*68
    return {transform:new Float32Array([x,heightAt(x,z),z,6,1,0,1,1,0,1,0,0])}
  })
  const first=native[0],stands={manuka:native}
  const after=extendRidgeCanopy(stands,grid,heightAt)
  assert.ok(after.growth>10)
  assert.deepEqual(after,extendRidgeCanopy(stands,grid,heightAt))
  assert.equal(after.stands.manuka[0],first);assert.equal(stands.manuka.length,20)
  assert.equal(extendRidgeCanopy(stands,grid,()=>1).growth,0)
  assert.equal(extendRidgeCanopy(stands,grid,(x)=>x).growth,0)
  for(const name of ['manuka','pohutukawa','ti'])for(const node of after.stands[name]){
    if(native.includes(node))continue
    const [x,y,z,h]=node.transform;
    assert.ok(Math.abs(y+h*.025-heightAt(x,z))<.001)
  }
})

test('terrain reuse preserves every seam mask, both vertex layouts and changes in either LOD direction',()=>{
  for(const world of [old,profile,createRegion(undefined,'rocky')]){
    const samples=createTerrainSamples(world)
    const [i,j]=cellAt(-1800,3900)
    function compare(lod,mask){
      const now=samples.mesh(i,j,lod,mask),expected=cellMesh(world,i,j,lod,mask)
      assert.deepEqual(now,expected)
      assert.ok(Buffer.from(now.float.buffer).equals(Buffer.from(expected.float.buffer)))
      now.float.fill(NaN) // The caller cannot corrupt the unstitched copy.
    }
    for(const lod of [2,1,0,1,2,0])compare(lod,15)
    assert.equal(samples.stats().generated,65**2)
    assert.equal(samples.stats().reused,2*17**2+2*33**2+65**2)
    for(let mask=0;mask<16;mask++)compare(mask%3,mask)
    for(const lod of [3,4])compare(lod,15)
    samples.dispose()
    assert.equal(samples.stats().bytes,0)
  }
})

test('the terrain sample budget covers retained grids across evictions and tiny budgets',()=>{
  const bytes=65**2*16*4
  const store=createTerrainSamples(profile,bytes)
  for(const i of [10,11,10]){
    assert.deepEqual(store.mesh(i,20,0,EDGE.west),cellMesh(profile,i,20,0,EDGE.west))
    assert.equal(store.stats().bytes,bytes)
  }
  assert.equal(store.stats().evicted,2)
  assert.equal(store.stats().peak,bytes)
  assert.equal(store.stats().reused,0)
  const tiny=createTerrainSamples(profile,bytes-1)
  assert.deepEqual(tiny.mesh(8,5,0),cellMesh(profile,8,5,0))
  assert.equal(tiny.stats().bytes,0)
  assert.throws(()=>createTerrainSamples(profile,-1),/budget/)
  assert.throws(()=>store.mesh(0,0,0,16),/tile/)
})

test('shared terrain sample leaves full terrain and stitched vertices bitwise identical',()=>{
  const exact=createRegion(undefined,'rocky')
  const legacy={...exact,sharedTerrainSample:false}
  for(const [x,z,lod,mask] of [[-1800,3900,0,0],[2500,7900,0,5],[-860,5460,1,15],[2050,150,3,3]]){
    const [i,j]=cellAt(x,z),old=cellMesh(legacy,i,j,lod,mask),now=cellMesh(exact,i,j,lod,mask)
    assert.deepEqual(now,old)
  }
})
