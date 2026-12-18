import { compareAssets, parseOriginalGolden, parseResidentPacket } from './packet.mjs'

const channels={position:'positions',normal:'normals',color:'colors',uv:'uvs'}
const textureRoles=['albedo','normal','orm']
/**
 * Stage-1 author-material adapter. Input tree must be a fresh original v2.19 ThreeJSTreeGen
 * built from the exact recipe of the golden. Only asset payloads are exchanged.
 * Keeps source material objects, shaders, wind features, LOD metadata, and indexed topology.
 * Call before creating impostors/LODs; those consume the accepted payload.
 */
export function installVerifiedPlant(originalTree,{golden,packet}) {
  if(originalTree.reductions?.length)throw Error('Install before generating author LODs/impostors')
  const a=parseOriginalGolden(golden), b=parseResidentPacket(packet)
  const proof=compareAssets(a,b)
  if(!proof.passed)throw Error('Asset parity failed: '+proof.failures.join('; '))
  const authoredParts=originalTree.children.filter(mesh=>mesh.geometry?.index?.count)
  if(authoredParts.length!==b.parts.length)throw Error('Wrong original author tree part count')
  const changes=[]
  function requireExact(a,b,name){
    if(a.length!==b.length)throw Error('Wrong original reference '+name+' length')
    for(let k=0;k<a.length;k++)if(a[k]!==b[k])throw Error('Wrong original reference '+name+' at '+k)
  }
  for(const [i,mesh] of authoredParts.entries()){
    const author=a.parts[i], next=b.parts[i]
    const nativePart=mesh.name==='leaf'&&originalTree.parameters.asset!=='nature'
    if(nativePart!==next.leaf)throw Error('Wrong original author tree part role')
    const geo=mesh.geometry
    requireExact(geo.index.array,author.indices,'index')
    for(const [attribute,field] of Object.entries(channels)){
      const existing=geo.getAttribute(attribute)
      if(!existing||existing.array.length!==next[field].length)throw Error('Wrong original '+attribute+' field')
      requireExact(existing.array,author[field],attribute)
      changes.push(()=>{existing.array=next[field]; existing.needsUpdate=true})
    }
    const maps=originalTree.maps[mesh.name]
    for(const [k,name] of textureRoles.entries()){
      const nextMap=next.images[k], origMap=author.images[k]
      const texture=maps[name]
      if(!texture||texture.image.width!==nextMap.width||texture.image.height!==nextMap.height)
        throw Error('Wrong original '+name+' image shape')
      const levels=texture.mipmaps?.length?texture.mipmaps:[texture.image]
      if(levels.length!==nextMap.levels)throw Error('Wrong original '+name+' mip count')
      for(let level=0,offset=0;level<levels.length;level++){
        const mip=levels[level], n=mip.width*mip.height*4
        requireExact(mip.data,origMap.data.subarray(offset,offset+n),name+' mip '+level)
        const data=nextMap.data.subarray(offset,offset+n)
        changes.push(()=>{mip.data=data})
        offset+=n
      }
      changes.push(()=>{texture.needsUpdate=true})
    }
    changes.push(()=>{geo.computeBoundingBox();geo.computeBoundingSphere()})
  }
  for(const change of changes)change()
  originalTree.bounds?.setFromObject(originalTree,true)
  return {proof,backingBuffer:b.buffer,parts:b.parts.length}
}
