import {hash2} from './region.mjs'

// Fill short gaps beside author-grown groves. Keep original transforms
// and home sites; all new shrubs/trees are small, deterministic satellites.
export function extendRidgeCanopy(stands,{x,z,width,depth,metres},heightAt){
  const extra={manuka:[],pohutukawa:[],ti:[]}
  const near=new Map(),size=12,ix=p=>Math.floor(p/size),key=(i,j)=>i+','+j
  function place(px,pz,h){
    const q=key(ix(px),ix(pz))
    if(!near.has(q))near.set(q,[])
    near.get(q).push([px,pz,h])
  }
  function clear(px,pz){
    for(let j=ix(pz)-1;j<=ix(pz)+1;j++)for(let i=ix(px)-1;i<=ix(px)+1;i++){
      for(const [a,b,h] of near.get(key(i,j))??[]){
        const gap=3.5+Math.min(6,h*.29)
        if((px-a)**2+(pz-b)**2<gap*gap)return false
      }
    }
    return true
  }
  for(const trees of Object.values(stands))for(const {transform:[x0,,z0,h]} of trees)place(x0,z0,h)
  for(const kind of ['manuka','pohutukawa','ti'])for(const {transform:[bx,,bz,h]} of stands[kind]??[]){
    if(Math.hypot(bx,bz+28)<85)continue
    const ground=heightAt(bx,bz),i=Math.round(bx*16),j=Math.round(bz*16)
    if(ground<9||h<2)continue
    let count=0
    for(let k=0;k<5&&count<2;k++){
      const angle=hash2(i,j,511+k*43)*Math.PI*2
      const radius=8+Math.min(6,h*.24)+16*hash2(i,j,812+k*17)
      const px=bx+Math.cos(angle)*radius,pz=bz+Math.sin(angle)*radius
      if(px<x||px>x+metres*(width-1)||pz<z||pz>z+metres*(depth-1)||!clear(px,pz))continue
      const y=heightAt(px,pz)
      if(y<11||y>330||Math.abs(y-ground)>9)continue
      const slope=Math.hypot(heightAt(px+4,pz)-heightAt(px-4,pz),heightAt(px,pz+4)-heightAt(px,pz-4))/8
      if(slope<.095||slope>.59)continue
      const r=hash2(i,j,109+k*97)
      if(r>.71)continue
      const species=kind==='pohutukawa'&&r>.52?'pohutukawa':kind==='ti'&&r>.55?'ti':'manuka'
      const young=(species==='manuka'?1.8:3.1)+(species==='pohutukawa'?2.7:2.0)*r,a=hash2(i,j,318+k*13)*2*Math.PI
      place(px,pz,young)
      extra[species].push({transform:new Float32Array([px,y-young*.025,pz,young,Math.cos(a),Math.sin(a),.75+r*.29,.92+.24*r,
        .04+.08*r,.92+.23*r,.10+.11*r,r-.5])})
      count++
    }
  }
  const growth=Object.values(extra).reduce((n,s)=>n+s.length,0)
  return {growth,stands:{...stands,...Object.fromEntries(Object.entries(extra).map(([name,trees])=>[name,[...(stands[name]??[]),...trees]]))}}
}
