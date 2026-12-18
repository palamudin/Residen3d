import {Box3,Frustum,Matrix4,Sphere,Vector3,WebGPUCoordinateSystem} from 'three'
import {selectTreeLOD} from 'threejs-tree-gen'
import {authorBakeTree} from './plant-mesh-source.mjs'
import {bakeAuthorAtlas,uploadAuthorAtlas} from './author-atlas.mjs'
import {plantPlot,plotAt,PLOT,KINDS} from './planting.mjs'
import {WORLD} from './region.mjs'
import {forestShading} from './shader-sources.mjs'
import {crownVolume} from '../vendor/ridge/src/coast/crown.js'
import original from '../vendor/ridge/src/coast/forest.wgsl?raw'
import depthShader from './author-depth.wgsl?raw'

const plotCount=WORLD.size/PLOT
const budget=1400
function gpuBatch(device){
  let buffer=null,size=0
  return {write(data){
    if(data.byteLength>size){
      size=Math.max(1024,2**Math.ceil(Math.log2(data.byteLength)))
      buffer?.destroy();buffer=device.createBuffer({usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST,size})
    }
    if(data.length)device.queue.writeBuffer(buffer,0,data)
    return buffer
  },dispose(){buffer?.destroy()}}
}
function regularPbr(gpu,role,map){
  const {data,width,height}=map.albedo.image
  const base=gpu.textureData(role+' author albedo',width,height,data,map.albedo.mipmaps.length?map.albedo.mipmaps:null)
  const normal=map.normal.image.data,orm=map.orm.image.data,relief=new Uint8Array(data.length)
  for(let i=0;i<relief.length;i+=4){
    relief[i]=normal[i];relief[i+1]=normal[i+1];relief[i+2]=orm[i];relief[i+3]=orm[i+1]
  }
  const detail=gpu.textureData(role+' author normal roughness + occlusion',width,height,relief)
  return {base,detail}
}
function requestAuthorPacket(role,signal,progress){
  const worker=new Worker(new URL('./plant-worker.mjs',import.meta.url),{type:'module'})
  return new Promise((resolve,reject)=>{
    const clean=()=>{worker.terminate();signal.removeEventListener('abort',abort)}
    const stop=e=>{clean();reject(e)}
    const abort=()=>stop(signal.reason??new DOMException('Stopped','AbortError'))
    worker.onmessage=({data})=>{
      if(data.kind==='progress'){progress?.(data.text);return}
      if(data.kind==='packet'){clean();resolve(data.data);return}
      stop(Error(data.text??'Author plant worker stopped'))
    }
    worker.onerror=e=>stop(Error(e.message))
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort()
    else worker.postMessage(role)
  })
}
function opaqueCaster(source){
  const vertex=source.slice(0,source.indexOf('// Density follows'))
  if(!vertex.includes('fn vertex('))throw Error('Pinned shadow foliage vertex seam moved')
  return vertex+`
@fragment fn shadowPixel(p:Plant) {
  // Same foliage albedo/alpha source and centre threshold as colour A2C.
  // Single-sample sunlight pass uses opacity silhouette, not solid quads.
  let alpha=textureSample(albedo,linearRepeat,p.uv).a;
  if p.tint.w>.5 && alpha<.34 {discard;}
}
`
}
export async function createWorldPlants(gpu,region,cloud,{signal,onProgress}={}){
  const meshAttrs=[['vertex',3,3,2,4],['instance',4,4,4]],atlasAttrs=[['instance',4,4,4,4]]
  const [meshPipeline,depthPipeline,meshSun,atlasSun]=await Promise.all([
    gpu.pipeline('forest',forestShading(original),meshAttrs,4),
    gpu.pipeline('author depth atlas',depthShader,atlasAttrs,3),
    gpu.depthPipeline('Foliage alpha sun caster',opaqueCaster(forestShading(original)),meshAttrs,1,'shadowPixel'),
    // The authored impostor code can keep the unused colour entrypoint, but
    // the shadow-only layout never binds the depth map that is being written.
    gpu.depthPipeline('Foliage reconstructed depth sun caster',depthShader.slice(0,depthShader.indexOf('@fragment fn pixel')),atlasAttrs,2,'shadowPixel')
  ])
  const cache=new Map(),assets=new Map(),lods=new Map(),batches=new Map()
  const range=Math.ceil(budget/PLOT)
  let outstanding=null,error=null,closed=false
  const halt=new AbortController()
  const abort=()=>halt.abort(signal?.reason)
  signal?.addEventListener('abort',abort,{once:true})
  if(signal?.aborted)abort()
  function plot(i,j,kind){
    const id=i+','+j+','+kind
    if(!cache.has(id)){
      cache.set(id,plantPlot(region,i,j,kind))
      if(cache.size>900)cache.delete(cache.keys().next().value)
    }
    return cache.get(id)
  }
  async function add(role){
    halt.signal.throwIfAborted()
    const packet=await requestAuthorPacket(role,halt.signal,text=>onProgress?.(KINDS[role]+': '+text)),h=packet.height
    const tree=authorBakeTree(packet),textures=[],buffers=[]
    let atlas=null
    try{
      const ready=await bakeAuthorAtlas({tree},{sourceTree:tree,signal:halt.signal,progress:(a,b)=>onProgress?.('Baking '+KINDS[role]+' '+a+'/'+b)})
      halt.signal.throwIfAborted()
      atlas=uploadAuthorAtlas(gpu.device,ready)
      const volume=crownVolume(gpu.device,tree.children[1].geometry,h)
      const materials={}
      for(const kind of ['bark','leaf']){
        const m=regularPbr(gpu,role+' '+kind,packet.materials[kind])
        textures.push(m.base.texture,m.detail.texture)
        materials[kind]={main:meshPipeline.bind([m.base.view,m.detail.view,volume,cloud.shadow]),sun:meshSun.bind([m.base.view])}
      }
      const packets=packet.packed.map(level=>level.flatMap(m=>{
        const {floats,indices}=m
        if(!indices.length)return []
        const vertex=gpu.buffer(floats),index=gpu.buffer(indices,GPUBufferUsage.INDEX)
        buffers.push(vertex,index)
        return [{vertex,index,count:indices.length,indexType:indices instanceof Uint16Array?'uint16':'uint32',material:materials[m.part]}]
      }))
      const depth=depthPipeline.bind([atlas.color,atlas.surface,cloud.shadow])
      const plan=packet.plan
      return {role,packets,shadow:atlasSun.bind([atlas.color,atlas.surface]),choose:(fraction,prior)=>({level:selectTreeLOD(plan,fraction*100,prior)}),atlasBounds:[...ready.center.map(x=>x/h),ready.radius/h],depth,
        dispose(){atlas.dispose();textures.forEach(t=>t.destroy());buffers.forEach(b=>b.destroy())}}
    }catch(e){
      atlas?.dispose();textures.forEach(t=>t.destroy());buffers.forEach(b=>b.destroy());throw e
    }finally{tree.dispose()}
  }
  function start(role){
    if(outstanding||closed||error)return
    outstanding={role}
    outstanding.promise=add(role).then(asset=>{
      if(closed)asset.dispose();else assets.set(role,asset)
    }).catch(e=>{if(!closed&&!halt.signal.aborted)error=e}).finally(()=>{outstanding=null})
  }
  function visible(pose,clips,focal){
    const [i,j]=plotAt(pose[0],pose[2])
    const frusta=clips.map(elements=>new Frustum().setFromProjectionMatrix(new Matrix4().fromArray(elements),WebGPUCoordinateSystem))
    const lit=new Map(),near=new Sphere(new Vector3(),12),box=new Box3()
    const eye=new Vector3(pose[0],pose[1],pose[2])
    const corner=new Vector3()
    for(let b=Math.max(0,j-range);b<=Math.min(plotCount-1,j+range);b++)
      for(let a=Math.max(0,i-range);a<=Math.min(plotCount-1,i+range);a++){
        const tx=WORLD.x0+a*PLOT,tz=WORLD.z0+b*PLOT
        corner.set(tx+PLOT*.5,0,tz+PLOT*.5)
        if(Math.hypot(corner.x-pose[0],corner.z-pose[2])>budget+PLOT)continue
        box.min.set(tx,-1000,tz);box.max.set(tx+PLOT,1600,tz+PLOT)
        if(!frusta.some(f=>f.intersectsBox(box)))continue
        const dx=Math.hypot(corner.x-pose[0],corner.z-pose[2])
        const groups=[plot(a,b,'tree')]
        if(dx<460&&pose[1]<region.heightAt(corner.x,corner.z)+180)groups.push(plot(a,b,'shrub'))
        if(dx<175&&pose[1]<region.heightAt(corner.x,corner.z)+68)groups.push(plot(a,b,'flower'))
        for(const group of groups)for(const p of group){
          const [x,y,z,h]=p.transform,floor=h*.53
          near.center.set(x,y+floor,z);near.radius=h*1.52
          const scope=frusta.reduce((mask,f,i)=>f.intersectsSphere(near)?mask|(1<<i):mask,0)
          if(!scope)continue
          const distance=near.center.distanceTo(eye)
          // Same source view threshold as the author. Cut sub-two-pixel
          // tree detail into the terrain canopy material at the very far end.
          const fraction=.5*focal*h/Math.max(h,distance)
          if(fraction<.00185)continue
          if(!lit.has(p.role))lit.set(p.role,[])
          lit.get(p.role).push({...p,fraction,distance,scope})
        }
      }
    return lit
  }
  return {
    wait(){if(error)throw error;return outstanding?.promise??null},
    prepare(pose,clips,focal){
      if(error)throw error
      halt.signal.throwIfAborted()
      const scene=visible(pose,clips,focal),pending=[],draws=[],active=new Set()
      const stats={mesh:[0,0,0],impostors:0,totalEligible:0,readySpecies:assets.size,missing:0,triangles:0}
      for(const [role,plants] of scene){
        stats.totalEligible+=plants.length
        if(!assets.has(role)){
          pending.push([role,Math.min(...plants.map(p=>p.distance))])
          stats.missing+=plants.length;continue
        }
        const asset=assets.get(role),choice=Array.from({length:4},()=>[])
        for(const p of plants){
          const level=asset.choose(p.fraction,lods.get(p.id)??0,true).level
          lods.set(p.id,level);active.add(p.id);choice[level].push(p)
        }
        for(const [level,roots] of choice.entries()){
          if(!roots.length)continue
          const isDepth=level===3,step=isDepth?16:12
          // Keep the color layouts and shadow caster LODs identical. Pack
          // only each culling union's actual members into its submissions.
          const groups=[roots.filter(p=>p.scope&3),roots.filter(p=>p.scope&4),roots.filter(p=>p.scope&8)]
          for(const [kind,visibleRoots] of groups.entries()){
            if(!visibleRoots.length)continue
            const key=role+':'+level+':'+kind
            if(!batches.has(key))batches.set(key,gpuBatch(gpu.device))
            const packed=new Float32Array(visibleRoots.length*step)
            for(let i=0;i<visibleRoots.length;i++){
              packed.set(visibleRoots[i].transform,i*step)
              if(isDepth)packed.set(asset.atlasBounds,i*step+12)
            }
            const buffer=batches.get(key).write(packed)
            if(!kind){
              if(isDepth){stats.impostors+=visibleRoots.length;stats.triangles+=2*visibleRoots.length}
              else{stats.mesh[level]+=visibleRoots.length;stats.triangles+=asset.packets[level].reduce((n,p)=>n+p.count/3,0)*visibleRoots.length}
            }
            draws.push({kind,buffer,count:visibleRoots.length,
              ...(isDepth?{depth:asset.depth,shadow:asset.shadow}:{packets:asset.packets[level]})})
          }
        }
      }
      for(const id of lods.keys())if(!active.has(id))lods.delete(id)
      pending.sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]))
      if(pending.length)start(pending[0][0])
      function draw(pass,kind){
        let n=0
        for(const batch of draws){
          if(batch.kind!==kind)continue
          if(batch.depth){
            pass.setPipeline((kind?atlasSun:depthPipeline).program);pass.setVertexBuffer(0,batch.buffer)
            pass.setBindGroup(1,kind?batch.shadow:batch.depth);pass.draw(6,batch.count);n++
          }else{
            pass.setPipeline((kind?meshSun:meshPipeline).program);pass.setVertexBuffer(1,batch.buffer)
            for(const p of batch.packets){
              pass.setBindGroup(1,kind?p.material.sun:p.material.main)
              pass.setVertexBuffer(0,p.vertex);pass.setIndexBuffer(p.index,p.indexType);pass.drawIndexed(p.count,batch.count);n++
            }
          }
        }
        return n
      }
      return {stats,draw:pass=>draw(pass,0),depthDraw:(pass,i)=>draw(pass,i+1)}
    },
    dispose(){closed=true;halt.abort();signal?.removeEventListener('abort',abort);assets.forEach(a=>a.dispose());batches.forEach(b=>b.dispose())}
  }
}
