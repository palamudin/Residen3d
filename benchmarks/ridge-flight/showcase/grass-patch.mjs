import {WORLD,LODS,hash2,smooth,mix} from './region.mjs'
import {grassCoverage} from './planting.mjs'

export const PATCH_STEP=4,MEADOW_MAX_AGL=39
export const MEADOW_TILE=16
const patchRadius=24,stride=.047,tileSpacing=2
export const grassAnchor=(x,z)=>[PATCH_STEP*Math.round(x/PATCH_STEP),PATCH_STEP*Math.round(z/PATCH_STEP)]
const h=(i,j,k,seed)=>hash2(i,j,seed^k)
export const MEADOW_MAX_SIDE=Math.ceil(2*patchRadius/stride)+3
export function meadowRows(anchorX,anchorZ,tiled=false){
  const radius=tiled?MEADOW_TILE/2:patchRadius
  if(![anchorX,anchorZ].every(x=>Number.isFinite(x)&&x%PATCH_STEP===0))throw Error('Grass focus must be aligned to its stable world stride')
  const rowStart=Math.floor((anchorZ-radius)/stride),rowStop=Math.ceil((anchorZ+radius)/stride)+1
  const columns=Math.ceil((anchorX+radius)/stride)-Math.floor((anchorX-radius)/stride)+1
  return {rowStart,rowStop,columns}
}
export function meadowPatch(region,anchorX,anchorZ,range=null){
  const tiled=!!range?.tiled,radius=tiled?MEADOW_TILE/2:patchRadius
  const bounds=meadowRows(anchorX,anchorZ,tiled)
  const {rowStart,rowStop,out}=range??bounds
  if(!Number.isInteger(rowStart)||!Number.isInteger(rowStop)||rowStart<bounds.rowStart||
    rowStop>bounds.rowStop||rowStart>=rowStop)throw Error('Invalid meadow worker row span')
  const west=anchorX-radius,south=anchorZ-radius,east=anchorX+radius,north=anchorZ+radius
  const size=2*radius/tileSpacing+1,patch=new Float32Array(size**2)
  for(let z=0;z<size;z++)for(let x=0;x<size;x++)patch[z*size+x]=grassCoverage(region,west+x*tileSpacing,south+z*tileSpacing)
  const gridStep=WORLD.cell/LODS[0]
  const ox=WORLD.x0+Math.floor((west-WORLD.x0)/gridStep)*gridStep
  const oz=WORLD.z0+Math.floor((south-WORLD.z0)/gridStep)*gridStep
  const cols=Math.ceil((east-ox)/gridStep)+1,rows=Math.ceil((north-oz)/gridStep)+1
  const heights=new Float32Array(rows*cols)
  for(let v=0;v<rows;v++)for(let u=0;u<cols;u++)heights[v*cols+u]=region.ground(ox+u*gridStep,oz+v*gridStep)
  function exactSurface(x,z){
    if(!region.inside(x,z))return WORLD.floor
    const u=(x-ox)/gridStep,v=(z-oz)/gridStep,i=Math.floor(u),j=Math.floor(v),k=j*cols+i
    const s=u-i,t=v-j,a=heights[k],d=heights[k+cols+1]
    return s>=t?a*(1-s)+heights[k+1]*(s-t)+d*t:a*(1-t)+heights[k+cols]*(t-s)+d*s
  }
  const maximum=(rowStop-rowStart)*bounds.columns*8
  const array=out??new Float32Array(maximum)
  if(!(array instanceof Float32Array)||array.length<maximum)throw Error('Meadow worker output slot too short')
  const flowers=[]
  let cursor=0
  // Tiled workers emit four contiguous strips across their row span.
  // The sampler is anchored to the world grid, including at negative edges.
  const start=Math.floor(west/stride),groups=tiled?4:1,blocks=[]
  for(let group=0;group<groups;group++){
    const left=start+Math.floor(bounds.columns*group/groups)
    const right=start+Math.floor(bounds.columns*(group+1)/groups)
    const first=cursor/8,head=flowers.length/8
    for(let j=rowStart;j<rowStop;j++)for(let i=left;i<right;i++){
      const seed=region.seed
      const x=stride*(i+.055+.89*h(i,j,3144,seed)),z=stride*(j+.055+.89*h(i,j,8919,seed))
      if(x<west||x>=east||z<south||z>=north||!tiled&&(x-anchorX)**2+(z-anchorZ)**2>radius**2)continue
      const u=(x-west)/tileSpacing,v=(z-south)/tileSpacing,xx=Math.floor(u),yy=Math.floor(v),k=yy*size+xx
      const density=mix(mix(patch[k],patch[k+1],u-xx),mix(patch[k+size],patch[k+size+1],u-xx),v-yy)
      if(h(i,j,669,seed)>density)continue
      const y=exactSurface(x,z)
      if(y<1.55)continue
      const age=h(i,j,398,seed),a=h(i,j,125,seed)*Math.PI*2
      const stand=.085+.24*age+.18*smooth(.4,.85,density)
      const stress=1-smooth(.17,.86,density)
      const drought=.2+.47*stress+.15*h(i,j,7031,seed)
      const stem=h(i,j,740,seed)> .986 ? 1 : 0
      const width=.0017+.0052*h(i,j,472,seed)
      const length=stand*(stem?1.35:1)
      array[cursor++]=x;array[cursor++]=y-.006;array[cursor++]=z;array[cursor++]=length
      array[cursor++]=width;array[cursor++]=a;array[cursor++]=drought;array[cursor++]=stem
      if(stem)flowers.push(x,y-.006,z,length,width,a,drought,stem)
    }
    if(tiled)blocks.push({x0:left*stride,x1:right*stride,z0:rowStart*stride,z1:rowStop*stride,
      first,n:cursor/8-first,head,m:flowers.length/8-head})
  }
  return {...(tiled?{blocks}:null),anchor:[anchorX,anchorZ],blades:out?array.subarray(0,cursor):array.slice(0,cursor),heads:new Float32Array(flowers),candidates:(rowStop-rowStart)*bounds.columns}
}
