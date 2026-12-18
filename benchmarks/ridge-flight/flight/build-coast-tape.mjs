// Offline route authoring, never called by the timed benchmark. Two native
// Rocky thermals supply the ascent; the same V8 pilot records real controls.
// Run node flight/build-coast-tape.mjs --write only to re-author the fixture.
import {readFile,writeFile} from 'node:fs/promises'
import {createPilot,SIM_HZ,PITCH_PROFILE} from './controller.mjs'
import {createRecorder} from './tape.mjs'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'
import {surfCell} from '../showcase/surf-thermal.mjs'

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const region=createRegion(undefined,'rocky'),domain=flightDomain(region,1,true,true)
const heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
const a=surfCell(3,3,domain.environment.seed),b=surfCell(4,2,domain.environment.seed)
if(!a||!b||Math.round(a.x)!==4526||Math.round(b.x)!==5777)
  throw Error('The pinned rocky flight lost its native thermal coordinates')
const L=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/L,dz=(b.z-a.z)/L
const line=s=>({x:a.x+dx*s,z:a.z+dz*s})
const p0=line(-940),start={...domain.start,...p0,y:heightAt(p0.x,p0.z)+252,yaw:Math.atan2(-dx,-dz),pitch:.22,speed:47}
const pilot=createPilot({domain,heightAt,start,profile:PITCH_PROFILE}),out=createRecorder({domain,start,profile:PITCH_PROFILE})
for(let tick=0;tick<90*SIM_HZ;tick++){
  const s=pilot.snapshot(),[x,,z]=s.position
  const along=(x-a.x)*dx+(z-a.z)*dz,point=line(along<L?Math.min(L+350,along+360):along+430)
  const look=Math.max(80,Math.hypot(point.x-x,point.z-z))/45
  const yaw=Math.atan2(-(point.x-x-pilot.wind.x*look),-(point.z-z-pilot.wind.z*look))
  const axis=clamp(Math.round(angle(yaw-s.aimYaw)/(2.8/SIM_HZ)*127),-127,127)
  const pitch=clamp(Math.round((-.18-s.aimPitch)/(2.2/SIM_HZ)*127),-127,127)
  const boost=tick===23*SIM_HZ||tick===58.5*SIM_HZ||tick===66*SIM_HZ?1:0
  const input=[0,0,boost,0,axis,pitch,0,0,0,0,0]
  out.record(input);pilot.step(input)
}
if(pilot.snapshot().contactTicks||pilot.snapshot().pulses!==3)throw Error('Recorded route collided or did not retain its three short boosts')
const texture=JSON.stringify(out.export())+'\n',target=new URL('./coast-benchmark-controls.json',import.meta.url)
if(process.argv.includes('--write'))await writeFile(target,texture)
else if(texture!==await readFile(target,'utf8'))throw Error('Re-authored Rocky controls differ from the checked-in tape')
console.log('Recorded '+out.export().ticks+' real fixed steps, '+out.export().segments.length+' packed control segments, no contact.')
