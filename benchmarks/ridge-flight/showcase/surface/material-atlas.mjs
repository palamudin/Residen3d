// Original, compact material textures; no externally sourced rock, road or
// building assets. Colour stores sRGB; data stores linear normal XY,
// roughness and occlusion. All four roles repeat seamlessly in their tile.
export const SURFACE_TILE=128
export const SURFACE_ROLES=Object.freeze(['stratified slate','iron-weathered rock','wet bank sediment','coarse asphalt'])
const size=SURFACE_TILE*2,clip=x=>Math.max(0,Math.min(1,x)),byte=x=>Math.round(clip(x)*255)
const mix=(a,b,t)=>a+(b-a)*t
const q=x=>x*x*(3-2*x)
const fract=x=>x-Math.floor(x)
function grain(i,j,seed){
  let v=Math.imul(i,1597334677)^Math.imul(j,3812015801)^Math.imul(seed,1367130551)
  v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b)
  return ((v^(v>>>16))>>>0)/4294967296
}
function value(u,v,n,seed){
  const a=fract(u)*n,b=fract(v)*n,i=Math.floor(a),j=Math.floor(b),x=q(fract(a)),y=q(fract(b))
  const g=(s,t)=>grain(s%n,t%n,seed)
  return mix(mix(g(i,j),g(i+1,j),x),mix(g(i,j+1),g(i+1,j+1),x),y)
}
function height(role,u,v,seed){
  const coarse=value(u,v,8,seed^467),chips=value(u,v,27,seed^663),fine=value(u,v,63,seed^913)
  if(role===0)return .64*Math.abs(Math.sin(Math.PI*2*(3*u+11*v+coarse*.31)))**4+fine*.29
  if(role===1)return .47*Math.sin(Math.PI*2*(5*u+8*v+coarse*.57))**2+chips*.38+fine*.15
  if(role===2)return .32*coarse+.36*chips+.32*fine
  return .12*coarse+.46*chips+.42*fine
}
const colours=[
  [[.25,.29,.30],[.57,.58,.53],.90],
  [[.29,.25,.23],[.64,.55,.44],.87],
  [[.30,.245,.18],[.61,.53,.405],.72],
  [[.195,.20,.205],[.41,.405,.385],.91]
]
export function makeSurfaceAtlas(seed,rocks=null){
  const colour=new Uint8Array(size*size*4),material=new Uint8Array(colour.length),step=1/SURFACE_TILE
  // Matter packs two contiguous half-atlases. Leave the bank and road
  // generation and their UVs unchanged, including the world seed.
  if(rocks!==null){
    const half=colour.length/2
    if(!(rocks instanceof Uint8Array)||rocks.length!==2*half)throw Error('Invalid Matter rock atlas')
    colour.set(rocks.subarray(0,half))
    material.set(rocks.subarray(half))
  }
  for(let role=rocks?2:0;role<4;role++)for(let y=0;y<SURFACE_TILE;y++)for(let x=0;x<SURFACE_TILE;x++){
    const u=(x+.5)*step,v=(y+.5)*step,rng=seed^(role+1),base=height(role,u,v,rng)
    const h=height(role,u+step,v,rng)-height(role,u-step,v,rng)
    const k=height(role,u,v+step,rng)-height(role,u,v-step,rng)
    const [lo,hi,rough]=colours[role],here=((y+Math.floor(role/2)*SURFACE_TILE)*size+x+(role%2)*SURFACE_TILE)*4
    const shade=clip(base*.60+value(u,v,16,rng^58)*.29+value(u,v,5,rng^29)*.11)
    for(let j=0;j<3;j++)colour[here+j]=byte(mix(lo[j],hi[j],shade))
    colour[here+3]=255
    material[here]=byte(.5-h*.43);material[here+1]=byte(.5-k*.43)
    material[here+2]=byte(rough+(shade-.5)*.15)
    material[here+3]=byte(.785+.215*shade)
  }
  return {size,colour,material}
}
