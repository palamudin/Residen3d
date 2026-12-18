import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {assemble} from '../vendor/ridge/src/coast/scene.js'
import {createPilot,DEFAULT_ENV,SIM_HZ,IDLE} from './controller.mjs'
import {createRecorder,replayer,selectBookmark,validateTape} from './tape.mjs'
import {buildFlightPath} from './paired.mjs'
import {frameTrace} from './trace.mjs'
import {FIT,optimum,forces} from './aero.mjs'
import {terrainHeight} from './terrain.mjs'
const authored=JSON.parse(readFileSync(new URL('./ridge-flight-controls.json',import.meta.url),'utf8'))
const air=(x,z)=>Math.max(0, .1 * x + 2 + Math.sin(z*.02))

test('live controls and differently batched replays execute the same fixed physics inputs',()=>{
  const recorder=createRecorder(),pilot=createPilot({heightAt:air})
  const commands=[[-44,0,0,0,0,0,0,0,0],[13,32,1,0,45,0,0,0,0],[17,-20,0,2,0,0,42,11,1],IDLE]
  for(const [i,input] of commands.entries())for(let k=0;k<120*(i+2);k++){pilot.step(input);recorder.record(input)}
  const recording=recorder.export(),a=replayer(recording,air),b=replayer(recording,air)
  const ticks=recording.ticks
  for(let q=1;q<ticks;q+=17)a.advance(q)
  assert.deepEqual(a.advance(ticks),pilot.pose())
  assert.deepEqual(b.advance(ticks),pilot.pose())
  assert.deepEqual(a.pilot.snapshot(),pilot.snapshot())
  assert.deepEqual(b.pilot.snapshot(),pilot.snapshot())
  assert.ok(pilot.snapshot().boostTicks>0)
  assert.throws(()=>validateTape({...recording,ticks:ticks-17}),/disagrees/)
  assert.throws(()=>validateTape({...recording,environment:{...DEFAULT_ENV,water:'different'}}),/hydrology/)
})

test('the shipped input-only 93-second tape flies across the author terrain, without a camera rail',async()=>{
  const bytes=gunzipSync(readFileSync(new URL('../vendor/ridge/public/coast/coast.glb.bin',import.meta.url)))
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'./')
  gltf.scene.updateMatrixWorld()
  const heightAt=terrainHeight(assemble(gltf,()=>{}))
  const result=buildFlightPath(authored,heightAt)
  assert.equal(result.ticks.length,5580)
  assert.equal(result.final.tick,93*SIM_HZ)
  assert.equal(result.timeAt(result.ticks.at(-1)),93)
  assert.ok(Math.min(...result.ticks.map(i=>result.pose(i)[2]))<-2200,JSON.stringify(result.final.position))
  assert.equal(result.final.boostTicks,288)
  assert.equal(result.final.pulses,3)
  assert.ok(result.final.positiveThermalTicks>1000)
  assert.equal(result.final.contactTicks,0)
  for(const i of result.ticks){const [x,y,z]=result.pose(i);assert.ok(y>=heightAt(x,z)+authored.environment.groundClearance-1e-7,'buried flight camera at '+i)}
})

test('late bookmarks keep temporal context without claiming GPU or display time',()=>{
  const trace=frameTrace()
  for(let i=0;i<15;i++)trace.record(i*16.6667,{tick:i*2,position:[13,4,-258],renderer:'stock',submitted:true,cpuEncodeMs:2})
  const late=trace.record(15*16.6667+85,{tick:880,position:[-12,7,-274],renderer:'resident',submitted:false,backpressure:true,cpuEncodeMs:null,solver:{skySeconds:880/SIM_HZ}})
  assert.deepEqual(late.bookmark,{fromTick:520,toTick:1240})
  assert.equal(late.gpuMs,null)
  assert.equal(late.cpuEncodeMs,null)
  assert.ok(late.reasons.includes('late browser frame interval'))
  trace.discontinuity('renderer switch',881)
  const post=trace.record(6600,{tick:882,position:[-13,7,-274],renderer:'stock',submitted:true})
  assert.equal(post,null)
  const diagnostics=trace.export(940)
  assert.deepEqual(selectBookmark({diagnostics},{ticks:940}),{fromTick:520,toTick:940,tick:880})
})

test('published AIAA fit balances both axes at optimum and an unpowered dive trades altitude for speed',()=>{
  const p=optimum(),weights=forces(p.V,p.liftArea)
  assert.ok(Math.abs(p.V-47.04307626895811)<1e-9)
  assert.ok(Math.abs(p.sink-16.178182695706425)<1e-9)
  assert.ok(Math.abs(weights.lift-FIT.mass*FIT.g*Math.sqrt(1-p.s*p.s))<1e-9)
  assert.ok(Math.abs(FIT.mass*FIT.g*p.s-weights.induced-weights.parasite)<1e-9)
  const context={heightAt:()=>0,environment:{...DEFAULT_ENV,windSpeed:0,thermalStrength:0},start:{y:280}}
  const flat=createPilot(context),dive=createPilot(context)
  const energy=s=>.5*s.velocity.reduce((n,v)=>n+v*v,0)+FIT.g*s.position[1]
  const initial=flat.snapshot()
  for(let i=0;i<480;i++){flat.step(IDLE);dive.step([-85,0,0,0,0,0,0,0,0])}
  assert.ok(Math.abs(flat.snapshot().velocity[1]+p.sink)<1e-9)
  assert.ok(energy(flat.snapshot())<energy(initial))
  assert.ok(dive.snapshot().airSpeed>flat.snapshot().airSpeed+1)
  assert.ok(dive.snapshot().position[1]<flat.snapshot().position[1])
  assert.equal(dive.snapshot().boostTicks,0)
})

test('short boost is edge-triggered, finite and never regenerated while in flight',()=>{
  const p=createPilot({heightAt:()=>0,environment:{...DEFAULT_ENV,windSpeed:0,thermalStrength:0},start:{y:310}})
  const boost=[0,0,1,0,0,0,0,0,0]
  for(let i=0;i<250;i++)p.step(boost)
  assert.equal(p.snapshot().pulses,1);assert.equal(p.snapshot().boostTicks,96)
  for(let run=0;run<2;run++){p.step(IDLE);for(let i=0;i<120;i++)p.step(boost)}
  assert.equal(p.snapshot().pulses,3);assert.equal(p.snapshot().boostTicks,288)
  assert.ok(p.snapshot().fuel<1e-8)
  for(let i=0;i<180;i++)p.step(IDLE)
  for(let i=0;i<120;i++)p.step(boost)
  assert.equal(p.snapshot().boostTicks,288)
  assert.ok(p.snapshot().fuel<1e-8)
})

test('both brakes add drag, differential brakes shape yaw/roll, and RMB changes only the camera',()=>{
  const scene={heightAt:()=>0,environment:{...DEFAULT_ENV,windSpeed:0,thermalStrength:0},start:{y:305}}
  const clean=createPilot(scene),both=createPilot(scene),left=createPilot(scene),right=createPilot(scene)
  for(let i=0;i<160;i++){
    clean.step(IDLE);both.step([0,0,0,3,0,0,0,0,0]);left.step([0,0,0,1,0,0,0,0,0]);right.step([0,0,0,2,0,0,0,0,0]);
  }
  const lc=left.snapshot(),rc=right.snapshot()
  assert.ok(clean.snapshot().airSpeed-both.snapshot().airSpeed>1.5)
  assert.ok(lc.position[0]<0&&rc.position[0]>0&&lc.yawRate>0&&rc.yawRate<0)
  assert.ok(Math.abs(lc.position[0]+rc.position[0])<1e-9)
  assert.ok(Math.abs(lc.bank+rc.bank)<1e-9)
  const normal=createPilot(scene),looking=createPilot(scene)
  for(let i=0;i<24;i++)for(const pilot of [normal,looking])pilot.step([0,0,0,0,45,-32,0,0,0])
  const aim=normal.snapshot().aimYaw
  for(let i=0;i<175;i++){
    normal.step([0,0,0,0,0,0,0,0,1]);looking.step([0,0,0,0,0,0,57,29,1]);
  }
  assert.equal(looking.snapshot().aimYaw,aim)
  assert.deepEqual(looking.snapshot().position,normal.snapshot().position)
  assert.deepEqual(looking.snapshot().velocity,normal.snapshot().velocity)
  assert.notDeepEqual(looking.pose(),normal.pose())
  for(let i=0;i<240;i++){looking.step(IDLE);normal.step(IDLE);}
  assert.deepEqual(looking.snapshot().position,normal.snapshot().position)
  assert.ok(Math.hypot(...looking.snapshot().head)<1e-5)
})
