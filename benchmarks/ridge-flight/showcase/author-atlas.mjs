// Browser launch path only. This data stays in the player's browser; no
// shipped third-party capture or package of demo atlases. The original
// ProcThreeTree bake does the G-buffer, alpha test, supersampling and resolve.
import {WebGLRenderer} from 'three'
import {ThreeJSTreeGen,bakeImpostorAsync} from 'threejs-tree-gen'
import {authoredAtlasOptions,plantAtlasInfo} from './plant-source.mjs'
import {cooperate} from '../flight/load-tasks.mjs'
import {readAuthorAtlas} from './atlas-readback.mjs'

const database='resident-proc-three-author-depth-material-v2'
const canCache=()=>typeof indexedDB!=='undefined'
async function use(mode,job){
  if(!canCache())return null
  const open=indexedDB.open(database,1)
  open.onupgradeneeded=()=>open.result.createObjectStore('atlases')
  const db=await new Promise((resolve,reject)=>{open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error)})
  try{
    const tx=db.transaction('atlases',mode)
    const request=job(tx.objectStore('atlases'))
    return await new Promise((resolve,reject)=>{
      tx.oncomplete=()=>resolve(request.result)
      tx.onabort=tx.onerror=()=>reject(tx.error??request.error)
    })
  }finally{db.close()}
}
async function atlasId(recipe){
  const seed=JSON.stringify({package:'threejs-tree-gen@2.14.0',recipe,settings:authoredAtlasOptions,channel:'PBR-pigment+coverage/normal+depth+roughness/class+intrinsic-occlusion'})
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed))),x=>x.toString(16).padStart(2,'0')).join('')
}
function validate(packet,id){
  const {size,bytes}=plantAtlasInfo
  if(!packet||packet.id!==id||packet.size!==size||!(packet.radius>0)||
    !Array.isArray(packet.center)||packet.center.length!==3||!packet.center.every(Number.isFinite)||
    !(packet.color instanceof Uint8Array)||!(packet.surface instanceof Uint8Array)||
    !(packet.material instanceof Uint8Array)||packet.color.byteLength!==bytes/2||packet.surface.byteLength!==bytes/2||packet.material.byteLength!==bytes/2)return null
  for(let k=3;k<packet.color.length;k+=4)if(packet.color[k]>127&&packet.material[k]===packet.color[k])return packet
  return null
}
export async function bakeAuthorAtlas(prep,{signal,progress=()=>{},cache=true,sourceTree=null}={}){
  signal?.throwIfAborted()
  const recipe=prep.tree.recipe,id=await atlasId(recipe)
  if(cache){
    const saved=await use('readonly',s=>s.get(id)).catch(()=>null)
    if(validate(saved,id))return {...saved,fromCache:true}
  }
  if(!bakeImpostorAsync.toString().includes('yieldTask'))throw Error('Residen3d task-scheduled tree bake was not installed; reload through the Cloudsurf launcher.')
  const bakeCanvas=Object.assign(document.createElement('canvas'),{width:1,height:1})
  const renderer=new WebGLRenderer({canvas:bakeCanvas,antialias:false,preserveDrawingBuffer:false})
  const [wood,leaf]=prep.tree.children.map(m=>m.geometry)
  const tree=sourceTree??new ThreeJSTreeGen(recipe,{geometry:{wood:wood.clone(),foliage:leaf.clone(),leaves:prep.tree.stats.leaves,bounds:prep.tree.bounds.clone()}})
  let atlas=null
  try{
    // Same pinned render/resolve and GL rows, with task-based scheduling
    // rather than the upstream RAF yield and Three's readback timer.
    atlas=await bakeImpostorAsync(renderer,tree,{...authoredAtlasOptions,signal,onProgress:progress,yieldTask:cooperate,residentCrownMaterials:true})
    const {size,radius,center}=atlas
    const {color,surface,material}=await readAuthorAtlas(renderer,atlas,signal,cooperate,true)
    const packet=validate({id,size,radius,center:center.toArray(),color,surface,material},id)
    if(!packet)throw Error('Author depth atlas was blank or had an unexpected capture layout')
    if(cache)await use('readwrite',s=>s.put(packet,id)).catch(()=>{})
    return {...packet,fromCache:false}
  }finally{
    atlas?.dispose();if(!sourceTree)tree.dispose();renderer.dispose();renderer.forceContextLoss()
  }
}

// The original texels stay untouched. 192/2^6 is still exactly 3, so
// every box footprint in this stack stays inside its authored view tile.
export const ATLAS_LOD=6
function* reduceAtlasMips(data,size,count){
  if(data.length!==size*size*4||size%2**count)throw Error('Atlas mip would cross a view tile boundary')
  const chain=[{data,size}]
  for(let m=1;m<=count;m++){
    const dim=size>>1,out=new Uint8Array(dim*dim*4)
    for(let y=0;y<dim;y++){
      for(let x=0;x<dim;x++){
        const o=(y*dim+x)*4,i=(y*2*size+x*2)*4,j=i+size*4
        for(let k=0;k<4;k++)out[o+k]=(data[i+k]+data[i+k+4]+data[j+k]+data[j+k+4]+2)>>2
      }
      if(y%24===23)yield
    }
    chain.push({data:out,size:dim});data=out;size=dim
  }
  return chain
}
export function atlasMips(data,size,count=ATLAS_LOD){
  const work=reduceAtlasMips(data,size,count)
  let next=work.next()
  while(!next.done)next=work.next()
  return next.value
}
export async function prepareAtlasMips(data,size,{signal,yieldTask=cooperate,count=ATLAS_LOD}={}){
  signal?.throwIfAborted()
  const work=reduceAtlasMips(data,size,count)
  let next=work.next()
  while(!next.done){
    await yieldTask(signal)
    signal?.throwIfAborted()
    next=work.next()
  }
  return next.value
}
// Intrinsic blue is unused. Its alpha and the pigment alpha are the
// same supersampled coverage. Copy *premultiplied* depth before reduction
// so a single filtered lookup can recover both values at every mip.
export function packCrownDepth({color,surface,material}){
  if(color.length!==surface.length||color.length!==material.length||color.length%4)
    throw Error('Incompatible crown atlas planes')
  const data=material.slice()
  for(let i=2;i<data.length;i+=4){
    if(color[i+1]!==material[i+1])throw Error('Crown coverage differs between capture targets')
    data[i]=surface[i]
  }
  return data
}
export async function uploadAuthorAtlas(device,packet,{signal,packedCrowns=false}={}){
  if(!validate(packet,packet?.id))throw Error('Missing or invalid authored depth atlas')
  const owned=[]
  async function one(label,data){
    const chain=await prepareAtlasMips(data,packet.size,{signal})
    signal?.throwIfAborted()
    const texture=device.createTexture({label,size:[packet.size,packet.size],format:'rgba8unorm',mipLevelCount:chain.length,
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
    owned.push(texture)
    for(const [mipLevel,level] of chain.entries()){
      device.queue.writeTexture({texture,mipLevel},level.data,{bytesPerRow:level.size*4},[level.size,level.size])
      await cooperate(signal)
    }
    return texture.createView()
  }
  try{
    const color=await one('Authored ProcThreeTree colour and coverage',packet.color)
    const surface=await one('Authored ProcThreeTree normal, depth and roughness',packet.surface)
    const material=await one('Authored ProcThreeTree leaf fraction and intrinsic occlusion',packedCrowns?packCrownDepth(packet):packet.material)
    return {color,surface,material,center:packet.center,radius:packet.radius,
      dispose(){owned.forEach(texture=>texture.destroy())}}
  }catch(error){owned.forEach(texture=>texture.destroy());throw error}
}
