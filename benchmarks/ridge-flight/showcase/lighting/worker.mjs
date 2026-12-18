import {createRegion} from '../region.mjs'
import {ridgeGIRegion} from '../ridge-region.mjs'
import {buildTerrainTransport} from './transport.mjs'
let region=null
self.onmessage=({data})=>{
  try{
    if(data.ridgeGrid){region=ridgeGIRegion(data.ridgeGrid);return}
    if(!region||region.seed!==data.seed||region.profile!==data.profile)region=createRegion(data.seed,data.profile)
    const begin=performance.now()
    const {origin,side,spacing,span,count,base,site,links,maxLinks}=buildTerrainTransport(region,data.origin,{flora:data.flora})
    self.postMessage({origin,side,spacing,span,count,base,site,links,maxLinks,
      job:data.job,workerComputeMs:performance.now()-begin},[site.buffer,links.buffer])
  }catch(e){self.postMessage({error:e.message})}
}
