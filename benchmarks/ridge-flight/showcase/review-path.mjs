import {createPilot,SIM_HZ,LEGACY_PROFILE} from '../flight/controller.mjs'
import {createRecorder,replayer} from '../flight/tape.mjs'

export const REVIEW_CASES=Object.freeze([
  {id:'uplands',name:'Uplands and cloud deck',seconds:9,checkpoints:[180,600,1080]},
  {id:'woodland',name:'Woodland canopy and meadow contact',seconds:2.25,checkpoints:[60,180,270]},
  {id:'sea',name:'Coastal FFT and shallows',seconds:5,checkpoints:[120,360,600]}
].map(q=>Object.freeze({...q,checkpoints:Object.freeze(q.checkpoints)})))

const WATERSHED_CASES=[
  REVIEW_CASES[0],
  {id:'lake',name:'Inland lake and live terrain channels',seconds:4,checkpoints:[90,240,420]},
  {id:'road',name:'Graded corridor and reserved parcel',seconds:4,checkpoints:[90,240,420]},
  REVIEW_CASES[2]
]
const ROCKY_CASES=[WATERSHED_CASES[0],
  {id:'rock',name:'Incised upland rock and dry tributaries',seconds:4,checkpoints:[90,240,420]},
  ...WATERSHED_CASES.slice(1)]
export const reviewCases=domain=>['rich','rocky'].includes(domain?.surfaceProfile)?ROCKY_CASES:domain?.surfaceProfile==='watershed'?WATERSHED_CASES:REVIEW_CASES

// These are input tapes compiled by the live controller, not a sequence of
// teleported camera poses. Starts differ between the three independent cuts.
const guide={
  uplands:{start:{x:3180,z:7750,y:1050,yaw:-.01,pitch:0,speed:47},input(tick,t){
    return [t<1?10:0,t>3&&t<6?21:0,tick===375?1:0,0,0,0,0,0,0]
  }},
  woodland:{start:{x:2200,z:1540,yaw:.1,pitch:.37,speed:31},height:35,input(tick,t){
    return [0,t>1&&t<2?-40:0,tick===100?1:0,0,0,0,0,0,0]
  }},
  sea:{start:{x:2180,z:-245,y:90,yaw:-1.48,pitch:.34,speed:45},input(tick,t){
    const look=t>2&&t<4
    return [0,0,tick===110?1:0,0,0,0,look?-23:0,look?-14:0,look?1:0]
  }}
}
export function reviewPath(id,domain,heightAt){
  const fixture=reviewCases(domain).find(q=>q.id===id),design=guide[id]??{start:domain.locators?.[id],input:()=>[0,0,0,0,0,0,0,0,0]}
  if(!fixture||!domain||!design.start||typeof heightAt!=='function')throw Error('Unsupported integrated review route')
  const start={...domain.start,...design.start,...(id==='rock'?{pitch:-.18}:null)}
  if(design.height)start.y=heightAt(start.x,start.z)+design.height
  // Freeze already-reviewed camera paths while the new mouse controls
  // are tried in Free Flight. Persisted inputs continue to name v3.
  const recorder=createRecorder({domain,start,profile:LEGACY_PROFILE})
  for(let i=0;i<fixture.seconds*SIM_HZ;i++)recorder.record(design.input(i,i/SIM_HZ))
  return recorder.export()
}
export function reviewSequence(id,domain,heightAt){
  const tape=reviewPath(id,domain,heightAt),run=replayer(tape,heightAt,domain)
  const fixture=reviewCases(domain).find(q=>q.id===id),points=new Set(fixture.checkpoints),sequence=[]
  // This is visual motion QA at 15 presentation checkpoints per simulated
  // second. The controller still runs at 120 Hz, FFT warm-through at 60 Hz.
  // Non-divisible endpoints and requested checkpoints are preserved exactly.
  for(let t=0;t<=tape.ticks;t+=8)points.add(t)
  points.add(tape.ticks)
  for(const tick of [...points].sort((a,b)=>a-b)){
    const pose=run.advance(tick),state=run.pilot.snapshot()
    sequence.push({tick,pose,clock:tape.environment.skyStart+tick/SIM_HZ,capture:fixture.checkpoints.includes(tick),
      agl:pose[1]-heightAt(pose[0],pose[2]),contact:state.contact})
  }
  return {id,name:fixture.name,tape,sequence,final:run.pilot.snapshot()}
}
