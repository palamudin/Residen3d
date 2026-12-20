import {extendRidgeCanopy} from './ridge-canopy.mjs'
import {terrainHeight} from '../flight/terrain.mjs'
import {RIDGE_DOMAIN} from '../flight/controller.mjs'
import {WORLD,smooth,sat} from './region.mjs'
import {SURF,surfColumn,surfCellsInBounds} from './surf-thermal.mjs'
import {cooperate} from '../flight/load-tasks.mjs'

export const RIDGE_ROLES=Object.freeze({pohutukawa:'coast',manuka:'scrub',ti:'cabbage',rim:'ridgeRim',gully:'ridgeGully'})
export const RIDGE_ROSTER=Object.freeze(Object.values(RIDGE_ROLES))
export const RIDGE_SURFACE='ridge-authored-in-cloudsurf/1'
const GRID=Object.freeze({x:-1860,z:-3680,width:466,depth:582,metres:8})
const sampleBilinear=(a,width,depth,gx,gz)=>{
  if(gx<0||gz<0||gx>=width-1||gz>=depth-1)return 0
  const x=Math.floor(gx),z=Math.floor(gz),u=gx-x,v=gz-z,i=z*width+x
  return ((1-u)*a[i]+u*a[i+1])*(1-v)+((1-u)*a[i+width]+u*a[i+width+1])*v
}

const ridgeConvective=Object.freeze({...SURF,column:surfColumn})
export function ridgeWorldDomain(preset,flora,ocean,detail=false){
  return Object.freeze({...RIDGE_DOMAIN,id:RIDGE_DOMAIN.id+'/'+RIDGE_SURFACE+'/cloud-'+preset+'/flora-'+Number(flora)+'/fft-'+Number(ocean)+(detail?'/grove-detail-1':''),
    x:Object.freeze([-1810,1820]),y:Object.freeze([1,1800]),z:Object.freeze([-3600,380]),convective:ridgeConvective,
    environment:Object.freeze({...RIDGE_DOMAIN.environment,
      water:ocean?'Clearwater native three-cascade open-ocean FFT':'Cloudsurf optical reference sea',
      hydrology:'Original Ridge geometry and heights; shared open-ocean lighting, no shoreline solver'})})
}

// Repack every authored transformation once. No placement reseed, no
// procgen conifer fallback, no terrain-map substitutions. Unique identity
// is the complete float32 instance packet and source species.
export function ridgeForestPages(stands){
  const chunk=600,pages=new Map()
  for(const [species,plants] of Object.entries(stands)){
    const role=RIDGE_ROLES[species]
    if(!role)throw Error('Unknown authored Ridge plant role '+species)
    for(const {transform} of plants){
      if(transform.length!==12||transform.some(v=>!Number.isFinite(v))||transform[3]<=0)throw Error('Invalid Ridge crown instance')
      const [x,y,z,h]=transform,key=Math.floor(x/chunk)+','+Math.floor(z/chunk)
      if(!pages.has(key))pages.set(key,new Map())
      const page=pages.get(key)
      if(!page.has(role))page.set(role,{role,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],maxHeight:0,items:[]})
      const q=page.get(role),r=h*2.6
      q.items.push(transform);q.maxHeight=Math.max(q.maxHeight,h)
      for(let i=0;i<3;i++){
        const p=[x,y,z][i];q.lo[i]=Math.min(q.lo[i],p-r);q.hi[i]=Math.max(q.hi[i],p+r)
      }
    }
  }
  return [...pages.values()].map((page,id)=>({id,entries:[...page.values()].map(({items,...rest})=>{
    const records=new Float32Array(items.length*12)
    items.forEach((x,i)=>records.set(x,i*12))
    return {...rest,records,count:items.length}
  })}))
}
// Choose an existing over-land weather column, not a scripted tow or a
// second wind system. A tape still records an ordinary Ridge pilot state.
export function ridgeThermalStart(heightAt,domain){
  const seed=domain.environment.seed,landmark=[0,-580]
  const inside=(x,z)=>x>domain.x[0]+110&&x<domain.x[1]-110&&z>domain.z[0]+110&&z<domain.z[1]-110
  let best=null
  for(const c of surfCellsInBounds(domain.x,domain.z,seed)){
    const terrain=heightAt(c.x,c.z)
    if(c.peak<35||terrain<5||!inside(c.x,c.z))continue
    const yaw=Math.atan2(c.x-landmark[0],c.z-landmark[1])
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    const x=c.x+.48*c.radius*dx,z=c.z+.48*c.radius*dz,y=Math.max(920,terrain+320)
    if(y>=Math.min(SURF.fullThrough,domain.y[1]-220)||!inside(x,z)||!inside(x-dx*350,z-dz*350))continue
    const approach=heightAt(x,z)
    if(approach<3||y-approach<220||y-heightAt(x-dx*350,z-dz*350)<220)continue
    const open=surfColumn(x,z,seed)(y-approach,y)
    if(open<23)continue
    const score=c.peak-.004*Math.hypot(c.x-landmark[0],c.z-landmark[1])
    if(!best||score>best.score)best={score,start:{...domain.start,x,y,z,yaw,pitch:.52,bank:0,speed:40}}
  }
  if(!best)throw Error('No safe over-land Ridge thermal launch found for this weather seed')
  return best.start
}
export function ridgeBeachStart(heightAt,domain,grounded){
  const x=-70,z=-271,y=heightAt(x,z)
  if(!(y>0&&y<1.6))throw Error('Authored Ridge beach moved')
  return {...domain.start,x,z,y:y+(grounded?domain.environment.groundClearance:24),
    yaw:-.38,pitch:-.18,bank:0,speed:grounded?0:32}
}
export function ridgeGroundStart(heightAt,domain){
  let best=null
  for(let z=-127;z<=-12;z+=3)for(let x=-38;x<=30;x+=3){
    const y=heightAt(x,z)
    if(y<4||Math.max(Math.abs(heightAt(x+1,z)-y),Math.abs(heightAt(x-1,z)-y),
      Math.abs(heightAt(x,z+1)-y),Math.abs(heightAt(x,z-1)-y))>.19)continue
    const cost=Math.hypot(x,z+28)
    if(!best||cost<best.cost)best={x,z,y,cost}
  }
  if(!best)throw Error('Authored Ridge dry staging ground could not be found')
  return {...domain.start,x:best.x,y:best.y+domain.environment.groundClearance,z:best.z,yaw:.08,pitch:0,bank:0,speed:0}
}
export const ridgeTreeIdentity=(role,t)=>role+':'+Array.from(t).join(',')

export function ridgeGIRegion(grid){
  const {x,z,width,depth,metres,height,canopy,crowns}=grid
  if(!Number.isInteger(width)||!Number.isInteger(depth)||height.length!==width*depth||canopy.length!==height.length)
    throw Error('Malformed authored Ridge diffuse-light surface')
  const heightAt=(u,v)=>sampleBilinear(height,width,depth,(u-x)/metres,(v-z)/metres)
  return Object.freeze({
    seed:519,profile:RIDGE_SURFACE,heightAt,
    diffuseCrowns(west,south,span){
      const records=[]
      for(let i=0;i<(crowns?.length??0);i+=5){
        if(crowns[i]<west||crowns[i]>=west+span||crowns[i+2]<south||crowns[i+2]>=south+span)continue
        records.push({transform:crowns.subarray(i,i+4),role:crowns[i+4]===1?'cabbage':'coast'})
      }
      return records
    },
    normalAt(u,v){
      const X=heightAt(u-4,v)-heightAt(u+4,v),Y=8,Z=heightAt(u,v-4)-heightAt(u,v+4)
      const h=Math.hypot(X,Y,Z)
      return [X/h,Y/h,Z/h]
    },
    ecology(u,v,y,up){
      const trees=sat(sampleBilinear(canopy,width,depth,(u-x)/metres,(v-z)/metres))
      const rock=1-smooth(.53,.85,up),sand=(1-smooth(1,8,y))*smooth(.64,.93,up)
      const grass=smooth(.53,.91,up)*smooth(.5,7,y)*(1-.68*trees)
      return {trees,rock,sand,grass,shrubs:0,noFoliage:true}
    }
  })
}

export async function createRidgeRegion(land,{signal,progress=()=>{},yieldTask=cooperate,detail=false}={}){
  const heightAt=terrainHeight(land),grid={...GRID,height:new Float32Array(GRID.width*GRID.depth),canopy:new Float32Array(GRID.width*GRID.depth)}
  const {x,z,width,depth,metres,height,canopy}=grid
  for(let row=0;row<depth;row++){
    for(let col=0;col<width;col++)height[row*width+col]=heightAt(x+col*metres,z+row*metres)
    if(row%24===23){progress('Sampling author terrain for live diffuse light · '+(row+1)+'/'+depth);await yieldTask(signal)}
  }
  function stamp(stands){for(const plants of Object.values(stands))for(const {transform} of plants){
    const [wx,,wz,h]=transform,r=h*.73+6,s=(wx-x)/metres,t=(wz-z)/metres,k=Math.ceil(r/metres)
    for(let j=Math.max(0,Math.floor(t)-k);j<Math.min(depth,Math.floor(t)+k+2);j++)
      for(let i=Math.max(0,Math.floor(s)-k);i<Math.min(width,Math.floor(s)+k+2);i++){
        const a=1-smooth(.14,1,Math.hypot(i-s,j-t)*metres/r)
        canopy[j*width+i]=Math.min(1,canopy[j*width+i]+a*.67)
      }
  }
  }
  stamp(land.stands)
  const refined=detail?extendRidgeCanopy(land.stands,grid,heightAt):{stands:land.stands,growth:0}
  if(refined.growth){
    canopy.fill(0)
    stamp(refined.stands)
  }
  grid.crowns=new Float32Array(Object.entries(refined.stands).flatMap(([name,records])=>
    records.flatMap(({transform})=>[...transform.slice(0,4),Number(name==='ti')])))
  return Object.freeze({...ridgeGIRegion(grid),heightAt,worldAuthored:true,size:WORLD.size,x0:WORLD.x0,z0:WORLD.z0,
    pages:ridgeForestPages(refined.stands),ridgeGrid:grid,growth:refined.growth})
}
