// Independent CPU fixture, not runtime math and not a raster reference.
import {CLOUD,cloudRatio,smooth,saturate,lerp} from './cloud-field.mjs'
const base=CLOUD.min/1000
export function remapLowerDeck(h,weather,flatness){
  if(h<=base||h>=2.02)return [h,1]
  const shift=(smooth(.30,.69,weather)-.5)*.115*(.47+.78*flatness)
  const rise=saturate((h-base)/.235),fade=saturate((h-1.43)/.59)
  const a=smooth(0,1,rise),b=1-smooth(0,1,fade)
  const derivative=6*rise*(1-rise)/.235*b-a*6*fade*(1-fade)/.59
  return [h-shift*a*b,1-shift*derivative]
}
const wrap=(i,n)=>(i%n+n)%n
function sample(data,n,x,y,z,c){
  const u=x*n-.5,v=y*n-.5,w=z===null?0:z*n-.5
  const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w),a=u-i,b=v-j,d=w-k
  const t=(s,t,l)=>data[(((z===null?0:wrap(l,n))*n+wrap(t,n))*n+wrap(s,n))*4+c]/255
  return lerp(lerp(lerp(t(i,j,k),t(i+1,j,k),a),lerp(t(i,j+1,k),t(i+1,j+1,k),a),b),
    lerp(lerp(t(i,j,k+1),t(i+1,j,k+1),a),lerp(t(i,j+1,k+1),t(i+1,j+1,k+1),a),b),d)
}
export function opticalDensity(t,x,y,z,preset,{baseline=false,coarse=0,detail=.85,fold=false}={}){
  // Independently evaluate the accepted laboratory RIGHT formula at LOD0.
  const {cover:baseCover,flatness}=cloudRatio(preset,baseline)
  const field=(u,v,i)=>sample(t.weather,t.weatherSize,u,v,null,i)
  const profile=(h,base,peak,top,low)=>h<=base||h>=top?1:lerp(low,1,1-smooth(base,peak,h)+saturate((h-peak)/(top-peak))**1.33)
  const raw=(a,b)=>{
    const u=a/32,v=b/32,ox=.361,oy=.217
    const m=Array.from({length:4},(_,i)=>field(u+ox,v+oy,i))
    const n=Array.from({length:4},(_,i)=>field(2*u-ox+.034*m[2],2*v-oy+.034*m[3],i))
    const q=Array.from({length:2},(_,i)=>field(5*u+ox+.042*n[0],5*v+oy+.042*n[1],1-i))
    return q.map((w,i)=>saturate(.5+1.30*(.61*m[i]+.31*n[2+i]+.08*w-.5)))
  }
  const cover=baseCover+(preset===1&&!baseline?lerp(-.19,.06,smooth(.35,.57,.1*field(x/26+.071,z/26+.685,0)+.9*field(x/26+.071,z/26+.685,1))):0)
  const [low,jacobian]=fold&&y>base&&y<2.02
    ? remapLowerDeck(y,.68*field(x/5.7+.13,z/5.7+.58,2)+.32*field(x/5.7+.13,z/5.7+.58,3),flatness)
    : [y,1]
  const p=[profile(low,base,1.44,3.48-1.42*flatness,.42),profile(y,3.54,3.80,4.78,.44)]
  const w=raw(x,z),shape=[.50-cover,.66-cover*.88].map((b,i)=>smooth(-.18,.18,w[i]-p[i]-b)*(1-smooth(.97,1,p[i])))
  if(Math.max(...shape)<.075*1.40)return 0
  const [dx,dy]=[0,1].map(i=>field(x*.125+.10,low*.125+.10,i)-.5)
  const [ex,ez]=[2,3].map(i=>field(x*.15625+.37,z*.15625+.37,i)-.5)
  const v=[x+(dx+ex)*.7071*.22,low+dy*.22,z+ez*.22]
  const volume=(scale,coords,lod,i)=>{
    const low=Math.floor(lod),mip=t.volume[low],high=t.volume[Math.min(t.volume.length-1,low+1)]
    const c=coords.map(x=>x*scale)
    return lerp(sample(mip.data,mip.size,...c,i),sample(high.data,high.size,...c,i),lod-low)
  }
  const bill=[0,1].map(i=>volume(.28125,v,Math.min(t.volume.length-1,coarse),i))
  const fine=[0,1].map(i=>volume(1.09375,[v[2],v[0],v[1]],Math.min(t.volume.length-1,detail),i))
  const edge=Math.max(.075,Math.min(.96,.48+(.5-bill[0])*1.13+(.5-bill[1])*.53+(.5-fine[0])*.34+(.5-fine[1])*.24))*1.40
  const g=.31*(.97-flatness*.12)
  return Math.max(jacobian*smooth(edge,edge+g,shape[0]),.53*smooth(edge,edge+g,shape[1]))
}
