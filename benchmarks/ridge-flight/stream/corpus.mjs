import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {assemble} from '../vendor/ridge/src/coast/scene.js'
import {fillMeadowLattice,growTile} from '../vendor/ridge/src/coast/meadow.js?resident-bench'
import {frames,poses} from '../route.js'

export async function originalHeights(glb){
  const model=await new GLTFLoader().parseAsync(glb,'./')
  model.scene.updateMatrixWorld()
  return assemble(model,()=>{}).heights
}
export const denseRouteId='ridge-route-1/meadow-new-cells/1'
export function routeTileCorpus(heights,flight){
  const pose=poses(flight),jobs=[],seen=new Set()
  // The dense segment uses the author's terrain and pinned course, not
  // sky-water holds or synthetic heights. Replay first requests only.
  const end=1260
  for(let frame=0;frame<=end;frame++){
    const [x,y,z]=pose(frame),east=Math.floor(x/3),north=Math.floor(-z/3)
    for(let i=east-5;i<=east+5;i++)for(let j=north-5;j<=north+5;j++){
      const px=(i+.5)*3,py=(j+.5)*3,key=i+','+j
      if(seen.has(key)||Math.hypot(x-px,z+py)>15)continue
      const h=Math.max(heights.Meadow(px,py),heights.Headland(px,py),heights.Harbour(px,py))
      if(h<6||y-h>33)continue
      seen.add(key)
      jobs.push({east:i,north:j,firstFrame:frame,grid:fillMeadowLattice(i,j,heights)})
    }
  }
  if(jobs.length<400||end>=frames)throw Error('Pinned route no longer supplies a dense vegetation stream')
  return {id:denseRouteId,cameraFrames:[0,end],jobs,
    stock:({east,north})=>growTile(east,north,heights),
    bounds:{east:[Math.min(...jobs.map(t=>t.east))*3,(Math.max(...jobs.map(t=>t.east))+1)*3],north:[Math.min(...jobs.map(t=>t.north))*3,(Math.max(...jobs.map(t=>t.north))+1)*3]}}
}
function bytes(data){
  const f=data instanceof Float32Array?data:new Float32Array(data)
  const result=new Uint8Array(f.byteLength)
  // Web Crypto does not accept shared views; copy only untimed parity bytes.
  result.set(new Uint8Array(f.buffer,f.byteOffset,f.byteLength))
  return result
}
export async function tileDigest(blades,flowers){
  async function hash(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(data))),x=>x.toString(16).padStart(2,'0')).join('')}
  return [await hash(blades),await hash(flowers)].join(':')
}
