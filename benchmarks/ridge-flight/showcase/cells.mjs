import {WORLD,LODS,mix} from './region.mjs'

export const EDGE=Object.freeze({west:1,east:2,south:4,north:8})
const distances=Object.freeze([730,1490,2890,4900])
export const VERTEX_FLOATS=12
const clamp=(a,b,x)=>Math.min(b,Math.max(a,x))
const key=(i,j)=>j*WORLD.side+i
export const validCell=(i,j)=>Number.isInteger(i)&&Number.isInteger(j)&&i>=0&&j>=0&&i<WORLD.side&&j<WORLD.side
export function cellAt(x,z){return [Math.floor((x-WORLD.x0)/WORLD.cell),Math.floor((z-WORLD.z0)/WORLD.cell)]}
const origin=(i,j)=>[WORLD.x0+i*WORLD.cell,WORLD.z0+j*WORLD.cell]
const edgeNeighbors=[[-1,0,EDGE.west],[1,0,EDGE.east],[0,-1,EDGE.south],[0,1,EDGE.north]]
function lowerPlane(m,a,sign){
  return [m[3]+sign*m[a],m[7]+sign*m[a+4],m[11]+sign*m[a+8],m[15]+sign*m[a+12]]
}
function frustum(clip){
  if(!clip||clip.length!==16||!Array.prototype.every.call(clip,Number.isFinite))throw Error('Expected a finite WebGPU view-projection matrix')
  return [lowerPlane(clip,0,1),lowerPlane(clip,0,-1),lowerPlane(clip,1,1),lowerPlane(clip,1,-1),
    [clip[2],clip[6],clip[10],clip[14]],lowerPlane(clip,2,-1)]
}
function intersects(x,z,projections){
  // Conservative box includes real terrain and Y-reflected terrain for the
  // half-resolution specular pass. No separate, cheaper renderer choice.
  const low=-2000,high=2000
  return projections.some(planes=>planes.every(([a,b,c,d])=>
    a*(a>0?x+WORLD.cell:x)+b*(b>0?high:low)+c*(c>0?z+WORLD.cell:z)+d>=0))
}
export function visibleCellIds(x,z,clips){
  const projections=clips.map(frustum)
  const ids=new Set()
  for(let j=0;j<WORLD.side;j++)for(let i=0;i<WORLD.side;i++){
    if(intersects(...origin(i,j),projections))ids.add(key(i,j))
  }
  return ids
}
export function cellCaster(light,{f32Guard=false}={}){
  // Once per band, not once for every candidate tile. Keep the same
  // arithmetic order and inclusive clip-plane boundary.
  const planes=frustum(light)
  // GPU evaluates the original clip components in f32, not the plane
  // derived here in double. Bound each source component before cancellation
  // (including w), then allow substantially more than four f32 round-offs.
  const guard=f32Guard?1e-6+1e-5*Array.from({length:4},(_,row)=>
    Math.abs(light[row])*32768+Math.abs(light[row+4])*32768+
    Math.abs(light[row+8])*32768+Math.abs(light[row+12])).reduce((a,b)=>a+b,0):0
  return g=>{
    const {x,z,low,high}=g
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(low)||!Number.isFinite(high))
      throw Error('Missing terrain world bounds')
    const east=x+WORLD.cell,north=z+WORLD.cell
    if(f32Guard&&(x< -32768||z< -32768||low< -32768||east>32768||north>32768||high>32768))return true
    for(let i=0;i<6;i++){
      const p=planes[i],a=p[0],b=p[1],c=p[2]
      if(!(a*(a>0?east:x)+b*(b>0?high:low)+c*(c>0?north:z)+p[3]>=-guard))return false
    }
    return true
  }
}
export function cellCasts(g,light){return cellCaster(light)(g)}
const envelopes=new WeakMap()
export function geometricError(region){
  if(envelopes.has(region))return envelopes.get(region)
  const side=33,spacing=WORLD.cell/(side-1),out=[]
  for(let j=0;j<WORLD.side;j++)for(let i=0;i<WORLD.side;i++){
    const [ox,oz]=origin(i,j),patch=new Float32Array(side*side),sample=(a,b)=>patch[b*side+a]
    for(let b=0;b<side;b++)for(let a=0;a<side;a++)patch[b*side+a]=region.ground(ox+a*spacing,oz+b*spacing)
    const error=[0,0,0,0,0]
    for(let lod=2;lod<=4;lod++){
      const jump=(side-1)/LODS[lod]
      for(let b=0;b<side-1;b++)for(let a=0;a<side-1;a++){
        const x=Math.floor(a/jump)*jump,z=Math.floor(b/jump)*jump,u=(a-x)/jump,v=(b-z)/jump
        const h0=sample(x,z),h1=sample(x+jump,z+jump)
        const est=u>=v?h0*(1-u)+sample(x+jump,z)*(u-v)+h1*v:
          h0*(1-v)+sample(x,z+jump)*(v-u)+h1*u
        error[lod]=Math.max(error[lod],Math.abs(est-sample(a,b)))
      }
    }
    // LOD1 only strides half as far. This estimate is conservative for
    // the differentiable ridge envelope and audited with actual triangles.
    error[1]=error[2]*.34
    out.push(error)
  }
  envelopes.set(region,out);return out
}
export function planCells(x,z,clips=null,lodBias=0,region=null){
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isInteger(lodBias)||lodBias<0||lodBias>2)throw Error('Bad world cell plan')
  const projections=clips?.map(frustum),near=[...distances],errors=region?.watershed?geometricError(region):null
  const tiles=Array.from({length:WORLD.side**2},(_,id)=>{
    const i=id%WORLD.side,j=Math.floor(id/WORLD.side)
    const [ox,oz]=origin(i,j)
    const d=Math.hypot(x-clamp(ox,ox+WORLD.cell,x),z-clamp(oz,oz+WORLD.cell,z))
    const group=near.findIndex(max=>d<max)
    let lod=Math.min(LODS.length-1,(group<0?LODS.length-1:group)+lodBias)
    // Keep flat, distant shelves coarse; use the actual unresolved relief
    // rather than distance alone to budget mountain and catchment geometry.
    if(errors)while(lod>0&&errors[id][lod]*1080/Math.max(1,d)>1.25)lod--
    return {id,i,j,x:ox,z:oz,d,lod,mask:0}
  })
  if(errors){
    let changed=true
    while(changed){
      changed=false
      for(const p of tiles)for(const [u,v] of edgeNeighbors){
        const i=p.i+u,j=p.j+v
        if(!validCell(i,j))continue
        const allowed=tiles[key(i,j)].lod+1
        if(p.lod>allowed){p.lod=allowed;changed=true}
      }
    }
  }
  // Distances between thresholds exceed a cell, so edge neighbours are
  // already at most a single level apart. Derive masks before culling.
  for(const tile of tiles){
    for(const [dx,dz,edge] of edgeNeighbors){
      const i=tile.i+dx,j=tile.j+dz
      if(!validCell(i,j))continue
      const lod=tiles[key(i,j)].lod
      if(Math.abs(tile.lod-lod)>1)throw Error('Adjacent tiles require two-to-one tessellation')
      if(lod>tile.lod)tile.mask|=edge
    }
  }
  return tiles.filter(tile=>!projections||intersects(tile.x,tile.z,projections)).sort((a,b)=>a.d-b.d||a.id-b.id)
}
function attributes(region,x,z){
  const feature=region.watershed?region.surfaceAt(x,z):null
  const ground=feature&&region.sharedTerrainSample?(feature.water===null?feature.height:Math.max(feature.height,feature.water)):region.ground(x,z)
  const y=Math.fround(ground),normal=region.normalAt(x,z),e=region.ecology(x,z,y,normal[1],region.sharedTerrainSample?feature:undefined)
  const base=[x,y,z,...normal,e.grass,e.sand,e.rock,e.trees,e.moisture,e.shrubs]
  if(!region.watershed)return base
  return [...base,feature.sediment,feature.road,feature.parcel,Math.min(1,feature.waterDepth*.72)]
}
const indexCache=new Map()
export function indices(lod){
  if(indexCache.has(lod))return indexCache.get(lod)
  const n=LODS[lod]
  if(!n)throw Error('Unknown cell LOD')
  const data=new Uint16Array(6*n*n),line=n+1
  let k=0
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const a=z*line+x,b=a+1,c=a+line,d=c+1
    data[k++]=a;data[k++]=d;data[k++]=b
    data[k++]=a;data[k++]=c;data[k++]=d
  }
  indexCache.set(lod,data)
  return data
}
export function cellMesh(region,i,j,lod,mask=0){
  if(!validCell(i,j)||!LODS[lod]||!Number.isInteger(mask)||mask<0||mask>15)throw Error('Invalid terrain tile')
  const stride=region.watershed?16:VERTEX_FLOATS
  const [x0,z0]=origin(i,j),n=LODS[lod],s=WORLD.cell/n,float=new Float32Array((n+1)**2*stride)
  let low=Infinity,high=-Infinity
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
    const xx=x0+s*x,zz=z0+s*z
    // A fine edge's odd vertices are exact linear interpolation of its two
    // coarse neighbours. Both sides shade the same samples at shared points.
    const alongZ=z%2&&((x===0&&(mask&EDGE.west))||(x===n&&(mask&EDGE.east)))
    const alongX=x%2&&((z===0&&(mask&EDGE.south))||(z===n&&(mask&EDGE.north)))
    let data
    if(alongZ||alongX){
      const a=attributes(region,xx-(alongX?s:0),zz-(alongZ?s:0))
      const b=attributes(region,xx+(alongX?s:0),zz+(alongZ?s:0))
      data=a.map((v,k)=>mix(Math.fround(v),Math.fround(b[k]),.5))
    }else data=attributes(region,xx,zz)
    float.set(data,(z*(n+1)+x)*stride)
    low=Math.min(low,data[1]);high=Math.max(high,data[1])
  }
  return {id:key(i,j),i,j,lod,mask,float,index:indices(lod),low,high,stride}
}

// Keep the finest unstitched grid seen for each nearby tile. The five
// grids nest at exact powers of two. A seam change never changes the
// underlying samples, and a finer grid only needs its missing points.
// The owner is one immutable region. Edits require a new cache.
export function createTerrainSamples(region,limit=16*1024*1024,predict=false){
  if(!Number.isSafeInteger(limit)||limit<0)throw Error('Invalid terrain sample budget')
  const entries=new Map(),stride=region.watershed?16:VERTEX_FLOATS
  let bytes=0,peak=0,reused=0,generated=0,evicted=0
  // Separate scratch for unstitched, upcoming LOD0 samples. Planning,
  // upload order, sample LRU and the vertex budget are not speculative.
  // The largest layout costs at most 48 × 65² × 64 B = 12.38 MiB.
  const future=new Map(),slots=48
  let made=0,used=0,peakSlots=0
  function prefetch(tiles,launch){
    // Prioritize the next 110 m outside the LOD0 boundary before
    // preparing hidden fine grids that a rapid turn could expose.
    let best=null,nearest=Infinity
    for(const t of tiles){
      const offset=t.d-t.radius
      const margin=offset>=0?offset:110+t.d*.01
      if(offset>110||entries.get(t.id)?.n===LODS[0]){
        future.delete(t.id)
        continue
      }
      const job=future.get(t.id)
      if(job)job.margin=margin
      if(margin<nearest&&!job?.done){nearest=margin;best=t}
    }
    if(!best)return
    let job=future.get(best.id)
    const n=LODS[0],line=n+1,count=line*line,step=WORLD.cell/n
    if(!job){
      if(future.size===slots){
        let far=nearest,victim=null
        for(const [id,item] of future)if(item.margin>far){victim=id;far=item.margin}
        if(victim===null)return
        future.delete(victim)
      }
      job={at:0,margin:nearest,grid:new Float32Array(count*stride),done:false}
      future.set(best.id,job);peakSlots=Math.max(peakSlots,future.size)
    }
    const prev=entries.get(best.id),end=Math.min(count,job.at+(launch?count:96))
    for(;job.at<end;job.at++){
      const x=job.at%line,z=Math.floor(job.at/line),k=job.at*stride
      const jump=prev?n/prev.n:0
      if(prev&&x%jump===0&&z%jump===0){
        const src=((z/jump)*(prev.n+1)+x/jump)*stride
        for(let c=0;c<stride;c++)job.grid[k+c]=prev.grid[src+c]
      }else{
        job.grid.set(attributes(region,best.x+x*step,best.z+z*step),k);made++
      }
    }
    job.done=job.at===count
    return true
  }
  function mesh(i,j,lod,mask=0){
    if(!validCell(i,j)||!LODS[lod]||!Number.isInteger(mask)||mask<0||mask>15)throw Error('Invalid terrain tile')
    const id=key(i,j),n=LODS[lod],line=n+1,count=line*line
    // Very coarse pages are cheap and numerous. Avoid evicting near grids.
    if(lod>2||count*stride*4>limit){
      generated+=count
      return cellMesh(region,i,j,lod,mask)
    }
    const prev=entries.get(id)
    let grid
    const ready=predict&&lod===0?future.get(id):null
    if(ready?.done){
      future.delete(id)
      grid=ready.grid
      const common=prev?(prev.n+1)**2:0
      reused+=common;generated+=count-common;used+=count-common
      if(prev){entries.delete(id);bytes-=prev.grid.byteLength}
    }else if(!prev){
      grid=cellMesh(region,i,j,lod).float
      generated+=count
    }else{
      entries.delete(id);bytes-=prev.grid.byteLength
      const m=prev.n,src=prev.grid
      const common=(Math.min(m,n)+1)**2
      reused+=common;generated+=count-common
      if(m===n)grid=src
      else{
        grid=new Float32Array(count*stride)
        const [x0,z0]=origin(i,j),s=WORLD.cell/n
        for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
          const a=x*m/n,b=z*m/n,at=(z*line+x)*stride
          if(Number.isInteger(a)&&Number.isInteger(b)){
            const from=(b*(m+1)+a)*stride
            for(let k=0;k<stride;k++)grid[at+k]=src[from+k]
          }else grid.set(attributes(region,x0+x*s,z0+z*s),at)
        }
      }
    }
    const best=prev&&prev.n>=n?prev:{grid,n}
    while(bytes+best.grid.byteLength>limit){
      const oldest=entries.keys().next().value
      bytes-=entries.get(oldest).grid.byteLength;entries.delete(oldest);evicted++
    }
    entries.set(id,best);bytes+=best.grid.byteLength;peak=Math.max(bytes,peak)
    // Never give the upload path a mutable view into the unstitched cache.
    const float=grid===best.grid?grid.slice():grid
    function stitch(p,step){
      for(let k=p;k<p+stride;k++)float[k]=mix(float[k-step],float[k+step],.5)
    }
    for(let x=1;x<n;x+=2){
      if(mask&EDGE.west)stitch(x*line*stride,line*stride)
      if(mask&EDGE.east)stitch((x*line+n)*stride,line*stride)
      if(mask&EDGE.south)stitch(x*stride,stride)
      if(mask&EDGE.north)stitch((n*line+x)*stride,stride)
    }
    let low=Infinity,high=-Infinity
    for(let k=1;k<float.length;k+=stride){
      low=Math.min(low,float[k]);high=Math.max(high,float[k])
    }
    return {id,i,j,lod,mask,float,index:indices(lod),low,high,stride}
  }
  return {mesh,stats:()=>({bytes,peak,limit,reused,generated,evicted}),
    prefetch:predict?prefetch:null,prefetchStats:predict?()=>({generatedAhead:made,servedAhead:used,
      peakSlots,slots,maxBytes:slots*(LODS[0]+1)**2*stride*4}):null,
    dispose(){entries.clear();future.clear();bytes=0}}
}

// Keep world-space addresses and scratch data for one immutable region.
// The renderer only needs sorted visible tiles. Pending transitions have
// their own total order, including the tile id as the final tie breaker.
function createResidentPlanner(region,levels){
  const side=WORLD.side,count=side*side
  const errors=region.watershed?geometricError(region):null
  const tiles=Array.from({length:count},(_,id)=>{
    const i=id%side,j=Math.floor(id/side),[x,z]=origin(i,j)
    // To reach LOD0, each coarser level must either be closer than
    // its threshold or exceed its screen-space error limit.
    const radius=errors?Math.min(...distances.map((d,k)=>Math.max(d,errors[id][k+1]*1080/1.25))):distances[0]
    return {id,i,j,x,z,d:0,lod:0,radius}
  })
  const wanted=[],pending=[],seen=new Uint8Array(count),descriptions=new Array(count)
  const visible={has:id=>seen[id]!==0},byDistance=(a,b)=>a.d-b.d||a.id-b.id
  function prepare(x,z,clips,viewCount,warm){
    if(!Number.isFinite(x)||!Number.isFinite(z))throw Error('Bad world cell plan')
    // Match Math.hypot, the strict distance thresholds and error arithmetic
    // of planCells exactly, including equal-distance page tie breaks.
    for(let id=0;id<count;id++){
      const t=tiles[id]
      const d=Math.hypot(x-clamp(t.x,t.x+WORLD.cell,x),z-clamp(t.z,t.z+WORLD.cell,z))
      let lod=0
      while(lod<distances.length&&d>=distances[lod])lod++
      if(errors)while(lod>0&&errors[id][lod]*1080/Math.max(1,d)>1.25)lod--
      t.d=d;t.lod=lod
    }
    if(errors){
      // The two-to-one constraint propagates each LOD as lod + Manhattan
      // distance. Every shortest path can take its right/down steps first
      // and left/up steps last, so two sweeps reach the same fixed point.
      for(let id=0;id<count;id++){
        const t=tiles[id]
        if(t.i)t.lod=Math.min(t.lod,tiles[id-1].lod+1)
        if(t.j)t.lod=Math.min(t.lod,tiles[id-side].lod+1)
      }
      for(let id=count-1;id>=0;id--){
        const t=tiles[id]
        if(t.i<side-1)t.lod=Math.min(t.lod,tiles[id+1].lod+1)
        if(t.j<side-1)t.lod=Math.min(t.lod,tiles[id+side].lod+1)
      }
    }

    // Same conservative [-2000,2000] slab as visibleCellIds. A tile in a
    // view never needs another test for shadow-only residency. Duplicate
    // reflected slabs have identical support, including the sign flip on Y.
    seen.fill(clips?0:1)
    const planes=clips?.map(frustum)??[]
    for(let k=0;k<planes.length;k++){
      const band=planes[k]
      if(k&&band.every(([a,b,c,d],i)=>{
        const previous=planes[k-1][i]
        return a===previous[0]&&Math.abs(b)===Math.abs(previous[1])&&c===previous[2]&&d===previous[3]
      }))continue
      nextTile:for(let id=0;id<count;id++){
        if(seen[id])continue
        const t=tiles[id]
        for(let n=0;n<6;n++){
          const p=band[n],a=p[0],b=p[1],c=p[2]
          if(!(a*(a>0?t.x+WORLD.cell:t.x)+b*(b>0?2000:-2000)+c*(c>0?t.z+WORLD.cell:t.z)+p[3]>=0))continue nextTile
        }
        seen[id]=k<viewCount?1:2
      }
    }

    // Preserve the preceding frame's order for Timsort. Mark retained tiles
    // with a transient bit until newly visible tiles have been appended.
    let keep=0
    for(let i=0;i<wanted.length;i++){
      const t=wanted[i]
      if(seen[t.id]){wanted[keep++]=t;seen[t.id]|=4}
    }
    wanted.length=keep;pending.length=0
    if(warm)descriptions.fill(undefined)
    for(let id=0;id<count;id++){
      const t=tiles[id]
      if(seen[id]&&seen[id]<4)wanted.push(t)
      seen[id]&=3
      if(t.lod!==levels[id])pending.push(t)
    }
    wanted.sort(byDistance)
  }
  return {prepare,tiles,wanted,pending,visible,descriptions,inView:id=>seen[id]===1}
}

// Shared slot semantics for either renderer: plan once in absolute metres,
// generate only requested pages, never pin an out-of-view high-detail page.
export function createTerrainPager(region,{upload,release,uploadsPerFrame=8,maxPages=1728,vertexBudget=Infinity,tileReuse=false,performance120=false,turnCache=false}={}){
  if(typeof upload!=='function'||typeof release!=='function'||!Number.isInteger(maxPages)||maxPages<WORLD.side**2||
    !Number.isInteger(uploadsPerFrame)||uploadsPerFrame<5||!(vertexBudget>0))throw Error('Bad terrain pager configuration')
  if(turnCache&&!(performance120&&tileReuse))throw Error('Turn staging requires predictive terrain samples')
  // Free look can rotate across the whole map in one display interval.
  // Keep one stitched page per tile at its current LOD. A seam upgrade
  // replaces its predecessor, even when the pilot is facing away.
  const samples=tileReuse?createTerrainSamples(region,turnCache?48*1024*1024:undefined,performance120):null
  let current=null
  const cache=new Map(),highest=LODS.length-1,levels=new Uint8Array(WORLD.side**2)
  const planner=performance120?createResidentPlanner(region,levels):null
  levels.fill(highest)
  let counter=0,created=0,dropped=0,bytes=0
  const addr=(id,lod,mask)=>id+':'+lod+':'+mask
  function describe(id,nextId=-1,nextLod=0){
    const i=id%WORLD.side,j=Math.floor(id/WORLD.side)
    const lod=id===nextId?nextLod:levels[id]
    let mask=0
    for(const [dx,dz,edge] of edgeNeighbors){
      const ni=i+dx,nj=j+dz
      if(!validCell(ni,nj))continue
      const other=key(ni,nj),level=other===nextId?nextLod:levels[other]
      if(Math.abs(level-lod)>1)return null
      if(level>lod)mask|=edge
    }
    return {id,i,j,lod,mask,address:addr(id,lod,mask)}
  }
  function ensure(tile){
    if(cache.has(tile.address))return cache.get(tile.address)
    const geometry=samples?samples.mesh(tile.i,tile.j,tile.lod,tile.mask):cellMesh(region,tile.i,tile.j,tile.lod,tile.mask)
    const entry={address:tile.address,bytes:geometry.float.byteLength,lod:tile.lod,last:counter,resource:upload(geometry)}
    cache.set(tile.address,entry);created++;bytes+=entry.bytes
    if(current){
      const previous=current[tile.id]
      if(previous)retire(previous.address,previous)
      current[tile.id]=entry
    }
    return entry
  }
  function retire(address,entry){cache.delete(address);release(entry.resource);dropped++;bytes-=entry.bytes}
  return Object.freeze({
    async primeTurns(x,z,yieldTask,progress){
      if(!turnCache)return
      const tiles=planCells(x,z,null,0,region),next=new Array(tiles.length)
      const active=new Set()
      current=null
      let vertices=0,ready=0
      for(const t of tiles){
        const address=addr(t.id,t.lod,t.mask)
        active.add(address)
        next[t.id]=ensure({...t,address})
        vertices+=(LODS[t.lod]+1)**2
        if(++ready%100===0)progress?.('Preparing all viewing directions · '+ready+' / '+tiles.length)
        if(vertices>=4000){vertices=0;await yieldTask()}
      }
      for(const [address,entry] of cache)if(!active.has(address))retire(address,entry)
      current=next
      for(const t of tiles)levels[t.id]=t.lod
      planner.descriptions.fill(undefined)
      // Preload approach samples outside the frame callback, including
      // when a title view has already drawn using this pager.
      planner.prepare(x,z,null,0,true)
      for(let i=0;i<24&&samples.prefetch(planner.tiles,true);i++)await yieldTask()
      return {pages:cache.size,bytes}
    },
    plan(x,z,clips=null,{warm=false,viewCount=0}={}){
      counter++
      // The first viewCount frusta also select view + reflection draws.
      // The remaining frusta affect residency for shadow casters only.
      if(!Number.isInteger(viewCount)||viewCount<0||viewCount>(clips?.length??0))throw Error('Invalid view count')
      planner?.prepare(x,z,clips,viewCount,warm)
      const desired=planner?.tiles??planCells(x,z,null,0,region)
      const visible=planner?.visible??(clips?visibleCellIds(x,z,clips):new Set(desired.map(t=>t.id)))
      const shaded=viewCount&&!planner?visibleCellIds(x,z,clips.slice(0,viewCount)):null
      let upgrades=0,upgradeVertices=0,vertexBudgetDeferred=0
      if(warm){
        for(const tile of desired)levels[tile.id]=tile.lod
      }else{
        // Upgrade near tiles first and release distant pages back to the
        // base LOD. Each transition is atomic across affected visible edges.
        // The far mesh stays complete; no whole-world low-quality flash.
        const pending=planner?.pending??desired.filter(t=>t.lod!==levels[t.id])
        pending.sort((a,b)=>Number(visible.has(b.id))-Number(visible.has(a.id))||
          Number(older(a))-Number(older(b))||(older(a)?b.d-a.d:a.d-b.d)||a.id-b.id)
        function older(t){return levels[t.id]<t.lod}
        for(const tile of pending){
          const {id,i,j}=tile
          const next=levels[id]+Math.sign(tile.lod-levels[id])
          const affected=[id,...edgeNeighbors.flatMap(([di,dj])=>validCell(i+di,j+dj)?[key(i+di,j+dj)]:[])]
          const packets=affected.map(k=>describe(k,id,next))
          if(packets.some(p=>p===null))continue
          const work=packets.filter(p=>(current||visible.has(p.id))&&!cache.has(p.address))
          if(upgrades+work.length>uploadsPerFrame)continue
          const vertices=work.reduce((n,p)=>n+(LODS[p.lod]+1)**2,0)
          // Budget the expensive vertices, not just upload calls. An
          // indivisible seam update may be bigger: let it run alone instead
          // of showing mismatched edges or starving that tile indefinitely.
          if(vertices&&upgradeVertices&&upgradeVertices+vertices>vertexBudget){vertexBudgetDeferred++;continue}
          work.forEach(ensure)
          // Only these descriptions depend on the changed LOD. Cache the
          // address, never the GPU resource, which may be evicted separately.
          if(planner)for(const p of packets)planner.descriptions[p.id]=p
          upgradeVertices+=vertices;upgrades+=work.length;levels[id]=next
        }
      }
      let compulsoryBuilds=0,compulsoryVertices=0
      const wanted=planner?.wanted??desired.filter(t=>visible.has(t.id))
      const draws=[],viewDraws=viewCount?[]:null,lods=LODS.map(()=>0)
      let missing=0
      for(const t of wanted){
        const p=planner?(planner.descriptions[t.id]??=describe(t.id)):describe(t.id)
        if(!p)throw Error('Visible terrain is not stitched')
        if(!cache.has(p.address)){compulsoryBuilds++;compulsoryVertices+=(LODS[p.lod]+1)**2}
        const a=ensure(p);a.last=counter
        draws.push(a.resource);lods[a.lod]++
        if(viewDraws&&(planner?planner.inView(t.id):shaded.has(t.id)))viewDraws.push(a.resource)
        if(levels[t.id]!==t.lod)missing++
      }
      if(cache.size>maxPages){
        const oldest=[...cache.values()].filter(x=>x.last!==counter).sort((a,b)=>a.last-b.last||a.address.localeCompare(b.address))
        for(const entry of oldest){if(cache.size<=maxPages)break;retire(entry.address,entry)}
      }
      if(cache.size>maxPages)throw Error('Configured page cache is smaller than the minimum visible tile set')
      if(planner&&samples){
        // Only initial world staging can prime whole grids. Camera cuts,
        // subsequent settles and every live frame get at most 96 vertices.
        const launch=!current&&counter===1&&warm
        for(let i=0;i<(launch?24:1);i++)if(!samples.prefetch(desired,launch))break
      }
      return {ready:missing===0,missing,upgrades,draws,...(viewDraws?{viewDraws}:null),stats:{
        created,dropped,pages:cache.size,bytes,upgradeVertices,vertexBudgetDeferred,compulsoryBuilds,compulsoryVertices,
        vertexBudget:Number.isFinite(vertexBudget)?vertexBudget:null,
        lods}}
    },
    sampleStats:samples?.stats,prefetchStats:samples?.prefetchStats,
    dispose(){current=null;samples?.dispose();for(const [address,entry] of cache)retire(address,entry)}
  })
}
