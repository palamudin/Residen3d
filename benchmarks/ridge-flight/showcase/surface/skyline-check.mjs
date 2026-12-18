// Numerical skyline only. Reconstructs the actual stitched rendered
// triangle at each ray station; no screenshots, GPU or external assets.
import {LODS,WORLD,createRegion} from '../region.mjs'
import {cellMesh,cellAt,planCells,VERTEX_FLOATS} from '../cells.mjs'
import {fileURLToPath} from 'node:url'
const f=Math.PI/180
export const views=[
  {name:'published spawn',x:3180,y:1050,z:7750,yaw:-.01},
  {name:'outer valley ridge',x:-2300,y:640,z:8460,yaw:.18},
  {name:'middle basin',x:1420,y:430,z:3860,yaw:-.04}
]
export function triangleLookup(region,x,z){
  const layout=new Map(planCells(x,z,null,0,region).map(p=>[p.id,p])),cached=new Map()
  return function elevation(px,pz){
    if(px>=WORLD.x1||pz>=WORLD.z1||!region.inside(px,pz))return WORLD.floor
    const [cx,cz]=cellAt(px,pz),id=cz*WORLD.side+cx,p=layout.get(id)
    if(!cached.has(id))cached.set(id,cellMesh(region,cx,cz,p.lod,p.mask))
    const mesh=cached.get(id),side=LODS[p.lod],u=(px-p.x)*side/WORLD.cell,v=(pz-p.z)*side/WORLD.cell
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
    const h=(ix,iz)=>mesh.float[(iz*(side+1)+ix)*mesh.stride+1]
    return a>=b?h(i,j)*(1-a)+h(i+1,j)*(a-b)+h(i+1,j+1)*b:
      h(i,j)*(1-b)+h(i,j+1)*(b-a)+h(i+1,j+1)*a
  }
}
const quantile=(values,q)=>values.slice().sort((a,b)=>a-b)[Math.round((values.length-1)*q)]
export function compareSkyline(region,view,{rays=121,sampleEvery=24}={}){
  const visual=triangleLookup(region,view.x,view.z),errors=[],range=[],far=[]
  for(let i=0;i<rays;i++){
    const a=view.yaw+(i/(rays-1)-.5)*84*f,dx=-Math.sin(a),dz=-Math.cos(a)
    let truth=-Math.PI*.5,screen=truth,truthD=0
    for(let d=80;d<34000;d+=sampleEvery){
      const x=view.x+dx*d,z=view.z+dz*d
      if(!region.inside(x,z))break
      const h=Math.atan2(Math.max(0,region.heightAt(x,z))-view.y,d)
      const k=Math.atan2(Math.max(0,visual(x,z))-view.y,d)
      if(h>truth){truth=h;truthD=d}
      screen=Math.max(screen,k)
    }
    const pixels=Math.abs((Math.tan(truth)-Math.tan(screen))*1080)
    errors.push(pixels);range.push(truthD)
    if(truthD>2600)far.push(pixels)
  }
  const q=(a,p)=>Number(quantile(a,p)?.toFixed(3)??0)
  return {name:view.name,rays,groundRaysPast2600m:far.length,errorPx:{p50:q(errors,.5),p95:q(errors,.95),max:q(errors,1),
    far95:q(far,.95),farMax:q(far,1)},trueDistanceMetres:{p50:q(range,.5),max:q(range,1)}}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const original=createRegion(),watershed=createRegion(undefined,'watershed')
  for(const region of [original,watershed])console.log(JSON.stringify({profile:region.id,scope:'1080p silhouette error vs actual fine collision triangles, no raster',views:views.map(v=>compareSkyline(region,{...v,y:Math.max(v.y,region.heightAt(v.x,v.z)+210)}))},null,2))
}
