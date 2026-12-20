import {createRegion} from './region.mjs'
import {createTerrainSamples,seamGrid} from './cells.mjs'
import {plantPlot} from './planting.mjs'
import {shoreStoneTile,stoneFootprint} from './surface/shore-stones.mjs'

// One immutable world per worker. Transfer only the requested records,
// never a copy of the worker's terrain cache or a WebGPU resource.
let region,terrain
const coast=new Map()
function stones(i,j){
  const id=i+4096*j
  if(!coast.has(id)){
    coast.set(id,shoreStoneTile(region,i,j))
    if(coast.size>384)coast.delete(coast.keys().next().value)
  }
  return coast.get(id)
}
self.onmessage=({data})=>{
  try{
    const {kind,i,j}=data
    if(kind==='world'){
      region=createRegion(data.seed,data.profile)
      terrain=createTerrainSamples(region)
      self.postMessage({ready:region.id})
    }else if(kind==='tile'){
      const {float,low,high}=seamGrid(terrain.mesh(i,j,data.lod,0))
      self.postMessage({float,low,high},[float.buffer])
    }else if(kind==='stone'){
      const records=stones(i,j)?.slice()??null
      self.postMessage({records},records?[records.buffer]:[])
    }else if(kind==='contact'){
      const bytes=stoneFootprint(i,j,stones)
      self.postMessage({bytes},bytes?[bytes.buffer]:[])
    }else if(kind==='flower'||kind==='shrub'){
      const list=plantPlot(region,i,j,kind),packed=new Float32Array(list.length*12)
      const ids=[],roles=[]
      for(let k=0;k<list.length;k++){
        const p=list[k]
        packed.set(p.transform,k*12);ids.push(p.id);roles.push(p.role)
      }
      self.postMessage({packed,ids,roles},[packed.buffer])
    }else throw Error('Unknown distance request')
  }catch(error){self.postMessage({error:error.message})}
}
