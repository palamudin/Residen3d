import {pageUpload} from './page-upload.mjs'
import {MEADOW_TILE as side,MEADOW_MAX_AGL} from './grass-patch.mjs'

// The vertex shader brings every blade and petal to zero at 20 m in
// the horizontal plane. Allow for world-space f32 coordinates at ±10 km.
const visible=20.005,prepareRadius=34,prepareHeight=MEADOW_MAX_AGL+16
const key=(i,j)=>i+4096*j
function distance2(x,z,x0,z0,x1,z1){
  const u=Math.max(0,x0-x,x-x1),v=Math.max(0,z0-z,z-z1)
  return u*u+v*v
}
function nearby(x,z,radius,visit){
  for(let j=Math.floor((z-radius)/side);j<=Math.floor((z+radius)/side);j++)
    for(let i=Math.floor((x-radius)/side);i<=Math.floor((x+radius)/side);i++){
      const d=distance2(x,z,i*side,j*side,(i+1)*side,(j+1)*side)
      if(d<=radius*radius)visit(key(i,j),i,j,d)
    }
}
function append(runs,first,count){
  if(count===0)return 0
  const n=runs.length
  if(n&&runs[n-2]+runs[n-1]===first){runs[n-1]+=count;return 0}
  runs.push(first,count)
  return 1
}

// Share the same four or eight seeded workers with the original patch
// renderer. Each tile owns its GPU records and both sets of draw ranges.
// A worker may reuse its shared output only after the final writeBuffer.
export function meadowTiles(device,region,pool,pipe,sun,group){
  const pages=new Map(),jobs=[]
  let x=0,z=0,lastX=Infinity,lastZ=Infinity,enabled=false,dirty=true
  let previousHeight=Infinity,previousTick=null
  let current=null,loading=null,error=null,closed=false,ready=null,stage=null,audit=null
  const stats={requests:0,prepared:0,bytes:0,chunks:0,late:0,uncovered:0,
    evicted:0,activeBytes:0,peakBytes:0,preflight:0}
  const retire=p=>{p.blades.buffer?.destroy();p.heads.buffer?.destroy()}
  function plan(){
    dirty=false;lastX=x;lastZ=z
    jobs.length=0
    if(enabled)nearby(x,z,prepareRadius,(id,i,j,d)=>{
      const page=pages.get(id)
      if(page){pages.delete(id);pages.set(id,page)}
      else if(id!==current?.id)jobs.push({id,i,j,d})
    })
    jobs.sort((a,b)=>b.d-a.d)
  }
  function request(job){
    const anchor=[(job.i+.5)*side,(job.j+.5)*side]
    stats.requests++;current=job
    loading=pool.prepare(region.seed,anchor,region.profile,true)
      .then(result=>{if(!closed)ready=result},e=>{if(!closed)error=e})
      .finally(()=>{loading=null})
  }
  function pump(){
    if(closed)return false
    if(error)throw error
    if(dirty){plan();return true}
    if(loading)return false
    if(ready){
      const {parts,heads,blocks,...receipt}=ready
      stage={blocks,receipt,blades:pageUpload(device,parts,GPUBufferUsage.VERTEX),
        heads:pageUpload(device,heads,GPUBufferUsage.VERTEX)}
      ready=null
    }
    if(stage){
      const next=stage.blades.done?stage.heads:stage.blades
      if(!next.done){stats.bytes+=next.step();stats.chunks++}
      if(stage.blades.done&&stage.heads.done){
        // A 34 m circle intersects at most 6 × 6 tiles. Recent neighbours
        // stay in memory for reversals, even when they leave the draw list.
        if(pages.size===36){
          const [id,old]=pages.entries().next().value
          pages.delete(id);retire(old);stats.evicted++;stats.activeBytes-=old.bytes
        }
        stage.bytes=stage.blades.bytes+stage.heads.bytes
        stats.activeBytes+=stage.bytes;stats.peakBytes=Math.max(stats.peakBytes,stats.activeBytes)
        audit=stage.receipt
        pages.set(current.id,stage);stats.prepared++
        current=stage=null
      }
      return true
    }
    if(!jobs.length)return false
    request(jobs.pop())
    return true
  }
  function position(pose,tick=null){
    x=pose[0];z=pose[2]
    const height=pose[1]-Math.max(0,region.heightAt(x,z))
    // Start earlier on a dive or rising ground. Keep a vertical margin
    // when level and use a little hysteresis at the preparation boundary.
    const dt=tick!==null&&previousTick!==null?tick-previousTick:0
    const lead=dt>0?Math.min(100,56*Math.max(0,previousHeight-height)/dt):0
    const near=height<prepareHeight+lead+(enabled?6:0)
    previousHeight=height;previousTick=tick
    if(near!==enabled||near&&(Math.abs(x-lastX)>=2||Math.abs(z-lastZ)>=2))dirty=true
    enabled=near
    return height<MEADOW_MAX_AGL
  }
  return {
    workers:pool.count,pump,
    streamStats:()=>({...stats,pages:pages.size,pending:jobs.length+Number(!!current)}),
    async prime(pose,signal,note){
      position(pose);plan()
      // Start the actual worker worlds at altitude too. JIT and region
      // creation must not wait for the first low approach.
      if(!enabled&&!pages.size){
        const i=Math.floor(x/side),j=Math.floor(z/side)
        jobs.push({id:key(i,j),i,j,d:0})
      }
      while(current||jobs.length){
        signal?.throwIfAborted()
        if(closed)throw new DOMException('Meadow stream stopped','AbortError')
        if(loading)await loading
        else{
          if(!current)note?.('Preparing grass tiles · '+jobs.length+' left')
          pump()
        }
      }
      audit=null;stats.preflight=stats.prepared
    },
    prepare(pose,tick=null){
      if(error)throw error
      const show=position(pose,tick),groups=[]
      let n=0,m=0,draws=0,missing=0
      if(show)nearby(x,z,visible,id=>{
        const page=pages.get(id)
        if(!page){missing++;return}
        const blades=[],heads=[]
        for(const b of page.blocks){
          if(distance2(x,z,b.x0,b.z0,b.x1,b.z1)>visible*visible)continue
          n+=b.n;m+=b.m
          draws+=append(blades,b.first,b.n)+append(heads,b.head,b.m)
        }
        if(blades.length||heads.length)groups.push({page,blades,heads})
      })
      if(missing){stats.late++;if(!groups.length)stats.uncovered++}
      const preparation=audit
      audit=null
      return {stats:{active:show,primaryBlades:n,heads:m,waiting:missing>0,draws,workers:pool.count},
        preparation,draw:pass=>draw(pass,false),depthDraw:pass=>draw(pass,true)}
      function draw(pass,shadow){
        if(!draws)return 0
        pass.setPipeline((shadow?sun:pipe).program);pass.setBindGroup(1,shadow?sun.bindingen:group)
        for(const {page,blades,heads} of groups){
          if(blades.length){
            pass.setVertexBuffer(0,page.blades.buffer)
            for(let i=0;i<blades.length;i+=2)pass.draw(16,blades[i+1],0,blades[i])
          }
          if(heads.length){
            pass.setVertexBuffer(0,page.heads.buffer)
            for(let i=0;i<heads.length;i+=2)pass.draw(18*6,heads[i+1],16,heads[i])
          }
        }
        return draws
      }
    },
    dispose(){
      closed=true;pool.close()
      if(stage)retire(stage)
      for(const page of pages.values())retire(page)
      pages.clear()
    }
  }
}
