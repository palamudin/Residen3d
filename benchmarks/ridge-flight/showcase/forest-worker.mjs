import {createRegion} from './region.mjs'
import {FOREST_SIDE,forestRow} from './forest-pages.mjs'

self.onmessage=({data:{seed,profile}})=>{
  try{
    const region=createRegion(seed,profile)
    for(let j=0;j<FOREST_SIDE;j++){
      const pages=forestRow(region,j)
      self.postMessage({kind:'row',row:j,pages},pages.flatMap(p=>p.entries.map(e=>e.records.buffer)))
    }
    self.postMessage({kind:'complete'})
  }catch(error){self.postMessage({kind:'error',text:error.message})}
}
