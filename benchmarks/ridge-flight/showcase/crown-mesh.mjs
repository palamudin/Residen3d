import {ridgeInstanceRuns} from './ridge-cull.mjs'

// Bound one immutable LoD at load. Wind, lean and twist are applied by
// the author shader after the tree has been normalised by its height.
export function crownExtent(parts){
  let low=Infinity,high=-Infinity,r2=0
  for(const {floats} of parts){
    if(!floats||floats.length%12)return null
    for(let i=0;i<floats.length;i+=12){
      const x=floats[i],y=floats[i+1],z=floats[i+2]
      low=Math.min(low,y);high=Math.max(high,y)
      r2=Math.max(r2,x*x+z*z)
    }
  }
  return low<=high&&Number.isFinite(r2+low+high)?{low,high,radius:Math.sqrt(r2)}:null
}

// Rotation (including the per-vertex twist) preserves the radius. The
// unorm gust field gives wind in [-1.58, -.26] × [-.045, .385]. At maximum
// sway, 1.3², bend contributes at most .095 in X and .025 in Z, including
// flutter. The vertical sag is below .017. Pad for trig and f32 arithmetic.
export function crownBox(extent,t,box,k=0){
  const {low,high,radius}=extent,h=t[3]
  if(!(h>0))return false
  const turn=Math.sqrt(t[4]*t[4]+t[5]*t[5])
  const reach=radius*turn*Math.abs(t[6])*Math.max(1,Math.abs(t[9]))*1.003
  const a=t[8],b=t[11]*.24
  const dx=(reach+.098)*h+.04,dz=(reach+.027)*h+.04
  box[k]=t[0]+h*Math.min(a*low,a*high)-dx
  box[k+1]=t[1]+h*(low-.019)-.04
  box[k+2]=t[2]+h*Math.min(b*low,b*high)-dz
  box[k+3]=t[0]+h*Math.max(a*low,a*high)+dx
  box[k+4]=t[1]+h*(high+.001)+.04
  box[k+5]=t[2]+h*Math.max(b*low,b*high)+dz
  return true
}

// One uploaded transform buffer and two lists of firstInstance ranges.
// Keep each packet in its original order, including complementary masks.
export function meshViews(extent,roots,planes,triangles,views){
  if(!extent||!planes)return null
  const boxes=new Float64Array(roots.length*6)
  for(let i=0;i<roots.length;i++)if(!crownBox(extent,roots[i].transform,boxes,6*i))return null
  const packet={boxes,blockSize:1,count:roots.length}
  return planes.map((p,i)=>{
    const runs=ridgeInstanceRuns(packet,p)
    let count=0
    for(let k=1;k<runs.length;k+=2)count+=runs[k]
    views[i].meshCulled+=roots.length-count
    views[i].trianglesRemoved+=triangles*(roots.length-count)
    return runs
  })
}
