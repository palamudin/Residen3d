// Build the deterministic input fixture by FEEDING the gameplay controller.
// Waypoints guide the authoring driver, but never enter the shipped tape/replay.
import {readFile,writeFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {assemble} from '../vendor/ridge/src/coast/scene.js'
import {createPilot,SIM_HZ,LEGACY_PROFILE} from './controller.mjs'
import {createRecorder} from './tape.mjs'
import {terrainHeight} from './terrain.mjs'
const bytes=gunzipSync(await readFile(new URL('../vendor/ridge/public/coast/coast.glb.bin',import.meta.url)))
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'./')
gltf.scene.updateMatrixWorld()
const heightAt=terrainHeight(assemble(gltf,()=>{}))
const recorder=createRecorder({profile:LEGACY_PROFILE}),pilot=createPilot({heightAt,profile:LEGACY_PROFILE})
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const angle=r=>Math.atan2(Math.sin(r),Math.cos(r))
const axis=x=>Math.round(clamp(x,-1,1)*127)
const course=[[-6,148,-110,'Meadow'],[-37,151,-212,'Headland'],[-57,126,-300,'Beach'],[-69,115,-455,'Cliffs'],
  [-22,120,-678,'Cove'],[87,133,-780,'Outer cove'],[283,118,-927,'Boat'],[444,121,-1174,'Bay'],[604,130,-1512,'Harbour'],
  [685,119,-1780,'Open water'],[563,107,-2100,'Lower harbour'],[468,115,-2300,'South shore'],[315,118,-2430,'Distance'],
  [124,120,-2440,'Late turn'],[32,142,-2240,'Return over the inlet'],[142,138,-1995,'Northbound'],[282,134,-1830,'Far shoreline'],[465,129,-1680,'Return toward the harbour']]
const hits=[],unpoweredClimbs=[]
let climb=null
let target=0
for(let i=0;i<SIM_HZ*93;i++){
  const state=pilot.snapshot()
  const [x,y,z]=state.position
  while(target<course.length-1){
    const [tx,,tz]=course[target], [nx,,nz]=course[target+1]
    const ahead=(x-tx)*(nx-tx)+(z-tz)*(nz-tz)
    if(dist(state.position,course[target])>65&&!(ahead>0&&dist(state.position,course[target])<164))break
    hits.push({name:course[target][3],tick:i,position:state.position});target++
  }
  const [tx,ty,tz]=course[target]
  const yawError=angle(Math.atan2(x-tx,z-tz)-state.yaw)
  const projectedY=y+state.velocity[1]*1.75
  const targetPitch=clamp((ty-projectedY)*.009-.04,-.68,.57)
  const boost=[26,54,78].some(t=>i>=Math.round(t*SIM_HZ)&&i<Math.round((t+1.16)*SIM_HZ))
  const bank=axis(yawError*1.12);const brakes=Math.abs(yawError)>.36&&Math.hypot(state.velocity[0],state.velocity[2])>42?3:0
  const controls=[axis((targetPitch-state.pitch)*4.1),bank,+boost,brakes,0,0,0,0,0]
  pilot.step(controls);recorder.record(controls)
  const now=pilot.snapshot()
  if(now.updraft>3&&now.velocity[1]>.2&&!now.boosting){
    climb??={startTick:i,start:state.position};climb.endTick=i+1;climb.end=now.position;
  }else if(climb){unpoweredClimbs.push(climb);climb=null;}
}
if(climb)unpoweredClimbs.push(climb)
const strongest=unpoweredClimbs.map(v=>({...v,rise:v.end[1]-v.start[1]})).sort((a,b)=>b.rise-a.rise)[0]
const fixture=recorder.export(),destination=new URL('./ridge-flight-controls.json',import.meta.url)
await writeFile(destination,JSON.stringify(fixture)+'\n')
console.log(JSON.stringify({scope:'Authored automatic driver recorded quantized input only. Playback uses the original v3 controller; current v4 live controls are not silently substituted.',hits,strongestUnpoweredThermal:strongest,pose:pilot.pose(),state:pilot.snapshot(),ticks:fixture.ticks,inputRuns:fixture.segments.length},null,2))
