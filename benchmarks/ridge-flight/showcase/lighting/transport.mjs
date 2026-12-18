import {mix,smooth,WORLD} from '../region.mjs'
import {plantPlot,plotAt,PLOT} from '../planting.mjs'

export const LIGHT_GRID=Object.freeze({
  id:'terrain-radiosity-2-bounce/1',side:64,spacing:8,span:512,snap:64,maxLinks:24,edge:48
})
export const GI_SKY=Object.freeze([.43,.51,.63])
export const GI_SUN=Object.freeze([1.18,1.073,.895])
export const GI_AXIS=Object.freeze([.4901070914,.4540400656,-.7440716752])
const length=Math.hypot
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const normal=a=>{const n=length(...a);if(n<.000001)return [0,1,0];return a.map(x=>x/n)}
const above=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
const skyDirs=Array.from({length:8},(_,k)=>[Math.cos(k*Math.PI/4),Math.sin(k*Math.PI/4)])
const rings=[1,2,4,8]
const offsets=rings.flatMap(r=>skyDirs.map(([a,b])=>[Math.round(a*r),Math.round(b*r)]))
export const lightOrigin=(x,z)=>[LIGHT_GRID.snap*Math.round(x/LIGHT_GRID.snap)-LIGHT_GRID.span/2,LIGHT_GRID.snap*Math.round(z/LIGHT_GRID.snap)-LIGHT_GRID.span/2]

export function formFactor(receiver,donor,visible=()=>true){
  const d=donor.p.map((x,i)=>x-receiver.p[i]),metres=length(...d)
  if(metres<.001)return 0
  const dir=d.map(x=>x/metres)
  const cosIn=dot(receiver.n,dir),cosOut=-dot(donor.n,dir)
  if(cosIn<=0||cosOut<=0||!visible(receiver.p,donor.p))return 0
  // Differential, distance-bounded Lambertian patch transfer.
  // Keep near large facets energy stable, row normalization is applied below.
  return cosIn*cosOut*donor.area/Math.PI/(metres*metres+.38*donor.area)
}
export function buildLinks(receivers,ids,maxLinks,visible=()=>true){
  const n=receivers.length,index=new Uint32Array(n*maxLinks),weight=new Float32Array(n*maxLinks)
  for(let i=0;i<n;i++){
    const here=receivers[i]
    const src=ids(i).filter(j=>Number.isInteger(j)&&j>=0&&j<n&&j!==i)
    const order=[...new Set(src)].map(j=>[j,formFactor(here,receivers[j],visible)])
      .filter(pair=>pair[1]>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,maxLinks)
    const t=order.reduce((sum,[,w])=>sum+w,0),cap=t>.82?.82/t:1
    for(let k=0;k<order.length;k++){
      const j=i*maxLinks+k
      index[j]=order[k][0];weight[j]=order[k][1]*cap
    }
  }
  return {index,weight,maxLinks}
}

function diffuseProxy(e){
  // Low-frequency donor reflectance. The receiver's detailed texture,
  // normals and roughness stay in its original material shader.
  const grass=[.16,.23,.074],woods=[.075,.123,.035],soil=[.20,.143,.096],sand=[.33,.255,.154],rock=[.215,.222,.201]
  return grass.map((x,k)=>mix(mix(mix(x,woods[k],e.trees),mix(soil[k],sand[k],e.sand),1-Math.min(1,e.grass+e.trees)),rock[k],e.rock*.58))
}
function terrainHeightField(region,x,z,s,side){
  const a=new Float32Array(side**2)
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)a[j*side+i]=region.heightAt(x+(i+.5)*s,z+(j+.5)*s)
  return (px,pz)=>{
    const i=(px-x)/s-.5,j=(pz-z)/s-.5,ix=Math.floor(i),jz=Math.floor(j)
    if(ix<0||jz<0||ix+1>=side||jz+1>=side)return region.heightAt(px,pz)
    const k=ix+jz*side
    return mix(mix(a[k],a[k+1],i-ix),mix(a[k+side],a[k+side+1],i-ix),j-jz)
  }
}
export function buildTerrainTransport(region,origin,{side=LIGHT_GRID.side,spacing=LIGHT_GRID.spacing,maxLinks=LIGHT_GRID.maxLinks,flora=false}={}){
  const [west,south]=origin
  if(![west,south,side,spacing,maxLinks].every(Number.isFinite)||!Number.isInteger(side)||side<3||
    !Number.isInteger(maxLinks)||maxLinks<1||maxLinks>LIGHT_GRID.maxLinks||spacing<=0)throw Error('Invalid irradiance page')
  const height=terrainHeightField(region,west,south,spacing,side)
  const patches=Array.from({length:side**2},(_,id)=>{
    const i=id%side,j=Math.floor(id/side),x=west+(i+.5)*spacing,z=south+(j+.5)*spacing
    const y=region.heightAt(x,z),n=normal(region.normalAt(x,z)),e=region.ecology(x,z,y,n[1])
    let sun=1
    for(let k=1;k<=12;k++){
      const t=3.6*1.58**k
      if(height(x+GI_AXIS[0]*t,z+GI_AXIS[2]*t)>y+.32+GI_AXIS[1]*t){sun=0;break}
    }
    let visibility=0
    for(const [a,b] of skyDirs){
      let opening=0
      for(const range of [8,25,60,150]){
        opening=Math.max(opening,(height(x+a*range,z+b*range)-y-.26)/range)
      }
      visibility+=1-smooth(.08,1.2,opening)
    }
    const albedo=y<1?[.025,.07,.082]:diffuseProxy(e)
    return {p:[x,y,z],n,area:spacing**2/Math.max(.34,n[1]),sky:visibility/8,sun,albedo,emission:[0,0,0]}
  })
  function visible(a,b){
    for(const fraction of [.19,.39,.61,.81]){
      const p=above(a,b,fraction)
      if(p[1]+.35<height(p[0],p[2]))return false
    }
    return true
  }
  const base=patches.length,donors=new Map(),footprint=new Map()
  const bucket=(x,z)=>z*side+x
  if(flora){
    const [a,b]=plotAt(west,south),[e,f]=plotAt(west+side*spacing,south+side*spacing)
    const maxPlot=WORLD.size/PLOT-1
    const plants=region.diffuseCrowns?.(west,south,side*spacing)??(()=>{
      const out=[]
      for(let k=Math.max(0,b);k<=Math.min(maxPlot,f);k++)for(let m=Math.max(0,a);m<=Math.min(maxPlot,e);m++)
        for(const tree of plantPlot(region,m,k))out.push(tree)
      return out
    })()
    for(const tree of plants){
        const [x,y,z,h]=tree.transform
        const i=Math.floor((x-west)/spacing),j=Math.floor((z-south)/spacing)
        if(i<0||j<0||i>=side||j>=side)continue
        const key=bucket(i,j)
        if(!donors.has(key))donors.set(key,[])
        const group=donors.get(key),scale=h*.17
        const nz=tree.role==='cabbage'?.74:1
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const p=[x+scale*dx,y+h*.71,z+scale*dz],n=normal([dx,.14,dz])
          // Transport contributors are stable diffuse crown patches anchored
          // to real plants, not fictional point lights or screen proxies.
          patches.push({p,n,area:h*h*.049*nz,sky:.76,sun:patches[key].sun,
            albedo:tree.role==='cabbage'?[.13,.19,.064]:[.077,.151,.052],emission:[0,0,0]})
          const id=patches.length-1
          group.push(id);footprint.set(id,[i,j])
        }
    }
  }
  const close=[-2,-1,0,1,2]
  const l=buildLinks(patches,i=>{
    const [i0,j0]=footprint.get(i)??[i%side,Math.floor(i/side)]
    const candidates=[]
    for(const [dx,dz] of offsets){
      const x=i0+dx,z=j0+dz
      if(x>=0&&x<side&&z>=0&&z<side)candidates.push(bucket(x,z))
    }
    if(i>=base)candidates.push(bucket(i0,j0))
    if(flora)for(const dx of close)for(const dz of close){
      const x=i0+dx,z=j0+dz
      if(x<0||x>=side||z<0||z>=side)continue
      candidates.push(...(donors.get(bucket(x,z))??[]))
    }
    return candidates
  },maxLinks,visible)
  const site=new Float32Array(patches.length*12)
  for(const [i,p] of patches.entries())site.set([...p.p,p.sky,...p.n,p.sun,...p.albedo,0],i*12)
  const links=new Uint32Array(l.index.length*2),floats=new Float32Array(links.buffer)
  for(let i=0;i<l.index.length;i++){links[i*2]=l.index[i];floats[i*2+1]=l.weight[i]}
  return {origin,side,spacing,span:side*spacing,count:patches.length,base,patches,site,links,index:l.index,weight:l.weight,maxLinks}
}
export function radianceSolution(patches,l,{sun=GI_SUN,sky=GI_SKY,axis=GI_AXIS,cloud=()=>1}={}){
  const initial=patches.map((p,i)=>{
    const d=Math.max(0,dot(p.n,axis))*(p.sun??1)*cloud(i,p)
    return p.albedo.map((a,k)=>a*(sun[k]*d+sky[k]*(p.sky??1))+(p.emission?.[k]??0))
  })
  function gather(old){
    return patches.map((_,i)=>{
      const q=[0,0,0]
      for(let k=0;k<l.maxLinks;k++){
        const j=i*l.maxLinks+k,from=old[l.index[j]]
        for(let h=0;h<q.length;h++)q[h]+=from[h]*l.weight[j]
      }
      return q
    })
  }
  const bounce1=gather(initial)
  const bounce2=gather(bounce1.map((rgb,i)=>rgb.map((x,k)=>x*patches[i].albedo[k])))
  return {initial,bounce1,bounce2,indirect:bounce1.map((a,i)=>a.map((x,k)=>x+bounce2[i][k]))}
}
