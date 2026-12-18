import {createRegion} from '../region.mjs'
import {buildTerrainTransport} from './transport.mjs'
let region=null
self.onmessage=({data})=>{
  try{
    if(!region||region.seed!==data.seed||region.profile!==data.profile)region=createRegion(data.seed,data.profile)
    const {origin,side,spacing,span,count,base,site,links,maxLinks}=buildTerrainTransport(region,data.origin,{flora:data.flora})
    self.postMessage({origin,side,spacing,span,count,base,site,links,maxLinks},[site.buffer,links.buffer])
  }catch(e){self.postMessage({error:e.message})}
}
