// Offline route diagnostic. This measures coverage in light space.
// It deliberately makes no assumptions about the contents of the depth map.
import {COAST_BENCH,COAST_SECONDS,coastBenchmarkTape} from '../../flight/coast-benchmark.mjs'
import {ridgeBenchmarkSchedule} from '../../flight/ridge-benchmark.mjs'
import {replayer} from '../../flight/tape.mjs'
import {flightDomain} from '../world-flight.mjs'
import {createRegion} from '../region.mjs'
import {SHADOW,sunFrames} from './sun-frame.mjs'

const region=createRegion(COAST_BENCH.seed,'rocky'),heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
const domain=flightDomain(region,COAST_BENCH.cloudPreset,true,true)
const replay=replayer(coastBenchmarkTape,heightAt,domain)
const ticks=ridgeBenchmarkSchedule(COAST_SECONDS,coastBenchmarkTape,COAST_BENCH)
const uniforms=new Float32Array(40),side=SHADOW.resolution,steps=ticks.length-1
const posed=new DataView(new ArrayBuffer(72*ticks.length))
const previous=[]
const bands=SHADOW.radii.map(radius=>({spanMetres:2*radius,meanOverlap:0,minOverlap:1,
  sameXY:0,sameXYZ:0,meanAbsDepthShiftMetres:0}))
for(const [k,tick] of ticks.entries()){
  const pose=replay.advance(tick)
  // Same little-endian pose encoding as runFlightBenchmark.
  posed.setFloat64(72*k,tick,true)
  pose.forEach((value,i)=>posed.setFloat64(72*k+8+8*i,value,true))
  for(const [i,{light}] of sunFrames(pose,uniforms,heightAt).frames.entries()){
    const band=bands[i],prior=previous[i]
    // Orthographic XY translations are snapped to whole shadow texels.
    const x=Math.round(-light[12]*side/2),y=Math.round(-light[13]*side/2),z=light[14]
    previous[i]={x,y,z}
    if(!prior)continue
    const dx=Math.abs(x-prior.x),dy=Math.abs(y-prior.y)
    const overlap=Math.max(0,side-dx)*Math.max(0,side-dy)/(side*side)
    band.meanOverlap+=overlap/steps
    band.minOverlap=Math.min(band.minOverlap,overlap)
    band.meanAbsDepthShiftMetres+=Math.abs(z-prior.z)*SHADOW.depth[i]/steps
    if(dx===0&&dy===0){
      band.sameXY++
      if(z===prior.z)band.sameXYZ++
    }
  }
}
const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',posed))
const poseSha256=Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('')
export const survey={poses:ticks.length,poseSha256,transitions:steps,resolution:side,bands}
console.log(JSON.stringify(survey,null,2))
