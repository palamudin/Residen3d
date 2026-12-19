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
export function createTerrainSamples(region,limit=16*1024*1024){
  if(!Number.isSafeInteger(limit)||limit<0)throw Error('Invalid terrain sample budget')
  const entries=new Map(),stride=region.watershed?16:VERTEX_FLOATS
  let bytes=0,peak=0,reused=0,generated=0,evicted=0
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
    if(!prev){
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
  return {mesh,stats:()=>({bytes,peak,limit,reused,generated,evicted}),dispose(){entries.clear();bytes=0}}
}

// Shared slot semantics for either renderer: plan once in absolute metres,
// generate only requested pages, never pin an out-of-view high-detail page.
export function createTerrainPager(region,{upload,release,uploadsPerFrame=8,maxPages=1728,vertexBudget=Infinity,tileReuse=false}={}){
  if(typeof upload!=='function'||typeof release!=='function'||!Number.isInteger(maxPages)||maxPages<WORLD.side**2||
    !Number.isInteger(uploadsPerFrame)||uploadsPerFrame<5||!(vertexBudget>0))throw Error('Bad terrain pager configuration')
  const samples=tileReuse?createTerrainSamples(region):null
  const cache=new Map(),highest=LODS.length-1,levels=new Uint8Array(WORLD.side**2)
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
    return entry
  }
  function retire(address,entry){cache.delete(address);release(entry.resource);dropped++;bytes-=entry.bytes}
  return Object.freeze({
    plan(x,z,clips=null,{warm=false}={}){
      counter++
      const desired=planCells(x,z,null,0,region),visible=clips?visibleCellIds(x,z,clips):new Set(desired.map(t=>t.id))
      let upgrades=0,upgradeVertices=0,vertexBudgetDeferred=0
      if(warm){
        for(const tile of desired)levels[tile.id]=tile.lod
      }else{
        // Upgrade near tiles first and release distant pages back to the
        // base LOD. Each transition is atomic across affected visible edges.
        // The far mesh stays complete; no whole-world low-quality flash.
        const pending=desired.filter(t=>t.lod!==levels[t.id])
        pending.sort((a,b)=>Number(visible.has(b.id))-Number(visible.has(a.id))||
          Number(older(a))-Number(older(b))||(older(a)?b.d-a.d:a.d-b.d)||a.id-b.id)
        function older(t){return levels[t.id]<t.lod}
        for(const tile of pending){
          const {id,i,j}=tile
          const next=levels[id]+Math.sign(tile.lod-levels[id])
          const affected=[id,...edgeNeighbors.flatMap(([di,dj])=>validCell(i+di,j+dj)?[key(i+di,j+dj)]:[])]
          const packets=affected.map(k=>describe(k,id,next))
          if(packets.some(p=>p===null))continue
          const work=packets.filter(p=>visible.has(p.id)&&!cache.has(p.address))
          if(upgrades+work.length>uploadsPerFrame)continue
          const vertices=work.reduce((n,p)=>n+(LODS[p.lod]+1)**2,0)
          // Budget the expensive vertices, not just upload calls. An
          // indivisible seam update may be bigger: let it run alone instead
          // of showing mismatched edges or starving that tile indefinitely.
          if(vertices&&upgradeVertices&&upgradeVertices+vertices>vertexBudget){vertexBudgetDeferred++;continue}
          work.forEach(ensure)
          upgradeVertices+=vertices;upgrades+=work.length;levels[id]=next
        }
      }
      let compulsoryBuilds=0,compulsoryVertices=0
      const active=desired.filter(t=>visible.has(t.id)).map(t=>{
        const p=describe(t.id)
        if(!p)throw Error('Visible terrain is not stitched')
        if(!cache.has(p.address)){compulsoryBuilds++;compulsoryVertices+=(LODS[p.lod]+1)**2}
        const a=ensure(p);a.last=counter
        return a
      })
      if(cache.size>maxPages){
        const oldest=[...cache.values()].filter(x=>x.last!==counter).sort((a,b)=>a.last-b.last||a.address.localeCompare(b.address))
        for(const entry of oldest){if(cache.size<=maxPages)break;retire(entry.address,entry)}
      }
      if(cache.size>maxPages)throw Error('Configured page cache is smaller than the minimum visible tile set')
      const missing=desired.filter(t=>visible.has(t.id)&&levels[t.id]!==t.lod).length
      return {ready:missing===0,missing,upgrades,draws:active.map(e=>e.resource),stats:{
        created,dropped,pages:cache.size,bytes,upgradeVertices,vertexBudgetDeferred,compulsoryBuilds,compulsoryVertices,
        vertexBudget:Number.isFinite(vertexBudget)?vertexBudget:null,
        lods:LODS.map((_,level)=>active.filter(e=>e.lod===level).length)}}
    },
    sampleStats:samples?.stats,
    dispose(){samples?.dispose();for(const [address,entry] of cache)retire(address,entry)}
  })
}
