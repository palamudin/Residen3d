import {ShapeUtils,Vector2,Vector3} from 'three'

// The packable GLB keeps the external head separate. Close only its
// neck seam for the interior view, without painting over the arm wings,
// touching the source GLB, or adding another pass.
// The modeled eye points forward on an upright character. In glide the
// head is lifted above the suit for a clear look past the reserve pack.
export const PILOT_GLIDE_EYE=Object.freeze({forward:.06,up:.6867})
export function pilotCollar(mesh){
  const {index,attributes:{position}}=mesh.geometry
  const vertices=[],welded=[],byPosition=new Map(),mark=new Float32Array(position.count)
  const v=new Vector3()
  const smooth=(min,max,x)=>{const t=Math.min(1,Math.max(0,(x-min)/(max-min)));return t*t*(3-2*t)}
  for(let i=0;i<position.count;i++){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
    const key=v.toArray().map(n=>Math.round(n*1e5)).join('/')
    let id=byPosition.get(key)
    if(id===undefined){id=vertices.length;byPosition.set(key,id);vertices.push({x:v.x,y:v.y,z:v.z,original:i})}
    welded.push(id)
    mark[i]=smooth(1.483,1.516,v.y)*(1-smooth(.066,.086,Math.abs(v.x)))
  }
  const edges=new Map()
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)].map(i=>welded[i])
    for(let j=0;j<3;j++){
      const a=ids[j],b=ids[(j+1)%3]
      if(a===b)continue
      const key=Math.min(a,b)+'/'+Math.max(a,b)
      const edge=edges.get(key)
      if(edge)edge.count++
      else edges.set(key,{a,b,count:1})
    }
  }
  const neighbors=new Map()
  const connect=(a,b)=>neighbors.set(a,[...(neighbors.get(a)??[]),b])
  for(const {a,b,count} of edges.values())if(count===1&&vertices[a].y>=1.48&&vertices[b].y>=1.48){connect(a,b);connect(b,a)}
  const remaining=new Set(neighbors.keys()),caps=[]
  while(remaining.size){
    const a=remaining.values().next().value,chain=[]
    let cur=a,prev=-1
    while(remaining.delete(cur)){
      chain.push(cur)
      const next=neighbors.get(cur)
      if(next.length!==2)break
      const [p,q]=next
      prev=cur;cur=p===chain.at(-2)?q:p
    }
    if(cur!==a||prev===-1||chain.length<3)continue
    const ring=chain.map(i=>vertices[i])
    // Refuse other tears and buckles: this is the articulated top seam.
    if(ring.some(v=>Math.abs(v.x)>.075||v.y<1.508))continue
    const triangles=ShapeUtils.triangulateShape(ring.map(v=>new Vector2(v.x,v.z)),[])
    if(triangles.length!==ring.length-2)continue
    for(const tri of triangles){
      const [a,b,c]=tri.map(i=>ring[i])
      // X/Z clockwise is +Y. Match the headward face.
      if((b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)<0)tri.reverse()
    }
    caps.push({vertices:ring.map(v=>v.original),triangles})
  }
  return {mark,caps}
}
