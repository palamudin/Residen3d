import {generateMaps} from 'threejs-tree-gen'
import {authorGeometry,encodePlantPart} from './plant-source.mjs'

// CPU-only author asset preparation. Browser ownership and all GPU work
// stay with the explicitly launched review programme, not the worker.
export function authorPacket(role,status=()=>{}){
  status('Growing source meshes')
  const p=authorGeometry(role),height=p.tree.recipe.height
  try{
    const texture=x=>({image:x.image,mipmaps:x.mipmaps})
    const materials={}
    for(const kind of ['bark','leaf']){
      status('Generating original '+kind+' maps')
      const maps=generateMaps(p.tree.recipe,kind)
      materials[kind]=Object.fromEntries(Object.entries(maps).map(([k,v])=>[k,texture(v)]))
      Object.values(maps).forEach(t=>t.dispose())
    }
    const full=p.tree.children.map(m=>({
      part:m.name,indices:m.geometry.index.array,attributes:Object.fromEntries(['position','normal','uv','color'].map(k=>{
        const a=m.geometry.attributes[k];return [k,{array:a.array,itemSize:a.itemSize,normalized:a.normalized}]
      }))
    }))
    return {role,height,recipe:p.tree.recipe,plan:p.plan,
      bounds:[...p.tree.bounds.min.toArray(),...p.tree.bounds.max.toArray()],materials,full,
      packed:p.geometry.map(g=>g.children.map(m=>({part:m.name,...encodePlantPart(m,height)})))}
  }finally{p.dispose()}
}
export function packetTransfers(x){
  const found=new Set(),objects=new Set()
  function descend(item){
    if(!item||typeof item!=='object'||objects.has(item))return
    objects.add(item)
    if(ArrayBuffer.isView(item)){found.add(item.buffer);return}
    for(const a of Object.values(item))descend(a)
  }
  descend(x)
  return [...found]
}
