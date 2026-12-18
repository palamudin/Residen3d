import {Box3,BufferAttribute,BufferGeometry,DataTexture,Group,LinearMipmapLinearFilter,
  Mesh,MeshStandardMaterial,RepeatWrapping,SRGBColorSpace,Vector3} from 'three'

export function authorBakeTree(packet){
  const tree=new Group()
  tree.recipe=packet.recipe
  tree.bounds=new Box3(new Vector3(...packet.bounds.slice(0,3)),new Vector3(...packet.bounds.slice(3)))
  const textures=[]
  for(const m of packet.full){
    const g=new BufferGeometry()
    for(const [k,a] of Object.entries(m.attributes))g.setAttribute(k,new BufferAttribute(a.array,a.itemSize,a.normalized))
    g.setIndex(new BufferAttribute(m.indices,1))
    const leaf=m.part==='leaf',map=packet.materials[m.part]
    const tex=(kind)=>{
      const t=map[kind],{data,width,height}=t.image,s=new DataTexture(data,width,height)
      s.minFilter=LinearMipmapLinearFilter
      s.mipmaps=t.mipmaps
      s.generateMipmaps=t.mipmaps.length===0
      if(kind==='albedo')s.colorSpace=SRGBColorSpace
      if(!leaf)s.wrapS=s.wrapT=RepeatWrapping
      s.anisotropy=4;s.needsUpdate=true
      textures.push(s)
      return s
    }
    const child=new Mesh(g,new MeshStandardMaterial({map:tex('albedo'),normalMap:tex('normal'),aoMap:tex('orm'),
      opacity:leaf?(packet.recipe.leafOpacity??1):1}))
    child.name=m.part
    tree.add(child)
  }
  tree.dispose=()=>{for(const m of tree.children){m.material.dispose();m.geometry.dispose()}textures.forEach(t=>t.dispose())}
  return tree
}
