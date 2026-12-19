import {WORLD,hash2,value,smooth} from './region.mjs'

// The terrain's ecology masks drive a separate sampleable planting layer.
// Candidates use global lattice coordinates; tiles, LOD changes and B/A route
// traversal order cannot move, multiply, or reseed an existing plant.
export const PLOT=125
export const FLORA_PROFILE='nz-coastal-range/1'
export const KINDS=Object.freeze({
  coast:'Pōhutukawa',cabbage:'Cabbage Tree',scrub:'Mānuka',
  lowerForest:'Rimu',wetForest:'Kauri',uplandForest:'Silver Beech',ridgeForest:'Tōtara',
  meadowFlower:'Oxeye Daisy',alpineFlower:'Alpine Aster'
})
const salt={tree:613,shrub:197,flower:333}
const next=(i,j,key,seed)=>hash2(i,j,seed^key)
const weights=(types,p)=>types.find(([,stop])=>p<stop)?.[0]??types.at(-1)[0]
export const plotAt=(x,z)=>[Math.floor((x-WORLD.x0)/PLOT),Math.floor((z-WORLD.z0)/PLOT)]
function species(kind,h,moist,base,p){
  if(kind==='shrub')return 'scrub'
  if(kind==='flower')return h>645?'alpineFlower':'meadowFlower'
  if(h<95)return weights([['coast',.69],['cabbage',.9],['scrub',1]],p)
  if(h<425)return moist>.63?weights([['wetForest',.23],['lowerForest',.7],['ridgeForest',1]],p):
    weights([['lowerForest',.35],['ridgeForest',.61],['cabbage',.74],['scrub',1]],p)
  return weights([['uplandForest',h>690?.83:.66],['ridgeForest',.93],['scrub',1]],p)
}
function dimensions(kind,id,r,e){
  if(kind==='flower')return [.10+.48*r,.73+.66*r]
  if(kind==='shrub')return [.53+2.85*r**1.29,.69+.58*r]
  if(id==='scrub')return [2.3+4.7*r,.73+.44*r]
  if(id==='cabbage')return [4.1+6.3*r,.91+.16*r]
  if(id==='coast')return [4.6+10*r,.78+.51*r]
  if(id==='uplandForest')return [3.4+14.6*r**.84,.78+.44*r]
  return [5.5+24.3*r**1.45*e.moisture,.84+.44*r]
}
export function plantPlot(region,east,north,kind='tree'){
  const side=WORLD.size/PLOT
  if(![east,north].every(n=>Number.isInteger(n)&&n>=0&&n<side)||!Object.hasOwn(salt,kind))throw Error('Invalid planting plot')
  const step={tree:8.6,shrub:3.8,flower:2.05}[kind],seed=region.seed^salt[kind]
  const x0=WORLD.x0+east*PLOT,z0=WORLD.z0+north*PLOT,data=[]
  for(let j=Math.floor(z0/step);j<=Math.ceil((z0+PLOT)/step);j++){
    for(let i=Math.floor(x0/step);i<=Math.ceil((x0+PLOT)/step);i++){
      const x=(i+.055+.89*next(i,j,581,seed))*step
      const z=(j+.055+.89*next(i,j,252,seed))*step
      if(x<x0||x>=x0+PLOT||z<z0||z>=z0+PLOT)continue
      const y=region.heightAt(x,z)
      if(y<1.9||y>1270)continue
      const up=region.normalAt(x,z)[1],e=region.ecology(x,z,y,up),choice=next(i,j,675,seed)
      if(e.noFoliage)continue
      const cohort=value(x*.0062,z*.0062,seed^3127)
      let fit=kind==='tree'?
        Math.max(e.trees*.94, e.sand*.13*smooth(2.2,16,y)*smooth(.65,.82,cohort)) :
        kind==='shrub'?e.shrubs*.72*(.42+.58*smooth(.25,.66,cohort)) :
          e.flowers*.88*smooth(.38,.74,cohort)
      if(region.profile==='rich'){
        const patches=smooth(.28,.66,cohort),held=smooth(.68,.94,up)*(1-smooth(720,1030,y))
        const mult=kind==='tree'?1+.75*patches*held:kind==='shrub'?1+.60*patches*held:1+.32*patches
        fit=Math.min(.96,fit*mult)
      }
      if(choice>=fit)continue
      const role=species(kind,y,e.moisture,e, next(i,j,255,seed))
      const r=next(i,j,391,seed),angle=next(i,j,854,seed)*Math.PI*2
      const [h,width]=dimensions(kind,role,r,e)
      // The upstream forest ABI is exact for type x/y/z/height, yaw cosine
      // and sine, spread/shade, then lean/aspect/twist/drift. LOD only changes
      // geometry; it never changes place, age, orientation or identity.
      const transform=new Float32Array([x,y-h*.025,z,h,Math.cos(angle),Math.sin(angle),width,
        .86+.39*r,.06+.15*next(i,j,57,seed),.8+.4*next(i,j,135,seed),.07+.18*r,r-.5])
      data.push({id:kind+':'+i+','+j,kind,role,source:KINDS[role],transform,
        ground:y,biome:e.biome,moisture:e.moisture})
    }
  }
  return data
}
export function grassCoverage(region,x,z){
  // Geometry subdivision and renderer budgets may thin distance sampling,
  // not this terrain mask. Continuous ground cover precedes accent pockets.
  const y=region.heightAt(x,z)
  if(y<1.1)return 0
  const e=region.ecology(x,z,y),spots=value(x*.074,z*.074,region.seed^671)
  if(e.noFoliage)return 0
  const open=.44+.56*smooth(.14,.64,e.grass)
  return Math.max(0,e.grass*(open+.13*(spots-.5)))
}
