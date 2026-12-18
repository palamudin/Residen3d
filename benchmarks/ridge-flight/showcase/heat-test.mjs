import test from 'node:test'
import assert from 'node:assert/strict'
import {createRegion} from './region.mjs'
import {flightDomain} from './world-flight.mjs'
import {SURF,surfStation,surfColumn} from './surf-thermal.mjs'
import {HEAT,heatColour,createHeatField} from './heat-field.mjs'
import {createPilot,IDLE,SURF_PROFILE,PROFILE,RIDGE_DOMAIN} from '../flight/controller.mjs'
import {createRecorder,replayer} from '../flight/tape.mjs'

const region=createRegion(undefined,'rocky')
const domain=flightDomain(region,0,false,false,'thermal')
const pilot=(start=domain.start,profile=SURF_PROFILE)=>createPilot({heightAt:region.heightAt,domain,profile,start})
const boost=[0,0,1,0,0,0,0,0,0]
const fmt=x=>Number(x.toFixed(3))

test('real map updraft climbs without fuel, capped updraft fades aloft and finite boosts cannot be held or regenerated',t=>{
  const launch=surfStation(region),x=launch.c.x,z=launch.c.z
  assert.ok(launch.c.exceptional&&launch.c.peak>=55)
  const field=surfColumn(x,z,region.seed)
  assert.equal(field(160,50+SURF.ceiling),0)
  assert.ok(field(530,SURF.cloudBase)>55&&field(920,SURF.ceiling-50)<4)
  const calm=pilot(),powered=pilot(),held=pilot(),above=pilot({...domain.start,y:SURF.ceiling,fuel:0})
  const tape=createRecorder({domain,profile:SURF_PROFILE})
  for(let i=0;i<2160;i++){
    calm.step(IDLE);held.step(boost);above.step(boost)
    const input=[120,430,735,1100].includes(i)?boost:IDLE
    powered.step(input);tape.record(input)
  }
  const a=calm.snapshot(),b=powered.snapshot(),c=held.snapshot(),d=above.snapshot()
  assert.ok(a.maxHeight-domain.start.y>200&&b.maxHeight-a.maxHeight>175)
  assert.equal(a.pulses,0);assert.equal(a.fuel,1);assert.ok(a.positiveThermalTicks>650)
  assert.equal(b.boostTicks,288);assert.equal(b.pulses,3);assert.ok(b.fuel<1e-8)
  assert.equal(c.pulses,1);assert.equal(c.boostTicks,96);assert.ok(c.fuel>0.66)
  assert.equal(d.pulses,0);assert.equal(d.maxHeight,SURF.ceiling);assert.ok(d.position[1]<SURF.ceiling-150)
  assert.ok(b.velocity[1]<-2&&b.position[1]<b.maxHeight-20&&a.velocity[1]<-2)
  for(const s of [a,b,c,d])assert.equal(s.contactTicks,0)
  const rec=tape.export(),play=replayer(rec,region.heightAt,domain)
  assert.equal(rec.profile,SURF_PROFILE)
  for(const tick of [9,245,877,1768,2160])play.advance(tick)
  assert.deepEqual(play.pilot.snapshot(),b);assert.deepEqual(play.pilot.pose(),powered.pose())
  assert.throws(()=>createPilot({domain:RIDGE_DOMAIN,heightAt:()=>0,profile:SURF_PROFILE}),/compatible/)
  const v4=pilot(domain.start,PROFILE)
  for(let i=0;i<480;i++)v4.step(IDLE)
  assert.equal(v4.profile,PROFILE);assert.notEqual(v4.snapshot().position[1],a.position[1])
  t.diagnostic(JSON.stringify({startM:domain.start.y,unpoweredPeakM:fmt(a.maxHeight),boostedPeakM:fmt(b.maxHeight),
    boostPulses:b.pulses,boostTicks:b.boostTicks,afterRiseVerticalMps:fmt(b.velocity[1]),depletedAtCapEndM:fmt(d.position[1])}))
})

test('thermal cache is the quantized same pilot field with a fixed lift palette and absolutely no effect on controls or forces',t=>{
  const p=pilot(),untouched=pilot(),cache=createHeatField()
  const start=p.pose(),wind=p.wind
  assert.deepEqual(cache.update(start,0,null),{active:false})
  let state,volume
  const before=p.snapshot()
  for(let f=0;f<9;f++){
    state=cache.update(start,f/60,wind)
    if(state.staged)volume=state
    assert.equal(state.sampled,Math.min((f+1)*HEAT.columnsPerFrame,HEAT.width*HEAT.depth))
  }
  assert.deepEqual(p.snapshot(),before)
  assert.ok(volume.ready&&volume.count>20&&volume.count<=HEAT.particles)
  const {lowX,lowZ}={lowX:volume.box[0],lowZ:volume.box[2]}
  let peak=0,error=0,n=0
  for(let z=0;z<HEAT.depth;z+=3)for(let x=0;x<HEAT.width;x+=3)for(let y=1;y<HEAT.height;y+=3){
    const px=lowX+(x+.5)*HEAT.metreXZ,pz=lowZ+(z+.5)*HEAT.metreXZ,py=(y+.5)*HEAT.metreY
    const actual=wind.column(px,pz).floor<py?wind.vertical(px,py,pz):0
    const encoded=volume.staged[(z*HEAT.height+y)*HEAT.width+x]/255*HEAT.cap
    error=Math.max(error,Math.abs(actual-encoded));peak=Math.max(peak,encoded);n++
  }
  assert.ok(error<=HEAT.cap/(2*255)+1e-9&&peak>53)
  const a=new Map()
  for(let j=0;j<state.data.length;j+=8){
    const [x,y,z,v]=state.data.subarray(j,j+4)
    a.set(x+','+z+','+Math.floor(y/70),{y,v})
  }
  const later=cache.update(start,9/60,wind)
  let rose=0
  for(let j=0;j<later.data.length;j+=8){
    const [x,y,z]=later.data.subarray(j,j+3),old=a.get(x+','+z+','+Math.floor(y/70))
    if(old&&y>old.y+.01&&Math.abs(y-old.y-old.v/60)<.003)rose++
  }
  assert.ok(rose>=5,'Real airborne navigation particles must climb at their sampled field speed')
  for(const [speed,...target] of HEAT.bands)assert.deepEqual(heatColour(speed),target)
  for(let i=0;i<180;i++){
    p.step(IDLE);untouched.step(IDLE)
    if(i%5===0)cache.update(p.pose(),i/120,i%10?null:wind)
  }
  assert.deepEqual(p.snapshot(),untouched.snapshot())
  assert.deepEqual(cache.update(start,2,null),{active:false})
  t.diagnostic(JSON.stringify({voxelChecks:n,quantizationErrorMps:fmt(error),previewPeakMps:fmt(peak),risingParticles:rose}))
})
