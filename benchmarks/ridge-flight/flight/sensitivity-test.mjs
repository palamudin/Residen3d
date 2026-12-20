import test from 'node:test'
import assert from 'node:assert/strict'
import {sensitivityMenus,defaultSensitivity} from './sensitivity.mjs'
import {directPointer,pointerStream,lockMouse} from './pointer.mjs'
import {createFlightPerformance} from './performance.mjs'
import {liveControls} from './live-input.mjs'
import {POINTER_PROFILE,RIDGE_POINTER_PROFILE,PACK_PROFILE,RIDGE_PACK_PROFILE,STUNT_IDLE,
  inputPacket,createPilot,RIDGE_DOMAIN,POINTER_IDLE} from './controller.mjs'
import {createRecorder,replayer} from './tape.mjs'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'

test('both sliders persist independently, recover from bad data and reset while paused',()=>{
  let stored='{"mouse":0.5,"view":900}'
  const elements={},get=id=>elements[id]??={setAttribute(k,v){this[k]=v}}
  const storage=()=>({getItem:()=>stored,setItem:(_,text)=>{stored=text}})
  const current=sensitivityMenus(get,storage)
  assert.deepEqual(current,{mouse:.5,view:2})
  const adjust=(axis,v)=>{
    const control=get(axis+'-sensitivity')
    control.valueAsNumber=v;control.oninput()
    assert.equal(control['aria-valuetext'],get(axis+'-sensitivity-value').value)
  }
  adjust('view',3.25);adjust('mouse',.75)
  assert.deepEqual(current,{mouse:.75,view:3.25})
  assert.deepEqual(sensitivityMenus(get,storage),current)
  get('sensitivity-reset').onclick()
  assert.deepEqual(JSON.parse(stored),defaultSensitivity)
  stored='{old'
  assert.deepEqual(sensitivityMenus(get,storage),defaultSensitivity)
  const privateMode=sensitivityMenus(get,()=>{throw Error('Access denied')})
  adjust('view',4)
  assert.deepEqual(privateMode,{mouse:1,view:4})
  get('sensitivity-reset').onclick()
  assert.deepEqual(privateMode,defaultSensitivity)
})

const send=(target,name,fields={})=>target.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),fields))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' != '+b)
const heightAt=()=>20
function withInput(pilot,sensitivity,callback){
  const context=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget()
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  canvas.focus=()=>{};canvas.setPointerCapture=()=>{}
  doc.onpointerrawupdate=null
  const previous={document:globalThis.document,addEventListener:globalThis.addEventListener}
  globalThis.document=doc;globalThis.addEventListener=context.addEventListener.bind(context)
  const live=liveControls(canvas,{profile:pilot.profile,readPointer:pilot.readPointer,sensitivity})
  const motion=(x,y)=>send(doc,'pointerrawupdate',{movementX:x,movementY:y})
  try{callback({doc,canvas,live,motion,packet:()=>[...live.packet()]})}
  finally{live.dispose();Object.assign(globalThis,previous)}
}
test('every motion affects the next display pose even when the solver has taken zero steps',()=>{
  const sensitivity={...defaultSensitivity}
  const pilot=createPilot({profile:RIDGE_POINTER_PROFILE,heightAt})
  const frame=target=>pilot.pose(true,true,false,target)
  const before=frame()
  withInput(pilot,sensitivity,({doc,canvas,live,motion,packet})=>{
    send(canvas,'pointerdown',{button:2});motion(-100,25)
    const first=frame(live.preview)
    assert.notDeepEqual(first,before)
    assert.deepEqual(frame(),before)
    close(live.preview.headYaw,.315)
    assert.equal(live.preview.yaw,null)
    for(let i=0;i<1000;i++)motion(-.1,.025)
    const next=frame(live.preview)
    assert.notDeepEqual(next,first)
    assert.equal(pilot.tick,0)
    assert.equal(live.samples,1001)
    const look=packet()
    close(look[6],.63);close(look[7],-.1295)
    pilot.step(look)
    assert.deepEqual(frame(live.preview),frame())
    assert.equal(packet()[6],null)
    send(doc,'pointerup',{button:2})
    doc.pointerLockElement=canvas
    motion(-100,25)
    close(live.preview.yaw,pilot.snapshot().aimYaw+.166)
    assert.equal(live.preview.headYaw,null)
    assert.equal(live.looking,false)
    live.setActive(false)
    sensitivity.mouse=.5;sensitivity.view=3
    motion(-90,90);live.setActive(true)
    assert.deepEqual(packet().slice(4,9),[null,null,null,null,0])
    motion(-100,25);close(live.preview.yaw,pilot.snapshot().aimYaw+.083)
    send(doc,'mousedown',{button:2})
    motion(-100,25);close(live.preview.headYaw,.63+.4725)
    const both=packet()
    assert.ok(both[4]!==null&&both[6]!==null)
    pilot.step(both)
    close(pilot.snapshot().aimYaw,both[4])
    close(pilot.snapshot().head[0],both[6])
    motion(9000,3000)
    assert.deepEqual(packet().slice(6,9),[-2.74,-1.44,1])
    send(canvas,'pointercancel')
    assert.deepEqual(packet().slice(4,9),[null,null,null,null,0])
  })
})

test('raw motion, pointer fallback and mouse fallback select one stream, handling coalesced events once',()=>{
  for(const stream of ['pointerrawupdate','pointermove','mousemove']){
    const doc=new EventTarget(),abort=new AbortController(),calls=[]
    if(stream==='pointerrawupdate')doc.onpointerrawupdate=null
    if(stream!=='mousemove')doc.onpointermove=null
    assert.equal(pointerStream(doc,e=>calls.push(e.movementX),abort.signal),stream)
    const move=()=>{for(const type of ['pointerrawupdate','pointermove','mousemove'])
      send(doc,type,{movementX:17,getCoalescedEvents:()=>[{movementX:20},{movementX:-3}]})}
    move();send(doc,stream,{movementX:4,getCoalescedEvents:()=>[]})
    abort.abort();move()
    assert.deepEqual(calls,[20,-3,4])
  }
})
test('unadjusted pointer lock falls back for unsupported options and respects cancellation',async()=>{
  for(const [error,active,attempts] of [['NotSupportedError',true,2],['TypeError',true,2],['NotAllowedError',true,1],['NotSupportedError',false,1]]){
    const calls=[]
    await lockMouse({requestPointerLock(opt){calls.push(opt);throw new DOMException('No lock',error)}},()=>active)
    assert.deepEqual(calls[0],{unadjustedMovement:true})
    assert.equal(calls.length,attempts)
    if(attempts===2)assert.equal(calls[1],undefined)
  }
})

test('only pointer profiles accept angular targets, keeping legacy recordings strict',()=>{
  const command=POINTER_IDLE.with(4,.37)
  for(const [profile,legacy] of [[POINTER_PROFILE,PACK_PROFILE],[RIDGE_POINTER_PROFILE,RIDGE_PACK_PROFILE]]){
    assert.equal(inputPacket(command,profile),command)
    assert.throws(()=>inputPacket(command,legacy),/axis/)
    for(const [i,v] of [[0,128],[1,-128],[4,4],[4,NaN],[5,1],[6,-2.75],[7,Infinity],[5,'0']])
      assert.throws(()=>inputPacket(command.with(i,v),profile))
    assert.equal(inputPacket(STUNT_IDLE,legacy),STUNT_IDLE)
  }
})

test('direct view replays exactly on Ridge, over the coast and on foot without altering flight',()=>{
  const coast=flightDomain(createRegion(undefined,'rocky'),1,false,true)
  for(const [profile,domain,start] of [[RIDGE_POINTER_PROFILE,RIDGE_DOMAIN,RIDGE_DOMAIN.start],
    [POINTER_PROFILE,coast,coast.start],[POINTER_PROFILE,coast,{...coast.start,y:21.25,speed:0}]]){
    const opt={domain,profile,start,heightAt}
    const record=createRecorder(opt),p=createPilot(opt),other=createPilot(opt)
    const pointer=directPointer(p.readPointer)
    if(p.grounded){
      pointer.move(42,25,false,0)
      assert.notDeepEqual(p.pose(true,true,false,pointer.preview),p.pose(true,true))
      pointer.clear()
    }
    for(const mode of [0,1,2]){
      const command=[...POINTER_IDLE];command[8]=1;command[10]=mode
      const old=p.snapshot().head
      pointer.move(-100,25,true,mode);pointer.record(command)
      p.step(command);record.record(command);other.step(POINTER_IDLE)
      const {head,velocity,position,aimYaw}=p.snapshot()
      close(head[0]-old[0],.315)
      assert.equal(head[1]<old[1],mode!==2)
      assert.deepEqual(velocity,other.snapshot().velocity)
      assert.deepEqual(position,other.snapshot().position)
      assert.equal(aimYaw,other.snapshot().aimYaw)
    }
    const run=replayer(JSON.parse(JSON.stringify(record.export())),heightAt,domain)
    run.advance(3)
    assert.deepEqual(run.pilot.snapshot(),p.snapshot())
  }
})
test('motion rate counts multiple samples per frame, rejected frames and quiet time',()=>{
  const perf=createFlightPerformance()
  perf.enable(true,0)
  const frame=(t,samples,submitted=true)=>{
    const timing=perf.start(t,0,'resident')
    timing.finish({pointer:{stream:'pointerrawupdate',samples,lastEventAt:t-3,lastHandledAt:t-2.8,poseAt:t-1},
      submitAt:submitted?t:null,backpressure:!submitted})
  }
  frame(10,0);frame(110,800)
  assert.equal(perf.snapshot().pointer.samplesPerSecond,null)
  frame(210,1600,false);frame(310,2400)
  assert.equal(perf.snapshot().pointer.samplesPerSecond,8000)
  assert.equal(perf.snapshot().pointer.peakSamples,1600)
  frame(810,2400);frame(1310,2400)
  assert.equal(perf.snapshot().pointer.samplesPerSecond,0)
  assert.equal(perf.snapshot().pointer.windowMs,1000)
  assert.equal(perf.snapshot().pointer.samples,2400)
})

test('input receipts exclude repeat poses and measure through the next successful submission',()=>{
  const perf=createFlightPerformance()
  perf.enable(true,0)
  function frame(time,samples,submitted=true){
    const row=perf.start(time,1,'resident')
    row.finish({pointer:{stream:'pointerrawupdate',samples,lastEventAt:10,lastHandledAt:10.25,poseAt:11},
      submitAt:submitted?time:null,backpressure:!submitted})
  }
  frame(5,0);frame(11,4,false);frame(12,5);frame(25,5)
  const stats=perf.snapshot().pointer
  assert.equal(stats.samples,5)
  assert.equal(stats.eventToSubmit.count,1)
  assert.equal(stats.dispatch.p50,.25)
  assert.equal(stats.eventToPose.p50,1)
  assert.equal(stats.eventToSubmit.p50,2)
  assert.equal(stats.poseToSubmit.p50,1)
  perf.cut('paused',1);frame(33,5)
  assert.equal(perf.snapshot().pointer.eventToSubmit.count,0)
})
