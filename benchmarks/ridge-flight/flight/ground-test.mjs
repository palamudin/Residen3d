import test from 'node:test'
import assert from 'node:assert/strict'
import {createPilot,GROUND_PROFILE,AIR_RECHARGE_PROFILE,PITCH_PROFILE,RIDGE_PITCH_PROFILE,RIDGE_DOMAIN,RECHARGE,SIM_HZ,PROFILE,LEGACY_PROFILE,SURF_PROFILE,GROUND_IDLE,PITCH_IDLE,IDLE} from './controller.mjs'
import {createRecorder,replayer,validateTape} from './tape.mjs'
import {FOOT,flightTurbulence,meetTerrain} from './surface-motion.mjs'
import {pitchPreference,savePitchPreference,pitchMenus} from './pitch-mode.mjs'
import {flightGate} from './session.mjs'
import {jetpackInstrument} from './jetpack-instrument.mjs'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'

const region=createRegion(undefined,'rocky'),domain=flightDomain(region,0,false,false,'road'),environment={...domain.environment,windSpeed:0,thermalStrength:0}
const flat=()=>20,st={...domain.start,x:400,y:21.25,z:950,yaw:0,pitch:0,speed:0}
const run=[-127,0,0,0,0,0,0,0,0,0],left=[0,127,0,0,0,0,0,0,0,0]
const space=[0,0,0,0,0,0,0,0,0,1],fire=[0,0,1,0,0,0,0,0,0,0]
const look=[0,0,0,0,0,0,44,-23,1,0],aim=[0,0,0,0,59,0,0,0,0,0]
const repeat=(p,v,n)=>{for(let i=0;i<n;i++)p.step(v)}
const make=(extra={},heightAt=flat)=>createPilot({domain,environment,heightAt,start:{...st,...extra},profile:GROUND_PROFILE})
const metres=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const f=x=>Number(x.toFixed(4))

test('WASD accelerates, strafes and stops on the exact ground; mouse turns and RMB only looks',()=>{
  const p=make(),side=make(),at=p.snapshot().position
  assert.ok(p.snapshot().grounded)
  repeat(p,run,120);repeat(side,left,120)
  const a=p.snapshot(),b=side.snapshot()
  assert.ok(a.grounded&&a.groundSpeed>6.4&&a.position[2]<at[2]-4)
  assert.ok(b.grounded&&b.position[0]<at[0]-4&&Math.abs(b.position[2]-at[2])<1e-9)
  assert.equal(a.position[1],21.25)
  repeat(p,GROUND_IDLE,120);assert.equal(p.snapshot().groundSpeed,0)
  repeat(p,aim,60)
  const turned=p.snapshot().yaw
  assert.ok(turned>.70)
  repeat(p,look,90)
  assert.equal(p.snapshot().yaw,turned)
  const head=p.snapshot().head
  assert.ok(Math.hypot(...head)>.1)
  const before=p.snapshot().position
  repeat(p,run,75)
  assert.ok(p.snapshot().position[0]<before[0]-1.3,'W follows new ground heading')
})

test('Space jumps only while running, holding it does not brake immediately or repeat, then lands without a reset',t=>{
  const pad=region.watershed.pads[0],launch={...st,x:pad.x,z:pad.z,y:region.heightAt(pad.x,pad.z)+environment.groundClearance,yaw:.1}
  const p=make(launch,region.heightAt)
  repeat(p,space,15)
  assert.equal(p.snapshot().jumps,0);assert.equal(p.snapshot().grounded,true)
  repeat(p,run,120)
  const from=p.snapshot()
  let top=from.position[1]
  for(let i=0;i<250;i++){
    const inp=i<68?[...run.slice(0,9),1]:GROUND_IDLE
    p.step(inp)
    const s=p.snapshot();top=Math.max(top,s.position[1])
    if(i<68&&!s.grounded)assert.ok(s.airbrakes.every(x=>x===0),'held jump may not become an airbrake')
    assert.ok(s.position[1]>=region.heightAt(s.position[0],s.position[2])+environment.groundClearance-.00001)
  }
  const end=p.snapshot()
  assert.equal(end.grounded,true);assert.equal(end.jumps,1);assert.equal(end.landings,1)
  assert.ok(end.position[2]<from.position[2]-3.5&&top-from.position[1]>.7)
  const air=make({speed:42,y:220})
  repeat(air,space,60)
  assert.ok(air.snapshot().airbrakes.every(v=>v>.9));assert.equal(air.snapshot().jumps,0)
  t.diagnostic(JSON.stringify({authoredRunMps:f(from.groundSpeed),jumpRiseM:f(top-from.position[1]),landingM:f(end.position[1])}))
})

test('standing jetpack leaves the surface once, then waits before recharging; pause does not burn or recharge',t=>{
  const p=make()
  p.step(fire);assert.equal(p.snapshot().grounded,false)
  assert.equal(p.snapshot().liftOffs,1)
  repeat(p,fire,95)
  const empty=p.snapshot()
  assert.equal(empty.pulses,1);assert.equal(empty.boostTicks,96)
  assert.ok(empty.position[1]-st.y>10&&empty.chargeCooldown>4)
  repeat(p,fire,400)
  assert.equal(p.snapshot().pulses,1);assert.equal(p.snapshot().fuel,empty.fuel)
  const ticks=p.tick,prior=p.snapshot(),gate=flightGate({request(){assert.fail('no RAF while paused at the UI')},cancel(){}})
  gate.pause();gate.ready()
  // Clock is frozen; no UI timer or request drives the charger.
  assert.equal(gate.running,false);assert.equal(p.tick,ticks);assert.deepEqual(p.snapshot(),prior)
  repeat(p,GROUND_IDLE,230)
  const recharged=p.snapshot()
  assert.ok(recharged.fuel>empty.fuel+.04&&recharged.fuel<.9&&recharged.chargeCooldown===0)
  let low=Infinity
  for(let i=0;i<2800&&!p.snapshot().grounded;i++){
    p.step(GROUND_IDLE)
    const k=p.snapshot();low=Math.min(low,k.position[1])
    assert.ok(k.position[1]>=21.25-1e-8)
  }
  assert.equal(p.snapshot().grounded,true)
  assert.equal(p.snapshot().landings,1)
  assert.equal(p.snapshot().liftOffs,1)
  t.diagnostic(JSON.stringify({heightAfterPulseM:f(empty.position[1]-st.y),boostTicks:empty.boostTicks,fuelAfterPulse:f(empty.fuel),fuelAfterRecovery:f(recharged.fuel),landingM:f(low)}))
})

test('recharging air bursts do not sustain altitude in still air and a terrain wall does not teleport the pilot into it',()=>{
  const p=make({y:1400,speed:39,fuel:0})
  let airborne=0
  for(let k=0;k<5400;k++){
    p.step(k%109===0?fire:GROUND_IDLE)
    const s=p.snapshot()
    if(s.grounded)break
    airborne++
  }
  const s=p.snapshot()
  assert.ok(airborne>2000&&s.position[1]<1000&&s.pulses>0)
  assert.ok(s.updraft===0)
  const upper=(x,z)=>x>.03?8:0
  const point={x:0,y:1.25,z:0},motion={x:17,y:-.1,z:7}
  const hit=meetTerrain(point,{x:.15,y:1.24,z:.058},motion,(x,z)=>upper(x,z)+1.25)
  assert.equal(hit.x,0);assert.equal(hit.y,1.25);assert.ok(hit.z>0&&hit.landed&&motion.x<5)
  const runner=make({x:0,y:21.25,z:0},(x,z)=>20+upper(x,z))
  repeat(runner,[0,-127,0,0,0,0,0,0,0,0],120)
  assert.ok(runner.snapshot().position[0]<=.0301&&runner.snapshot().position[1]===21.25)
})

test('wobble follows actual ground stride without moving the body, and airborne gusts are deterministic and zero mean',()=>{
  const p=make(),samples=[]
  for(let k=0;k<170;k++){
    p.step(run);const x=p.snapshot(),pose=p.pose()
    assert.equal(x.position[1],21.25)
    if(k>55)samples.push(pose[1]-x.position[1]-FOOT.walkEye)
  }
  assert.ok(Math.max(...samples)>.019&&Math.min(...samples)<-.003)
  assert.ok(Math.max(...samples)-Math.min(...samples)>.027)
  p.step(space);assert.equal(p.snapshot().stride,0)
  for(let k=0;k<30;k++)p.step(GROUND_IDLE)
  assert.ok(!p.snapshot().grounded&&p.snapshot().stride===0)
  assert.ok(Math.abs(p.pose()[0]-p.snapshot().position[0])<1e-9&&Math.abs(p.pose()[2]-p.snapshot().position[2])<1e-9)
  const a=flightTurbulence(3226),b=flightTurbulence(3226),c=flightTurbulence(3227),sum=[0,0]
  let max=0
  for(let i=0;i<960;i++){
    const args=[38,745,-29,i/12,178],one=a(...args)
    assert.deepEqual(one,b(...args));assert.notDeepEqual(one,c(...args))
    sum[0]+=one[0];sum[1]+=one[1]
    max=Math.max(max,Math.hypot(...one))
  }
  assert.deepEqual(a(38,745,-29,54,0),[0,0])
  assert.ok(sum.every(v=>Math.abs(v)<1e-9)&&max>2.2&&max<4.1)
  const inAir=make({speed:35,y:650})
  repeat(inAir,GROUND_IDLE,70)
  assert.ok(inAir.snapshot().gustSpeed>.25)
})

test('v6 replay preserves ground/air state and does not reinterpret or accept old packet widths',()=>{
  const p=make(),rec=createRecorder({domain,start:p.start,environment,profile:GROUND_PROFILE})
  for(const [input,k] of [[run,120],[space,25],[GROUND_IDLE,200],[fire,87],[GROUND_IDLE,150],[look,46]]){
    repeat(p,input,k);rec.record(input,k)
  }
  const tape=rec.export();assert.ok(tape.segments.every(row=>row.length===11))
  const exact=replayer(tape,flat,domain)
  for(const tick of [11,134,220,541,tape.ticks])exact.advance(tick)
  assert.deepEqual(exact.pilot.snapshot(),p.snapshot());assert.deepEqual(exact.pilot.pose(),p.pose())
  const broken=structuredClone(tape);broken.segments[0].pop()
  assert.throws(()=>validateTape(broken,domain),/Invalid recorded command/)
  for(const profile of [LEGACY_PROFILE,PROFILE,SURF_PROFILE]){
    const r=createRecorder({domain,profile});r.record(IDLE,30)
    const older=r.export(),play=replayer(older,region.heightAt,domain)
    assert.ok(older.segments[0].length===10);play.advance(30)
    assert.equal(play.pilot.snapshot().grounded,undefined)
    assert.throws(()=>play.pilot.step(GROUND_IDLE),/Invalid boost/)
  }
})

test('v6 input keeps literal Space separate from both Q/E airbrakes and clears both on pause',async()=>{
  const {liveControls}=await import('./live-input.mjs')
  const context=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget()
  doc.hidden=false;doc.activeElement=null
  const prior={document:globalThis.document,addEventListener:globalThis.addEventListener}
  globalThis.document=doc;globalThis.addEventListener=context.addEventListener.bind(context)
  const emit=(key,kind='keydown')=>{const e=new Event(kind,{cancelable:true});e.code=key;context.dispatchEvent(e)}
  const input=liveControls(canvas,{profile:GROUND_PROFILE})
  try{
    emit('KeyQ');emit('KeyE')
    assert.equal(input.packet()[3],3);assert.equal(input.packet()[9],0)
    emit('Space');assert.equal(input.packet()[9],1)
    input.setActive(false);assert.deepEqual(input.packet(),GROUND_IDLE)
    input.setActive(true);assert.deepEqual(input.packet(),GROUND_IDLE)
  }finally{input.dispose();globalThis.document=prior.document;globalThis.addEventListener=prior.addEventListener}
})

test('v7 recharges while gliding, launches useful sub-cell pulses and never refires on a held Shift',t=>{
  const air=(profile,fuel)=>createPilot({domain,heightAt:flat,environment,start:{...st,y:1950,speed:43,fuel},profile})
  const p=air(AIR_RECHARGE_PROFILE,1),old=air(GROUND_PROFILE,1)
  repeat(p,fire,96);repeat(old,fire,96)
  assert.equal(p.snapshot().boostTicks,96)
  assert.equal(p.snapshot().chargeCooldown,RECHARGE.waitTicks/SIM_HZ)
  assert.equal(p.snapshot().grounded,false)
  assert.ok(Math.abs(p.snapshot().fuel-2/3)<1e-9)
  repeat(p,fire,RECHARGE.waitTicks);repeat(old,fire,RECHARGE.waitTicks)
  assert.equal(p.snapshot().pulses,1)
  assert.equal(jetpackInstrument(p.snapshot()).state,'release')
  assert.equal(p.snapshot().chargeCooldown,0)
  repeat(p,fire,120);repeat(old,fire,120)
  assert.equal(p.snapshot().pulses,1)
  assert.ok(Math.abs(p.snapshot().fuel-5/6)<1e-9)
  assert.ok(Math.abs(old.snapshot().fuel-2/3)<1e-9)
  repeat(p,GROUND_IDLE,121)
  assert.ok(p.snapshot().fuel>1-1e-9)
  const low=air(AIR_RECHARGE_PROFILE,.012)
  low.step(fire)
  assert.equal(low.snapshot().pulses,0)
  assert.ok(low.snapshot().fuel<.016)
  repeat(low,GROUND_IDLE,37)
  const half=low.snapshot(),paused=flightGate({request(){assert.fail('paused flight may not schedule RAF')},cancel(){}})
  paused.pause();paused.ready()
  assert.equal(paused.running,false);assert.deepEqual(half,low.snapshot())
  assert.ok(half.jetpack.cells<.25)
  assert.match(jetpackInstrument(half).label,/Charging · short pulse ready/)
  low.step(fire);repeat(low,GROUND_IDLE,30)
  assert.equal(low.snapshot().pulses,1)
  assert.ok(low.snapshot().boostTicks>10&&low.snapshot().boostTicks<24)
  assert.equal(low.snapshot().fuel,0)
  assert.ok(low.snapshot().chargeCooldown>1.6&&low.snapshot().maxHeight>1900)
  t.diagnostic(JSON.stringify({idleDelaySeconds:RECHARGE.waitTicks/SIM_HZ,
    cellFromEmptySeconds:RECHARGE.waitTicks/SIM_HZ+RECHARGE.pulseSeconds/RECHARGE.airRate,
    partialAvailablePercent:f(half.fuel*100),partialPoweredTicks:low.snapshot().boostTicks,
    chargeAfterSameGapV6:f(old.snapshot().fuel),chargeAfterSameGapV7:f(5/6)}))
})

test('v7 thermal station supports recurring deliberate pulses, not a permanent calm-air hover; v7 tapes replay exactly',t=>{
  const thermDomain=flightDomain(region,0,true,true,'thermal')
  const a=createPilot({domain:thermDomain,heightAt:region.heightAt,profile:AIR_RECHARGE_PROFILE})
  const b=createRecorder({domain:thermDomain,profile:AIR_RECHARGE_PROFILE})
  const calm=createPilot({domain,heightAt:flat,environment,start:{...st,y:1780,speed:47,fuel:1},profile:AIR_RECHARGE_PROFILE})
  let progress=0,last=0
  for(let i=0;i<6000;i++){
    if(i<2460){
      const input=i%580===120?fire:GROUND_IDLE
      a.step(input);b.record(input)
      const s=a.snapshot()
      if(s.pulses>last&&!s.grounded)progress++
      last=s.pulses
    }
    if(!calm.snapshot().grounded){
      const before=calm.snapshot()
      // Deliberately use even partial pulses: a harder anti-hover check
      // than waiting for the meter to restore one cell.
      calm.step(i%2===0&&before.jetpack.availablePulse>=before.jetpack.minimumPulse?fire:GROUND_IDLE)
    }
  }
  const ready=a.snapshot(),idle=calm.snapshot()
  assert.ok(progress>=4&&ready.positiveThermalTicks>450&&ready.maxHeight>thermDomain.start.y+250)
  assert.ok(idle.pulses>6&&idle.position[1]<1380&&idle.velocity[1]<-3,JSON.stringify({pulses:idle.pulses,y:idle.position[1],v:idle.velocity[1]}))
  assert.equal(ready.contactTicks,0);assert.equal(idle.updraft,0)
  const tape=b.export(),play=replayer(tape,region.heightAt,thermDomain)
  assert.equal(tape.profile,AIR_RECHARGE_PROFILE)
  for(const tick of [23,120,961,1923,b.ticks])play.advance(tick)
  assert.deepEqual(play.pilot.snapshot(),ready);assert.deepEqual(play.pilot.pose(),a.pose())
  t.diagnostic(JSON.stringify({actualThermalStationM:thermDomain.start.y,peakM:f(ready.maxHeight),
    airbornePulses:progress,calmBursts:idle.pulses,calmDescentM:f(1780-idle.position[1])}))
})

test('flight-only and all modes lower nose and trajectory for mouse push/W and raise them for pull/S',()=>{
  const first={...st,y:1130,speed:46},mk=p=>createPilot({domain,heightAt:flat,environment,start:first,profile:p})
  const mouse=(y,mode)=>[...GROUND_IDLE.slice(0,5),y,0,0,0,0,mode]
  const keys=(w,mode)=>[w,...GROUND_IDLE.slice(1),mode]
  const [push,pull,keyDown,keyUp,normal,allPush]=Array.from({length:6},()=>mk(PITCH_PROFILE))
  const old=mk(AIR_RECHARGE_PROFILE)
  for(const [pilot,key] of [[push,mouse(127,1)],[pull,mouse(-127,1)],[keyDown,keys(-127,1)],
    [keyUp,keys(127,1)],[normal,mouse(127,0)],[allPush,mouse(127,2)],[old,mouse(127,0).slice(0,10)]])repeat(pilot,key,132)
  for(const [p,q] of [[push,pull],[keyDown,keyUp]]){
    assert.ok(p.snapshot().aimPitch<q.snapshot().aimPitch-.35)
    assert.ok(p.snapshot().pitch<q.snapshot().pitch-.25)
    assert.ok(p.snapshot().velocity[1]<q.snapshot().velocity[1]-2)
    assert.ok(p.snapshot().position[1]<q.snapshot().position[1]-1)
  }
  assert.deepEqual(normal.snapshot(),old.snapshot());assert.deepEqual(normal.pose(),old.pose())
  assert.deepEqual(allPush.snapshot(),push.snapshot())
})

test('none and flight-only preserve walking/free-look; all flips vertical aim without altering ground travel',()=>{
  const make=(extra={})=>createPilot({domain,heightAt:flat,environment,start:{...st,...extra},profile:PITCH_PROFILE})
  const [zero,flight,all]=Array.from({length:3},()=>make())
  const aimWalk=[-127,0,0,0,0,25,0,0,0,0]
  for(const [p,mode] of [[zero,0],[flight,1],[all,2]])repeat(p,[...aimWalk,mode],45)
  assert.deepEqual(zero.snapshot(),flight.snapshot())
  assert.deepEqual(zero.snapshot().position,all.snapshot().position)
  assert.ok(zero.snapshot().aimPitch>0&&all.snapshot().aimPitch<0&&zero.snapshot().groundSpeed>4)
  const [a,b,c]=Array.from({length:3},()=>make({y:680,speed:43}))
  for(const [p,mode] of [[a,0],[b,1],[c,2]])repeat(p,[...look,mode],35)
  assert.deepEqual(a.snapshot(),b.snapshot());assert.deepEqual(a.pose(),b.pose())
  assert.deepEqual(a.snapshot().position,c.snapshot().position)
  assert.equal(a.snapshot().head[1],-c.snapshot().head[1])
  assert.notDeepEqual(a.pose(),c.pose())
})

test('pitch switches mid-flight are in the tape, and takeoff applies mouse aim only on foot',()=>{
  const p=createPilot({domain,heightAt:flat,environment,start:st,profile:PITCH_PROFILE})
  const tapeWriter=createRecorder({domain,start:p.start,environment,profile:PITCH_PROFILE})
  const record=(row,count=1)=>{repeat(p,row,count);tapeWriter.record(row,count)}
  const aim=[-127,0,0,0,0,25,0,0,0,0,1],jet=[-127,0,1,0,0,111,0,0,0,0,1]
  record(aim,45)
  const prior=p.snapshot();record(jet)
  assert.equal(p.snapshot().grounded,false)
  assert.ok(Math.abs(p.snapshot().aimPitch-(prior.aimPitch+111/127*2.2/SIM_HZ))<1e-12)
  record([...PITCH_IDLE.slice(0,5),-64,0,0,0,0,1],85)
  record([...look,2],77)
  record([...PITCH_IDLE.slice(0,5),64,0,0,0,0,0],73)
  const tape=tapeWriter.export(),replay=replayer(tape,flat,domain)
  for(const tick of [32,65,111,202,tape.ticks])replay.advance(tick)
  assert.deepEqual(p.snapshot(),replay.pilot.snapshot());assert.deepEqual(p.pose(),replay.pilot.pose())
  assert.deepEqual(tape.segments.map(r=>r.at(-1)),[1,1,1,2,0])
  const malformed=structuredClone(tape);malformed.segments[2][11]=3
  assert.throws(()=>validateTape(malformed,domain),/Invalid/)
})

test('the browser pitch selection is sampled at the next tick, defaults to None, and handles storage denial',async()=>{
  const {liveControls}=await import('./live-input.mjs')
  const preferences=new Map(),local=()=>({getItem:k=>preferences.get(k),setItem:(k,v)=>preferences.set(k,v)})
  assert.equal(pitchPreference(local),'none');assert.equal(savePitchPreference('flight',local),'flight')
  assert.equal(pitchPreference(local),'flight');assert.equal(pitchPreference(()=>{throw Error('denied')}),'none')
  assert.equal(savePitchPreference('all',()=>{throw Error('quota')}),'all')
  assert.equal(savePitchPreference('bogus',local),'none')
  const context=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget()
  doc.hidden=false;doc.activeElement=null;doc.pointerLockElement=canvas
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  const prior={document:globalThis.document,addEventListener:globalThis.addEventListener}
  globalThis.document=doc;globalThis.addEventListener=context.addEventListener.bind(context)
  let chosen='none'
  const input=liveControls(canvas,{profile:PITCH_PROFILE,pitchMode:()=>chosen})
  const pilot=createPilot({domain,heightAt:flat,environment,start:{...st,y:1350,speed:44},profile:PITCH_PROFILE})
  const delta=()=>{const e=new Event('mousemove');e.movementY=-6;e.movementX=0;doc.dispatchEvent(e)}
  try{
    delta();const normal=input.packet()
    assert.ok(normal[5]>0&&normal[7]===0&&normal[10]===0)
    const initial=pilot.snapshot().aimPitch
    pilot.step(normal);assert.ok(pilot.snapshot().aimPitch>initial)
    const before=pilot.snapshot().aimPitch
    chosen='flight';delta()
    const command=input.packet()
    assert.ok(command[5]>0&&command[7]===0&&command[10]===1)
    pilot.step(command);assert.ok(pilot.snapshot().aimPitch<before)
    chosen='all';assert.equal(input.packet()[10],2)
  }finally{input.dispose();globalThis.document=prior.document;globalThis.addEventListener=prior.addEventListener}
})

test('preflight and pause selectors share one saved setting and default to None',async()=>{
  const {readFileSync}=await import('node:fs')
  const html=readFileSync(new URL('../wingsuit.html',import.meta.url),'utf8')
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8')
  const setup=html.slice(html.indexOf('id="setup"'),html.indexOf('id="journeys"'))
  assert.match(setup,/Launch mode[\s\S]*id="pitch-welcome"/)
  assert.equal(html.split('id="pitch-mode"').length,2)
  assert.ok(html.indexOf('id="pitch-options"')<html.indexOf('id="pane-flight"'),'top-level pause selector must not be nested in a page')
  assert.ok(!main.includes("pitch-options').hidden=!coast"))
  const saved=new Map(),prefs=()=>({getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)})
  const welcome={},pause={},menus=pitchMenus([welcome,pause],prefs)
  assert.deepEqual([welcome.value,pause.value,menus.value],['none','none','none'])
  welcome.value='flight';welcome.onchange()
  assert.deepEqual([welcome.value,pause.value,menus.value],['flight','flight','flight'])
  pause.value='all';pause.onchange()
  assert.deepEqual([welcome.value,pause.value,menus.value],['all','all','all'])
  assert.equal(pitchPreference(prefs),'all')
})

test('live Authored Ridge really inverts flight pitch and stores its settings without changing the benchmark profile',()=>{
  const mk=profile=>createPilot({domain:RIDGE_DOMAIN,heightAt:()=>0,profile})
  const on=mk(RIDGE_PITCH_PROFILE),off=mk(RIDGE_PITCH_PROFILE),original=mk(PROFILE)
  const push=[0,0,0,0,0,82,0,0,0]
  repeat(on,[...push,0,1],110);repeat(off,[...push,0,0],110);repeat(original,push,110)
  assert.deepEqual(off.snapshot(),original.snapshot());assert.deepEqual(off.pose(),original.pose())
  assert.ok(on.snapshot().position[1]<off.snapshot().position[1]-2)
  assert.ok(on.snapshot().aimPitch<off.snapshot().aimPitch-.5)
  const r=createRecorder({domain:RIDGE_DOMAIN,profile:RIDGE_PITCH_PROFILE})
  r.record([...push,0,1],110)
  const replay=replayer(r.export(),()=>0,RIDGE_DOMAIN)
  replay.advance(110)
  assert.deepEqual(replay.pilot.snapshot(),on.snapshot())
})

test('aerobatics are versioned; single key taps and holds reproduce old control and poses exactly',async()=>{
  const {STUNT_PROFILE,RIDGE_STUNT_PROFILE}=await import('./controller.mjs')
  const simple=[...PITCH_IDLE]
  const rx=[RIDGE_PITCH_PROFILE,RIDGE_STUNT_PROFILE,RIDGE_DOMAIN]
  const coast=[PITCH_PROFILE,STUNT_PROFILE,domain]
  for(const [oldProfile,newProfile,area] of [rx,coast]){
    const base={domain:area,heightAt:()=>0,start:{...area.start,y:180,speed:45}}
    const old=createPilot({...base,profile:oldProfile}),next=createPilot({...base,profile:newProfile})
    for(const [field,value,n] of [[1,127,1],[1,0,20],[1,-127,85],[0,127,40],[0,-127,30],[0,0,24]]){
      simple[field]=value
      for(let i=0;i<n;i++){old.step(simple);next.step([...simple,0])}
      simple[field]=0
      const {aerobatics,wingContacts,...unchanged}=next.snapshot()
      assert.equal(aerobatics.phase,'idle');assert.equal(wingContacts,0)
      assert.deepEqual(unchanged,old.snapshot());assert.deepEqual(next.pose(),old.pose())
    }
  }
})

test('four aerobatic directions rotate a continuous full local turn; Steady camera changes no position',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const relative=(a,b)=>{
    const [x,y,z,w]=a,[X,Y,Z,W]=b
    return [-x*W+w*X-y*Z+z*Y,-y*W+w*Y-z*X+x*Z,-z*W+w*Z-x*Y+y*X,w*W+x*X+y*Y+z*Z]
  }
  for(let kind=1;kind<=4;kind++){
    const p=createPilot({domain,heightAt:()=>0,environment,start:{...st,y:1100,speed:47},profile:STUNT_PROFILE})
    const man=[...STUNT_IDLE];man[11]=kind
    p.step(man)
    let prior=relative(p.pose(true).slice(3,7),p.pose().slice(3,7)),path=0,largest=0,half=null
    const count=kind<=2?96:110
    const localAxis=kind<=2?2:0,direction=kind===1||kind===4?1:-1
    for(let i=1;i<count;i++){
      p.step(STUNT_IDLE)
      const steady=p.pose(true),view=p.pose(),q=relative(steady.slice(3,7),view.slice(3,7))
      assert.deepEqual(steady.slice(0,3),view.slice(0,3))
      const d=2*Math.acos(Math.min(1,Math.abs(q.reduce((s,x,j)=>s+x*prior[j],0))))
      path+=d;largest=Math.max(largest,d);prior=q
      if(i===count/2-1)half=q
    }
    assert.ok(half[localAxis]*direction>.9999)
    assert.ok(Math.abs(half[3])<1e-5)
    assert.ok(Math.abs(path-2*Math.PI)<1e-3&&largest<.14,JSON.stringify({kind,path,largest}))
    assert.equal(p.snapshot().aerobatics.phase,'idle')
    assert.equal(p.snapshot().pulses,0)
  }
})

test('hard left/right carve, full dive, and nose-up Shift use real momentum with ordinary fuel rules',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const straight={...domain,environment,convective:{...domain.convective,column:()=>()=>0}}
  const setup=()=>createPilot({domain:straight,environment,heightAt:()=>0,start:{...st,y:950,speed:47},profile:STUNT_PROFILE})
  function pass(kind,until,boost=false){
    const p=setup()
    for(let i=0;i<until;i++){
      const a=[...STUNT_IDLE]
      if(kind<=2)a[1]=kind===1?127:-127
      else a[0]=kind===3?-127:127
      a[2]=boost&&i>=235&&i<331?1:0
      a[11]=8*kind+(i===0?kind:0)
      p.step(a)
    }
    return p
  }
  const lh=pass(1,435).snapshot(),rh=pass(2,435).snapshot()
  assert.ok(lh.yaw>.49&&rh.yaw<-.49)
  assert.ok(lh.position[0]<st.x-20&&rh.position[0]>st.x+20)
  const down=pass(3,980),dv=down.snapshot().velocity,[X,Y,Z,W]=down.pose().slice(3,7)
  assert.ok(2*(W*X-Y*Z)<-.99)
  assert.ok(dv[1]<-1.75*Math.hypot(dv[0],dv[2]))
  const ordinaryFlare=pass(4,331).snapshot(),rise=pass(4,331,true).snapshot(),starting=pass(4,235).snapshot()
  assert.equal(ordinaryFlare.pulses,0);assert.ok(ordinaryFlare.velocity[1]<0)
  assert.equal(rise.pulses,1);assert.equal(rise.boostTicks,96)
  assert.ok(rise.velocity[1]>8&&rise.chargeCooldown>1.75)
  assert.ok(Math.hypot(rise.velocity[0],rise.velocity[2])<Math.hypot(starting.velocity[0],starting.velocity[2])-3)
  const later=pass(4,435,true).snapshot()
  assert.ok(later.position[1]>starting.position[1])
})

test('released second tap does not re-latch, wing strike and ground landing settle the maneuver',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const start={...st,x:0,z:0,y:21,speed:44},configuration={domain,environment,profile:STUNT_PROFILE}
  const clear=()=>0,a=[...STUNT_IDLE],continuation=[...STUNT_IDLE]
  a[1]=continuation[1]=127;a[11]=9;continuation[11]=8
  const p=createPilot({...configuration,heightAt:clear,start:{...start,y:200}})
  p.step(a);repeat(p,continuation,12);p.step(STUNT_IDLE);repeat(p,continuation,140)
  assert.equal(p.snapshot().aerobatics.phase,'idle')
  const wall=(x,z)=>x<-.84&&z<-7?32:0
  const tip=createPilot({...configuration,start,heightAt:wall})
  tip.step(a);repeat(tip,continuation,24)
  assert.equal(tip.snapshot().wingContacts,1)
  assert.equal(tip.snapshot().aerobatics.phase,'unwind')
  assert.ok(tip.snapshot().position[0]>-.84&&!tip.grounded)
  repeat(tip,continuation,40);assert.equal(tip.snapshot().aerobatics.phase,'idle')
  const land=createPilot({...configuration,start:{...start,y:11},heightAt:clear})
  land.step(a);repeat(land,continuation,88)
  assert.ok(land.grounded)
  assert.equal(land.snapshot().landings,1)
  repeat(land,a,100)
  assert.equal(land.snapshot().aerobatics.phase,'idle')
  assert.equal(land.snapshot().position[1],environment.groundClearance)
})

test('aerobatic tape replays 360 degrees, release and reset deterministically from a bookmark',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const start={...st,y:1200,speed:44}
  const p=createPilot({domain,start,heightAt:flat,environment,profile:STUNT_PROFILE})
  const writer=createRecorder({domain,start,environment,profile:STUNT_PROFILE})
  const steer=(held,edge)=>{const a=[...STUNT_IDLE];a[0]=-127;a[11]=held*8+edge;return a}
  const record=(a,n)=>{writer.record(a,n);repeat(p,a,n)}
  record(steer(3,3),1);record(steer(3,0),219);record(steer(0,5),1);record(STUNT_IDLE,55)
  const saved=writer.export(),player=replayer(saved,flat,domain)
  for(const tick of [50,110,219,221,saved.ticks])player.advance(tick)
  assert.deepEqual(player.pilot.snapshot(),p.snapshot());assert.deepEqual(player.pilot.pose(),p.pose())
  const invalid=structuredClone(saved);invalid.segments[0][12]=19
  assert.throws(()=>validateTape(invalid,domain),/Invalid aerobatic command/)
})

test('live camera bank follows the turn without changing integrated flight or benchmark poses',async()=>{
  const {STUNT_PROFILE,RIDGE_STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  for(const [profile,area] of [[RIDGE_STUNT_PROFILE,RIDGE_DOMAIN],[STUNT_PROFILE,domain]])for(const sign of [-1,1]){
    const pilot=createPilot({domain:area,profile,heightAt:()=>0,start:{...area.start,y:220,yaw:0,speed:47},
      environment:{...area.environment,windSpeed:0,thermalStrength:0}})
    const input=STUNT_IDLE.slice()
    input[4]=sign*75
    repeat(pilot,input,34)
    repeat(pilot,STUNT_IDLE,30)
    const state=pilot.snapshot(),fixed=pilot.pose()
    const live=pilot.pose(false,true)
    const tilt=([,,,x,y,z,w])=>2*(x*y+z*w)
    assert.ok(Math.sign(state.position[0]-pilot.start.x)===-sign)
    assert.ok(tilt(live)*sign>.02&&tilt(fixed)*sign>.02)
    assert.ok(metres(live.slice(0,3),fixed.slice(0,3))<.12)
    assert.deepEqual(pilot.snapshot(),state)
    assert.deepEqual(pilot.pose(),fixed)
  }
})

test('mounted live camera shows all four full inversions; explicit horizon lock stays up',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const up=([,,,x,,z])=>1-2*(x*x+z*z)
  const distance=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.slice(3,7).reduce((sum,n,i)=>sum+n*b[3+i],0))))
  for(let kind=1;kind<=4;kind++){
    const p=createPilot({domain,heightAt:()=>0,environment,start:{...st,y:950,speed:47},profile:STUNT_PROFILE})
    const n=kind<=2?96:110,trigger=STUNT_IDLE.slice()
    trigger[11]=kind
    let last=p.pose(false,true),travel=0
    for(let i=0;i<n;i++){
      p.step(i?STUNT_IDLE:trigger)
      const state=p.snapshot(),dynamic=p.pose(false,true),steady=p.pose(true,true)
      assert.ok(metres(dynamic.slice(0,3),steady.slice(0,3))<.42)
      assert.deepEqual(p.snapshot(),state)
      const jump=distance(last,dynamic)
      assert.ok(jump<.19,JSON.stringify({kind,i,jump}))
      travel+=jump;last=dynamic
      if(i===n/2-1){assert.ok(up(dynamic)<-.8);assert.ok(up(steady)>.8)}
    }
    assert.ok(travel>5.9&&up(last)>.75)
  }
})

test('live head buffet follows the physics gust and is deterministic without affecting fixed poses',async()=>{
  const {STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const start={...st,y:910,yaw:0,bank:0,speed:44}
  const p=createPilot({domain,heightAt:()=>0,environment,start,profile:STUNT_PROFILE})
  const control=createPilot({domain,heightAt:()=>0,environment,start,profile:STUNT_PROFILE})
  const rightY=([,,,x,y,z,w])=>2*(x*y+z*w)
  const noseY=([,,,x,y,z,w])=>2*(x*w-y*z)
  const roll=pose=>Math.asin(Math.max(-1,Math.min(1,rightY(pose)/Math.max(.01,Math.sqrt(1-noseY(pose)**2)))))
  let peak=0,previous=null
  for(let i=0;i<170;i++){
    p.step(STUNT_IDLE);control.step(STUNT_IDLE)
    const q=p.pose(false,true),s=p.snapshot()
    const buffet=roll(q)-.62*s.bank
    peak=Math.max(peak,Math.abs(buffet))
    if(previous!==null)assert.ok(Math.abs(buffet-previous)<.025)
    previous=buffet
    assert.ok(Math.abs(roll(p.pose(true,true))-.18*s.bank)<1e-10)
    assert.deepEqual(p.pose(),control.pose())
    assert.deepEqual(q,control.pose(false,true))
  }
  assert.ok(peak>.005&&peak<.12,JSON.stringify({peak}))
})

test('camera picker syncs launch and pause, persists choices and respects Reduced Motion in Auto',async()=>{
  const {cameraMenus}=await import('./camera-mode.mjs')
  const ui=[{},{}],values=new Map()
  const storage=()=>({getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)})
  const choice=cameraMenus(ui,storage)
  assert.deepEqual(ui.map(c=>c.value),['auto','auto'])
  assert.equal(choice.steady(true),true)
  assert.equal(choice.followsTricks,true)
  assert.equal(choice.steady(false),false)
  ui[0].value='dynamic';ui[0].onchange()
  assert.equal(ui[1].value,'dynamic');assert.equal(choice.steady(true),false)
  ui[1].value='steady';ui[1].onchange()
  assert.equal(ui[0].value,'steady');assert.equal(cameraMenus([{}],storage).steady(false),true)
  assert.equal(choice.followsTricks,true)
  ui[0].value='horizon';ui[0].onchange()
  assert.equal(ui[1].value,'horizon')
  assert.equal(choice.followsTricks,false)
  assert.equal(cameraMenus([{}],storage).followsTricks,false)
})

test('directional boost adds speed in a dive and follows a pulled-up nose without an upward assist',async t=>{
  const {BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const area={...domain,convective:{...domain.convective,column:()=>()=>0}}
  const make=pitch=>createPilot({domain:area,heightAt:()=>0,environment,
    start:{...st,y:600,pitch,speed:44},profile:BOOST_PROFILE})
  const go=STUNT_IDLE.slice();go[2]=1
  const pull=STUNT_IDLE.slice();pull[5]=127;pull[0]=127
  const dive=make(-.28),plain=make(-.28)
  dive.step(go);plain.step(STUNT_IDLE)
  assert.ok(dive.snapshot().velocity[1]<plain.snapshot().velocity[1]-.05)
  assert.ok(dive.snapshot().velocity[2]<plain.snapshot().velocity[2]-.12)
  repeat(dive,STUNT_IDLE,79);repeat(plain,STUNT_IDLE,79)
  const diveSpeed=dive.snapshot().airSpeed,plainSpeed=plain.snapshot().airSpeed
  assert.ok(diveSpeed>plainSpeed+12)
  repeat(dive,pull,290);repeat(plain,pull,290)
  assert.ok(dive.snapshot().velocity[1]>1)
  assert.ok(dive.snapshot().velocity[1]>plain.snapshot().velocity[1]+6)
  assert.equal(dive.snapshot().boostTicks,96)
  assert.equal(dive.snapshot().pulses,1)
  const up=make(.30),coast=make(.30)
  repeat(up,pull,45);repeat(coast,pull,45)
  up.step(go);coast.step(STUNT_IDLE)
  assert.ok(up.snapshot().velocity[1]>coast.snapshot().velocity[1]+.10)
  assert.ok(up.snapshot().velocity[2]<coast.snapshot().velocity[2]-.09)
  t.diagnostic(JSON.stringify({boostedDiveMps:diveSpeed,unpoweredDiveMps:plainSpeed,
    boostedVerticalAfterPull:dive.snapshot().velocity[1],unpoweredVerticalAfterPull:plain.snapshot().velocity[1]}))
})

test('directional ground boost obeys aim, has no launch kick, and new tapes replay without altering old profiles',async()=>{
  const {BOOST_PROFILE,STUNT_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const start={...st,pitch:0},options={domain,start,environment,heightAt:flat}
  const level=createPilot({...options,profile:BOOST_PROFILE})
  const old=createPilot({...options,profile:STUNT_PROFILE})
  const go=STUNT_IDLE.slice();go[2]=1
  level.step(go);old.step(go)
  assert.ok(level.grounded&&level.snapshot().fuel===1)
  assert.ok(!old.grounded&&old.snapshot().velocity[1]>5)
  const nose={...start,pitch:.65},up=createPilot({...options,start:nose,profile:BOOST_PROFILE})
  const tape=createRecorder({domain,start:nose,environment,profile:BOOST_PROFILE})
  up.step(go);tape.record(go,1)
  assert.ok(up.snapshot().velocity[1]>0&&up.snapshot().velocity[1]<.09)
  repeat(up,STUNT_IDLE,95);tape.record(STUNT_IDLE,95)
  assert.ok(!up.grounded&&up.snapshot().velocity[2]<-10)
  const saved=replayer(tape.export(),flat,domain)
  saved.advance(96)
  assert.deepEqual(saved.pilot.snapshot(),up.snapshot())
})

test('directional free look exposes and moves the body without steering or changing flight',async()=>{
  const {BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const options={domain,environment,heightAt:()=>0,start:{...st,y:650,speed:45},profile:BOOST_PROFILE}
  const p=createPilot(options),ref=createPilot(options)
  const look=STUNT_IDLE.slice();look[6]=127;look[7]=-127;look[8]=1
  repeat(p,look,190);repeat(ref,STUNT_IDLE,190)
  const state=p.snapshot(),same=ref.snapshot()
  assert.ok(state.head[0]>2.5&&state.head[1]<-1.3&&p.showFlyer())
  assert.deepEqual(state.position,same.position)
  assert.deepEqual(state.velocity,same.velocity)
  assert.deepEqual(p.flyerState().orientation,ref.flyerState().orientation)
  assert.deepEqual(p.flyerState().modelOrigin,ref.flyerState().modelOrigin)
  const eyeTravel=metres(p.pose(false,true).slice(0,3),ref.pose(false,true).slice(0,3))
  assert.ok(eyeTravel>.04&&eyeTravel<.20,'The eyes orbit the neck; the torso does not move')
  assert.notDeepEqual(p.pose(false,true),ref.pose(false,true))
  const strafe=STUNT_IDLE.slice();strafe[1]=90
  repeat(p,strafe,120)
  assert.ok(p.flyerState().strafe>.6&&!p.showFlyer())
})

test('live suit pose tucks smoothly in all four tricks, opens on braking, and settles after release',async()=>{
  const {BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const {MANEUVER}=await import('./aerobatics.mjs')
  const options={domain,environment,heightAt:()=>0,start:{...st,y:650,speed:45},profile:BOOST_PROFILE}
  for(const kind of [MANEUVER.left,MANEUVER.right,MANEUVER.dive,MANEUVER.rise]){
    const p=createPilot(options)
    assert.equal(p.flyerState().wingTuck,0)
    const tap=STUNT_IDLE.slice(); tap[11]=kind
    p.step(tap)
    assert.ok(p.flyerState().wingTuck>0&&p.flyerState().wingTuck<.16)
    repeat(p,STUNT_IDLE,31)
    assert.ok(p.flyerState().wingTuck>.96)
    repeat(p,STUNT_IDLE,259)
    assert.equal(p.flyerState().wingTuck,0)
  }
  const p=createPilot(options)
  const brake=STUNT_IDLE.slice(); brake[3]=1
  repeat(p,brake,120)
  assert.ok(p.flyerState().wingFlare>.499&&p.flyerState().wingFlare<=.5)
  brake[3]=3
  repeat(p,brake,120)
  assert.ok(p.flyerState().wingFlare>.999)
  repeat(p,STUNT_IDLE,120)
  assert.ok(p.flyerState().wingFlare<.001)
  // Reading a visual pose is side-effect-free and not part of the tape schema.
  const before=p.snapshot()
  p.flyerState()
  assert.deepEqual(p.snapshot(),before)
})


test('left and right bank lower the inside wing at off-axis headings and visible dive angles',async()=>{
  const {BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const rightY=([x,y,z,w])=>2*(x*y+z*w)
  for(const yaw of [-2.5,-Math.PI/2,.8,Math.PI/2,2.9])for(const sign of [-1,1]){
    const p=createPilot({domain,heightAt:()=>0,environment:{...environment,windSpeed:0},profile:BOOST_PROFILE,
      start:{...st,y:850,yaw,bank:sign*.55,pitch:-.43,speed:45}})
    assert.ok(rightY(p.pose(true,true).slice(3,7))*sign>.05)
    assert.ok(rightY(p.pose(false,true).slice(3,7))*sign>.2)
    assert.ok(rightY(p.flyerState().orientation)*sign>.30)
    // Live presentation doesn't mutate or replace the benchmark pose.
    const fixed=p.pose()
    p.pose(false,true);p.flyerState()
    assert.deepEqual(p.pose(),fixed)
    p.step(STUNT_IDLE)
  }
})

test('actual live keyboard events trigger each trick and invert the Dynamic view; ordinary holds do not',async()=>{
  const {liveControls}=await import('./live-input.mjs')
  const {BOOST_PROFILE,RIDGE_BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const events=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget()
  doc.hidden=false;doc.activeElement=canvas
  const prior={document:globalThis.document,addEventListener:globalThis.addEventListener}
  globalThis.document=doc;globalThis.addEventListener=events.addEventListener.bind(events)
  const fire=(code,type,timeStamp,repeat=false)=>{
    const e=new Event(type,{cancelable:true})
    Object.assign(e,{code,repeat});Object.defineProperty(e,'timeStamp',{value:timeStamp})
    events.dispatchEvent(e)
  }
  try{
    for(const [area,profile] of [[domain,BOOST_PROFILE],[RIDGE_DOMAIN,RIDGE_BOOST_PROFILE]]){
      const options={domain:area,profile,heightAt:()=>0,environment:{...area.environment,windSpeed:0,thermalStrength:0},start:{...area.start,y:220,speed:45}}
      for(const [idx,key] of ['KeyA','KeyD','KeyW','KeyS'].entries()){
        const p=createPilot(options),input=liveControls(canvas,{profile,onGround:()=>p.grounded})
        try{
          fire(key,'keydown',0);p.step(input.packet())
          fire(key,'keydown',80,true);p.step(input.packet())
          fire(key,'keyup',180);p.step(input.packet())
          assert.equal(p.snapshot().aerobatics.phase,'idle')
          fire(key,'keydown',330);fire(key,'keyup',360)
          const packet=input.packet()
          assert.equal(packet[11],idx+1)
          p.step(packet)
          assert.equal(p.snapshot().aerobatics.phase,'spin')
          repeat(p,STUNT_IDLE,idx<2?47:54)
          const up=([,,,x,,z])=>1-2*(x*x+z*z)
          assert.ok(up(p.pose(false,true))<-.9&&up(p.pose(true,true))>.85)
          assert.ok(up(p.pose(true,true,true))<-.9,'Damping automatic motion must not hide intentional tricks')
          repeat(p,STUNT_IDLE,65)
          assert.equal(p.snapshot().aerobatics.phase,'idle')
          assert.ok(up(p.pose(false,true))>.75)
        }finally{input.dispose()}
      }
      const low=createPilot({...options,start:{...options.start,y:5}})
      const trick=STUNT_IDLE.slice();trick[11]=1;low.step(trick)
      assert.match(low.stuntNotice(),/Climb/);assert.equal(low.snapshot().aerobatics.phase,'idle')
    }
  }finally{globalThis.document=prior.document;globalThis.addEventListener=prior.addEventListener}
})

test('the actual Residen3d and stock render cameras invert their world rays at the midpoint of deliberate tricks',async()=>{
  const [{createResidentCamera},{createStockCamera},{readFile},{cameraMenus},{BOOST_PROFILE,STUNT_IDLE}]=await Promise.all([
    import('../graph/camera-bridge.mjs'),import('../graph/camera-stock.mjs'),import('node:fs/promises'),import('./camera-mode.mjs'),import('./controller.mjs')])
  const lens={near:.8,far:34000},cams=[
    await createResidentCamera(await readFile(new URL('../graph/camera.wasm',import.meta.url)),1920,1080,lens),
    createStockCamera(1920,1080,lens)]
  for(const [mode,reduced] of [['auto',true],['steady',false],['dynamic',false],['horizon',false]]){
    const picker=cameraMenus([],()=>({getItem:()=>mode}))
    for(let kind=1;kind<=4;kind++){
      const p=createPilot({domain,heightAt:()=>0,environment,start:{...st,y:950,speed:47},profile:BOOST_PROFILE})
      const key=STUNT_IDLE.slice();key[11]=kind;p.step(key)
      repeat(p,STUNT_IDLE,kind<=2?47:54)
      const pose=p.pose(picker.steady(reduced),true,picker.followsTricks)
      for(const camera of cams){
        const {uniforms:u}=camera.prepare(pose,0)
        // The inverse projection is in slots 16..31. Projected screen +Y
        // points to world-down at 180 degrees. This checks the actual
        // camera packet consumed by the shader, not just the pilot state.
        const rayUp=u[21]/Math.hypot(u[20],u[21],u[22])
        assert.ok(mode==='horizon'?rayUp>.8:rayUp<-.8,JSON.stringify({mode,kind,rayUp}))
      }
    }
  }
})


test('RMB detaches mouse aim only: held keyboard, boost, brakes and trick commands still reach the pilot',async()=>{
  const {liveControls}=await import('./live-input.mjs')
  const {BOOST_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const doc=new EventTarget(),page=new EventTarget(),canvas=new EventTarget()
  doc.activeElement=canvas;doc.hidden=false;canvas.focus=()=>{}
  const saved={document:globalThis.document,addEventListener:globalThis.addEventListener}
  globalThis.document=doc;globalThis.addEventListener=page.addEventListener.bind(page)
  const p=createPilot({domain,heightAt:()=>0,environment,start:{...st,y:900,speed:48},profile:BOOST_PROFILE})
  const ref=createPilot({domain,heightAt:()=>0,environment,start:{...st,y:900,speed:48},profile:BOOST_PROFILE})
  const input=liveControls(canvas,{profile:BOOST_PROFILE,onGround:()=>p.grounded})
  const fire=(target,type,extras,stamp)=>{
    const event=new Event(type,{cancelable:true});Object.assign(event,extras)
    if(stamp!==undefined)Object.defineProperty(event,'timeStamp',{value:stamp})
    target.dispatchEvent(event)
  }
  try{
    fire(canvas,'pointerdown',{button:2})
    fire(doc,'mousemove',{movementX:-30,movementY:12})
    fire(page,'keydown',{code:'KeyA'},10)
    fire(page,'keyup',{code:'KeyA'},80)
    fire(page,'keydown',{code:'KeyA'},180)
    fire(page,'keydown',{code:'ShiftLeft'},181)
    fire(page,'keydown',{code:'KeyQ'},182)
    fire(page,'keydown',{code:'Space'},183)
    for(let i=0;i<60;i++){
      if(i%2===0)fire(doc,'mousemove',{movementX:-16,movementY:6})
      const k=[...input.packet()]
      assert.equal(k[4],0);assert.equal(k[5],0)
      assert.equal(k[1],127);assert.equal(k[2],1);assert.equal(k[3],1);assert.equal(k[8],1);assert.equal(k[9],1)
      p.step(k);k[6]=k[7]=k[8]=0;ref.step(k)
    }
    assert.deepEqual(p.snapshot().position,ref.snapshot().position)
    assert.deepEqual(p.snapshot().velocity,ref.snapshot().velocity)
    assert.equal(p.snapshot().aerobatics.kind,1);assert.equal(p.snapshot().pulses,1)
    assert.deepEqual(p.flyerState().modelOrigin,ref.flyerState().modelOrigin)
    assert.ok(metres(p.pose(false,true).slice(0,3),ref.pose(false,true).slice(0,3))>.01)
    fire(doc,'mouseup',{button:2})
    fire(doc,'mousemove',{movementX:-30,movementY:12})
    assert.equal(input.packet()[8],0)
  }finally{input.dispose();globalThis.document=saved.document;globalThis.addEventListener=saved.addEventListener}
})

test('all four held tricks keep steering and actual acceleration through the 360 degree crossing',async t=>{
  const {BOOST_PROFILE,FLOW_PROFILE,RIDGE_FLOW_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const {ridgeWorldDomain}=await import('../showcase/ridge-region.mjs')
  const ridge=ridgeWorldDomain(1,false,false)
  for(const [profile,area] of [[FLOW_PROFILE,domain],[RIDGE_FLOW_PROFILE,ridge]]){
    const base={...area,environment:{...area.environment,windSpeed:0,thermalStrength:0},
      convective:{...area.convective,column:()=>()=>0}}
    const options={domain:base,heightAt:()=>0,start:{...base.start,y:850,yaw:0,pitch:0,bank:0,speed:45}}
    const direction=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.slice(3,7).reduce((n,v,k)=>n+v*b[k+3],0))))*180/Math.PI
    for(let kind=1;kind<=4;kind++){
      const cap=kind<=2?96:110,tail=STUNT_IDLE.slice(),keyIndex=kind<=2?1:0
      const sign=kind===1||kind===4?1:-1
      tail[keyIndex]=127*sign;tail[11]=kind*8
      const trigger=tail.slice();trigger[11]+=kind
      const pilot=createPilot({...options,profile}),legacy=createPilot({...options,profile:BOOST_PROFILE})
      const tape=createRecorder({...options,profile})
      const states=[],views=[]
      for(let i=1;i<=cap+12;i++){
        const input=i===1?trigger:tail
        pilot.step(input);legacy.step(input);tape.record(input)
        if(i>=cap-2&&i<=cap+2){states.push(pilot.snapshot());views.push(pilot.pose(false,true,true))}
        if(i===cap)assert.equal(legacy.snapshot().aerobatics.follow,0)
      }
      assert.equal(states[1].aerobatics.phase,'spin')
      const crossing=states[2]
      assert.equal(crossing.aerobatics.phase,'hold')
      assert.ok(crossing.aerobatics.follow>=.55&&crossing.aerobatics.follow<states[3].aerobatics.follow)
      const next=crossing.velocity.map((v,i)=>v-states[1].velocity[i])
      assert.ok(Math.hypot(...next)<.17,'handoff must not add a velocity impulse')
      assert.ok(direction(views[1],views[2])>.45&&direction(views[1],views[2])<3,'camera must not stop or snap')
      if(kind<=2){
        assert.ok(-sign*crossing.velocity[0]>.1&&-sign*next[0]>.025)
        assert.ok(sign*crossing.bank>.18)
      }else{
        const [x,y,z,w]=views[2].slice(3,7)
        const nose=2*(x*w-y*z)
        assert.ok(sign*nose>.50&&sign*next[1]>.015)
      }
      const replay=replayer(tape.export(),options.heightAt,base)
      replay.advance(tape.ticks);assert.deepEqual(pilot.snapshot(),replay.pilot.snapshot())
      // An already latched hold can be released during the end of the roll
      // or flip. It must taper, not get re-armed by a late key-down.
      const releasePilot=createPilot({...options,profile})
      releasePilot.step(trigger);repeat(releasePilot,tail,cap-8)
      const before=releasePilot.snapshot().aerobatics.follow
      releasePilot.step(STUNT_IDLE)
      assert.ok(before>0&&releasePilot.snapshot().aerobatics.follow<=before)
      repeat(releasePilot,tail,46)
      assert.equal(releasePilot.snapshot().aerobatics.phase,'idle')
      if(profile===FLOW_PROFILE)t.diagnostic(JSON.stringify({kind,follow:crossing.aerobatics.follow,
        bankDegrees:crossing.bank*180/Math.PI,cameraDegreesPerTick:direction(views[1],views[2]),velocity:crossing.velocity,delta:next}))
    }
  }
})

test('coasting, simple inputs, and a released trick keep the prior trajectory; the new behavior requires a hold',async()=>{
  const {BOOST_PROFILE,FLOW_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const opt={domain,heightAt:()=>0,environment,start:{...st,y:950,speed:47}}
  for(let kind=1;kind<=4;kind++){
    const old=createPilot({...opt,profile:BOOST_PROFILE}),flow=createPilot({...opt,profile:FLOW_PROFILE})
    const key=STUNT_IDLE.slice();key[11]=kind
    old.step(key);flow.step(key)
    const normal=STUNT_IDLE.slice();normal[kind<=2?1:0]=kind===1||kind===4?127:-127
    repeat(old,normal,220);repeat(flow,normal,220)
    assert.deepEqual(flow.snapshot(),old.snapshot())
    assert.deepEqual(flow.pose(),old.pose())
  }
})

test('ground pressure lifts off level; holding Shift draws all cells without a dead tick',async t=>{
  const {PACK_PROFILE,FLOW_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const calm={...domain,convective:{...domain.convective,column:()=>()=>0}}
  const opt={domain:calm,environment,heightAt:flat,start:{...st,pitch:0},profile:PACK_PROFILE}
  const go=STUNT_IDLE.slice();go[2]=1
  const p=createPilot(opt),old=createPilot({...opt,profile:FLOW_PROFILE})
  const tape=createRecorder(opt)
  const samples={}
  for(let i=1;i<=288;i++){
    p.step(go);old.step(go);tape.record(go)
    const state=p.snapshot()
    assert.equal(state.boostTicks,i);assert.ok(state.boosting&&!p.grounded)
    if([1,96,192,288].includes(i))samples[i]=state
  }
  assert.ok(old.grounded&&old.snapshot().fuel===1)
  assert.ok(samples[1].velocity[1]>.14&&samples[1].velocity[1]<.35,'first tick adds acceleration, not a teleport')
  assert.ok(samples[96].position[1]-st.y>6&&samples[96].velocity[1]>12)
  assert.ok(samples[288].position[1]-st.y>20)
  assert.equal(samples[288].pulses,1);assert.equal(samples[288].liftOffs,1)
  assert.equal(samples[288].fuel,0)
  repeat(p,go,380)
  assert.equal(p.snapshot().pulses,1,'a dry held key must not auto-stutter on recharging')
  assert.ok(p.snapshot().fuel>.1)
  p.step(STUNT_IDLE);p.step(go)
  assert.equal(p.snapshot().pulses,2)
  const replay=replayer(tape.export(),flat,calm);replay.advance(288)
  assert.deepEqual(replay.pilot.snapshot(),samples[288])
  t.diagnostic(JSON.stringify(Object.entries(samples).map(([tick,s])=>({tick,gain:s.position[1]-st.y,vy:s.velocity[1],fuel:s.fuel}))))
})

test('letting go cuts thrust immediately; initial airborne thrust is unchanged and continuous',async()=>{
  const {PACK_PROFILE,RIDGE_PACK_PROFILE,FLOW_PROFILE,RIDGE_FLOW_PROFILE,STUNT_IDLE}=await import('./controller.mjs')
  const {ridgeWorldDomain}=await import('../showcase/ridge-region.mjs')
  const go=STUNT_IDLE.slice();go[2]=1
  for(const [profile,previous,area] of [[PACK_PROFILE,FLOW_PROFILE,domain],[RIDGE_PACK_PROFILE,RIDGE_FLOW_PROFILE,ridgeWorldDomain(1,false,false)]]){
    const opt={domain:area,heightAt:()=>0,start:{...area.start,y:920,pitch:.4,speed:42}}
    const p=createPilot({...opt,profile}),old=createPilot({...opt,profile:previous})
    repeat(p,go,96);repeat(old,go,96)
    assert.equal(p.snapshot().boostTicks,96)
    assert.deepEqual(p.snapshot().position,old.snapshot().position)
    assert.deepEqual(p.snapshot().velocity,old.snapshot().velocity)
    const fuel=p.snapshot().fuel
    p.step(STUNT_IDLE)
    assert.equal(p.snapshot().boosting,false)
    assert.equal(p.snapshot().fuel,fuel)
    assert.equal(p.snapshot().jetpack.remainingPulse,0)
    p.step(go);assert.ok(p.snapshot().boosting)
  }
})
