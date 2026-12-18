import {WORLD,smooth} from './region.mjs'
import {KINDS,PLOT,plantPlot} from './planting.mjs'

// Immutable pages cover the entire authored map, not a pilot-centred
// ring. Same plantation/positions as the near meshes. The largest
// allocations are per species in one 1 km square, never one world buffer.
export const FOREST_PAGE=1000
export const FOREST_SIDE=WORLD.size/FOREST_PAGE
export const TREE_ROLES=Object.freeze(Object.keys(KINDS).filter(k=>!k.endsWith('Flower')))
export const TREE_FLOATS=12
const plots=FOREST_PAGE/PLOT
export const FOREST_ATLAS_BYTE_LIMIT=144*1024**2
export function forestRow(region,j,first=0,end=FOREST_SIDE){
  if(!Number.isInteger(j)||j<0||j>=FOREST_SIDE||!Number.isInteger(first)||!Number.isInteger(end)||first<0||end>FOREST_SIDE||first>=end)
    throw Error('Invalid forest page row')
  const result=[]
  for(let i=first;i<end;i++){
    const groups=new Map()
    for(let b=j*plots;b<(j+1)*plots;b++)for(let a=i*plots;a<(i+1)*plots;a++)
      for(const p of plantPlot(region,a,b,'tree')){
        if(!groups.has(p.role))groups.set(p.role,[])
        groups.get(p.role).push(p.transform)
      }
    const entries=Array.from(groups,([role,plants])=>{
      const records=new Float32Array(plants.length*TREE_FLOATS)
      let xmin=Infinity,ymin=Infinity,zmin=Infinity,xmax=-Infinity,ymax=-Infinity,zmax=-Infinity,maxHeight=0
      for(const [n,t] of plants.entries()){
        records.set(t,n*TREE_FLOATS)
        const [x,y,z,h]=t,radius=h*2.6
        xmin=Math.min(xmin,x-radius);xmax=Math.max(xmax,x+radius)
        ymin=Math.min(ymin,y-radius);ymax=Math.max(ymax,y+radius)
        zmin=Math.min(zmin,z-radius);zmax=Math.max(zmax,z+radius)
        maxHeight=Math.max(maxHeight,h)
      }
      return {role,records,lo:[xmin,ymin,zmin],hi:[xmax,ymax,zmax],maxHeight,count:plants.length}
    }).sort((a,b)=>a.role.localeCompare(b.role))
    if(entries.length)result.push({id:j*FOREST_SIDE+i,entries})
  }
  return result
}
export function entriesIn(spec,mask,mx,my,mz){
  if(!mask)return {scope:0,min:Infinity}
  // Lower bound on camera distance for every tree of a page. If even its
  // largest crown is below the most conservative mesh threshold, reuse
  // the entire static page. GPU clip/depth still resolve individual trees.
  const ax=Math.max(spec.lo[0]-mx,mx-spec.hi[0],0),ay=Math.max(spec.lo[1]-my,my-spec.hi[1],0),az=Math.max(spec.lo[2]-mz,mz-spec.hi[2],0)
  return {scope:mask,min:Math.hypot(ax,ay,az)}
}
// Start the mesh/atlas blend a little below the authored switch; never
// suppress the static page before an individually addressed crown exists.
export const CROWN_BLEND_START=.9
export function crownMeshShare(screenFraction,threshold,hysteresis=10){
  const width=Math.max(.12,hysteresis*.01)
  return smooth(CROWN_BLEND_START,1+width,100*screenFraction/threshold)
}
export function packCrownBlend(shade,meshShare){
  // Same immutable 12-float instances and 16-float atlas records. Values
  // above the ordinary .86–1.25 tint range mark the optional overlap.
  return 4096+Math.round(shade*1024)+Math.round(meshShare*64)/128
}
export function radiusPhase(spec,focal,distance,lastThreshold){
  return .5*focal*spec.maxHeight/Math.max(spec.maxHeight,distance)*100>=lastThreshold
}
export function treeId(x,z){
  // The original global 8.6 metre jitter lattice cannot cross a grid
  // boundary, including after float32 packing.
  return 'tree:'+Math.floor(x/8.6)+','+Math.floor(z/8.6)
}
export function packAtlasPage(records,bounds){
  const count=records.length/TREE_FLOATS,packed=new Float32Array(count*16)
  for(let i=0;i<count;i++){
    const j=i*TREE_FLOATS,k=i*16
    packed.set(records.subarray(j,j+TREE_FLOATS),k);packed.set(bounds,k+TREE_FLOATS)
  }
  return packed
}
