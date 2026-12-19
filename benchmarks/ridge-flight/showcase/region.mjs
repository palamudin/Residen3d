import {createLatticeCache} from './surface/lattice-cache.mjs'
import {buildWatershed} from './surface/watershed.mjs'
import {buildRockRelief} from './surface/rock-relief.mjs'
// Original Residen3d showcase terrain. No private game or external assets.
// All addresses, climate and noise are in absolute metres. Camera-relative
// coordinates are a rendering detail, never part of a seed or physics query.
export const WORLD=Object.freeze({
  id:'resident-coastal-range/1',seed:0x5a7d09,x0:-10000,x1:10000,z0:-10000,z1:10000,size:20000,
  cell:500,side:40,areaKm2:400,sea:0,floor:-180,ceiling:3000
})
export const LODS=Object.freeze([64,32,16,8,4])
export const BIOMES=Object.freeze(['water','dune','meadow','woodland','upland','alpine'])
export const sat=x=>Math.max(0,Math.min(1,x))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const q5=x=>x*x*x*(x*(x*6-15)+10)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const validSeed=s=>Number.isInteger(s)&&s>=0&&s<=0x7fffffff
export function hash2(x,z,seed=WORLD.seed){
  let h=Math.imul(x^0x3ab16275,0x8da6b343)^Math.imul(z^0x97cd9a21,0xd8163841)^seed
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}
export function value(x,z,seed=WORLD.seed){
  const i=Math.floor(x),j=Math.floor(z),u=q5(x-i),v=q5(z-j)
  return mix(mix(hash2(i,j,seed),hash2(i+1,j,seed),u),mix(hash2(i,j+1,seed),hash2(i+1,j+1,seed),u),v)
}
export const SURFACE_PROFILES=Object.freeze({original:'coastal-range/1',watershed:'coastal-watershed/1',rocky:'coastal-rocky/1',rich:'coastal-rocky-rich/1'})
export function createRegion(seed=WORLD.seed,profile='original',{cacheHeights=true}={}){
  if(!Object.hasOwn(SURFACE_PROFILES,profile))throw Error('Unsupported terrain surface profile')
  if(!validSeed(seed))throw Error('World seed must be a nonnegative 31-bit integer')
  const n=(x,z,k,offset=0)=>value(x*k,z*k,seed^offset)
  const inside=(x,z)=>x>=WORLD.x0&&z>=WORLD.z0&&x<=WORLD.x1&&z<=WORLD.z1
  const shoreZ=x=>-1600+1080*Math.sin((x+850)/3400)+460*Math.sin((x-510)/1370)+710*(n(x,0,.00027,921)-.5)
  function originalGround(x,z){
    const inland=z-shoreZ(x)
    const sandy=n(x,z,.00092,937)
    const terrace=(n(x,z,.0012,103)-.5)*16+(n(x,z,.0051,601)-.5)*2.1
    if(inland<0){
      // Continue smoothly from the tideline into the continental shelf.
      return Math.max(WORLD.floor,inland*(.018+.033*sandy)+terrace*.09*Math.min(1,-inland/450))
    }
    const width=1+160*sandy
    const crest=clamp(inland/width,0,1)
    const foothills=smooth(40,3100,inland)
    const range=smooth(340,6790,inland)
    const warp=(n(x,z,.00044,211)-.5)*1180
    const warpZ=(n(z,x,.00048,733)-.5)*610
    const ridge=2*n(x+warp,z+warpZ,.00039,777)-1
    const cusp=.037
    const fold=1-(profile==='original'?Math.abs(ridge):
      (Math.hypot(ridge,cusp)-cusp)/(Math.hypot(1,cusp)-cusp))
    const valleyCenter=-1300+1250*Math.sin((z+620)/3100)+260*Math.sin(z/990)
    const valleyWidth=310+130*smooth(200,6300,inland)
    const valley=1-.81*Math.exp(-(((x-valleyCenter)/valleyWidth)**2))
    const hinterland=155+980*fold**3.5+395*n(x,z,.00022,111)
    return inland*.022+crest*(6.2+terrace*.23)+foothills*(22+terrace)+
      valley*range*hinterland+range*(29*(n(x,z,.0027,53)-.5)+7*(n(x,z,.012,83)-.5))
  }
  const watershed=profile!=='original'?buildWatershed({base:originalGround,shoreZ,seed}):null
  const rich=profile==='rich'
  const rock=profile==='rocky'||rich?buildRockRelief({base:originalGround,watershed,seed,detail:rich}):null
  const id=watershed?'resident-'+SURFACE_PROFILES[profile]:WORLD.id
  // The bed, water level and transport masks stay separate. The top
  // contact/render surface is flattened only at genuine standing/flowing
  // source water texels. The open sea is still the original FFT interface.
  function surfaceAt(x,z){
    const field=watershed?.sample(x,z)??{height:originalGround(x,z),water:null,waterDepth:0,drainage:null,sediment:0,road:0,parcel:0,roadId:null,padId:null}
    if(rock){const delta=rock.modify(x,z,field);if(delta)field.height+=delta}
    return field
  }
  function ground(x,z){
    if(!watershed)return originalGround(x,z)
    const s=surfaceAt(x,z)
    return s.water===null?s.height:Math.max(s.height,s.water)
  }
  function bedGround(x,z){return watershed?surfaceAt(x,z).height:originalGround(x,z)}
  // A macro heightfield is authoritative at the finest tessellation spacing.
  // The same diagonal in cell indices and this lookup makes close terrain
  // collision sample the actual rendered triangle, not a different surface.
  const step=WORLD.cell/LODS[0]
  const lattice=sample=>cacheHeights?createLatticeCache(sample,{originX:WORLD.x0,originZ:WORLD.z0,step}):
    (x,z)=>Math.fround(sample(WORLD.x0+x*step,WORLD.z0+z*step))
  const latticeHeight=lattice(ground),latticeBed=watershed?lattice(bedGround):latticeHeight
  function surfaceTriangle(sample,x,z){
    if(!inside(x,z))return WORLD.floor
    const ix=Math.floor((x-WORLD.x0)/step),iz=Math.floor((z-WORLD.z0)/step)
    const a=WORLD.x0+ix*step,b=WORLD.z0+iz*step,u=(x-a)/step,v=(z-b)/step
    const h00=sample(ix,iz),h11=sample(ix+1,iz+1)
    if(u>=v){const h10=sample(ix+1,iz);return h00*(1-u)+h10*(u-v)+h11*v}
    const h01=sample(ix,iz+1);return h00*(1-v)+h01*(v-u)+h11*u
  }
  const heightAt=(x,z)=>surfaceTriangle(latticeHeight,x,z),bedHeightAt=(x,z)=>surfaceTriangle(latticeBed,x,z)
  function normalAt(x,z){
    const m=4
    const sx=ground(x-m,z)-ground(x+m,z),sz=ground(x,z-m)-ground(x,z+m)
    const len=Math.hypot(sx,sz,m*2)
    return [sx/len,m*2/len,sz/len]
  }
  function ecology(x,z,y=heightAt(x,z),up=normalAt(x,z)[1],feature=watershed?surfaceAt(x,z):null){
    const inland=z-shoreZ(x)
    const warm=1-smooth(360,1370,y)
    const drainage=n(x,z,.00078,771)
    const moisture=sat(.19+.39*drainage+.21*n(x,z,.00019,74)+.25*warm-.23*(1-up))
    const mineral=smooth(.91,.6,up)+smooth(925,1310,y)
    const sand=(1-smooth(6,37,y))*smooth(.61,.94,up)
    const patches=n(x,z,.0034,39)*.64+n(x,z,.0107,339)*.27+n(x,z,.031,311)*.09
    const cluster=smooth(.25,.69,patches+.15*(moisture-.5))
    const treePotential=sat(smooth(14,75,y)*(1-smooth(730,1130,y))*smooth(.69,.96,up)*smooth(.51,.68,moisture)*cluster)
    const noFoliage=feature?feature.waterDepth>.012||feature.road>.15||feature.parcel>.12:false
    const excluded=noFoliage?1:feature?Math.max(feature.road,feature.parcel*.92,smooth(0,.16,feature.waterDepth)):0
    const trees=treePotential*(1-excluded)
    const grass=(1-excluded)*sat(smooth(2,20,y)*warm*smooth(.68,.965,up)*(1-.63*trees)*(.49+.51*cluster))
    const flowers=sat(grass*(1-trees)*smooth(.59,.73,patches+.08*moisture))
    const shrubs=(1-excluded)*sat(smooth(4,35,y)*warm*smooth(.64,.92,up)*(1-.7*trees)*smooth(.44,.76,patches)*(.52+.48*moisture))
    const biome=y<.35||feature?.waterDepth>.035?'water':sand>.5?'dune':y>=1050?'alpine':y>=610?'upland':trees>.26?'woodland':'meadow'
    return {biome,moisture,sand,rock:sat(mineral),grass,trees,flowers,shrubs,warm,inland,noFoliage}
  }
  return Object.freeze({...WORLD,id,profile,seed,inside,shoreZ,ground,heightAt,bedHeightAt,surfaceAt,normalAt,ecology,sharedTerrainSample:true,watershed,rock})
}
