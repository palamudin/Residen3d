import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {CLOUD,CLOUD_PRESETS,cloudTextures,cloudRatio,smooth,saturate,lerp,cloudSlab,cloudSun} from './cloud-field.mjs'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const wrap=(i,n)=>(i%n+n)%n
function sample(data,n,x,y,z,c){
  const u=x*n-.5,v=y*n-.5,w=z===null?0:z*n-.5
  const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w),a=u-i,b=v-j,d=w-k
  const t=(s,t,l)=>data[(((z===null?0:wrap(l,n))*n+wrap(t,n))*n+wrap(s,n))*4+c]/255
  return lerp(lerp(lerp(t(i,j,k),t(i+1,j,k),a),lerp(t(i,j+1,k),t(i+1,j+1,k),a),b),
    lerp(lerp(t(i,j,k+1),t(i+1,j,k+1),a),lerp(t(i,j+1,k+1),t(i+1,j+1,k+1),a),b),d)
}
function opticalDensity(t,x,y,z,preset){
  // Independently evaluate the accepted laboratory RIGHT formula at LOD0.
  const {cover,flatness}=cloudRatio(preset)
  const field=(u,v,i)=>sample(t.weather,t.weatherSize,u,v,null,i)
  const profile=(h,base,peak,top,low)=>h<=base||h>=top?1:lerp(low,1,1-smooth(base,peak,h)+saturate((h-peak)/(top-peak))**1.33)
  const raw=(a,b)=>{
    const u=a/32,v=b/32,ox=.361,oy=.217
    const m=Array.from({length:4},(_,i)=>field(u+ox,v+oy,i))
    const n=Array.from({length:4},(_,i)=>field(2*u-ox+.034*m[2],2*v-oy+.034*m[3],i))
    const q=Array.from({length:2},(_,i)=>field(5*u+ox+.042*n[0],5*v+oy+.042*n[1],1-i))
    return q.map((w,i)=>saturate(.5+1.30*(.61*m[i]+.31*n[2+i]+.08*w-.5)))
  }
  const p=[profile(y,1.08,1.44,3.48-1.42*flatness,.42),profile(y,3.54,3.80,4.78,.44)]
  const w=raw(x,z),shape=[.50-cover,.66-cover*.88].map((b,i)=>smooth(-.18,.18,w[i]-p[i]-b)*(1-smooth(.97,1,p[i])))
  const [dx,dy]=[0,1].map(i=>field(x*.125+.10,y*.125+.10,i)-.5)
  const [ex,ez]=[2,3].map(i=>field(x*.15625+.37,z*.15625+.37,i)-.5)
  const v=[x+(dx+ex)*.7071*.22,y+dy*.22,z+ez*.22]
  const volume=(scale,coords,lod,i)=>{
    const low=Math.floor(lod),mip=t.volume[low],high=t.volume[Math.min(t.volume.length-1,low+1)]
    const c=coords.map(x=>x*scale)
    return lerp(sample(mip.data,mip.size,...c,i),sample(high.data,high.size,...c,i),lod-low)
  }
  const bill=[0,1].map(i=>volume(.28125,v,0,i))
  const fine=[0,1].map(i=>volume(1.09375,[v[2],v[0],v[1]],.85,i))
  const edge=Math.max(.075,Math.min(.96,.48+(.5-bill[0])*1.13+(.5-bill[1])*.53+(.5-fine[0])*.34+(.5-fine[1])*.24))*1.40
  const g=.31*(.97-flatness*.12)
  return Math.max(smooth(edge,edge+g,shape[0]),.53*smooth(edge,edge+g,shape[1]))
}
test('Tarmac cloud weather and exact RIGHT volume data are immutable pins',()=>{
  const t=cloudTextures()
  assert.equal(digest(t.weather),'a29ef5acf9386a5f7acf99d08138583a9aa1878229ecf8ebad2985ecc2ba9242')
  assert.equal(digest(t.volume[0].data),'3441013b2811e84804da9b31f6a3a0bf7e839f836e3dfdc7837ea86e83370d17')
  assert.deepEqual(t.volume.map(m=>m.size),[56,28,14,7,3,1])
  assert.deepEqual(CLOUD_PRESETS.map(x=>x.cover),[.37,.54,.75])
  assert.equal(CLOUD.opticalAmbient,true);assert.equal(CLOUD.erosion,1.40)
})
test('the two cloud layers contain distinct porosity and preset footprints without stamped planes',t=>{
  const map=cloudTextures(),signal=[]
  for(let preset=0;preset<3;preset++){
    let lower=0,upper=0,lowCount=0,hiCount=0
    for(let z=.16;z<20;z+=.45)for(let x=.17;x<20;x+=.45){
      const a=opticalDensity(map,x,1.62,z,preset)
      const b=opticalDensity(map,x,3.85,z,preset)
      lower+=a;upper+=b
      if(a>.12)lowCount++
      if(b>.12)hiCount++
      assert.equal(opticalDensity(map,x,3.51,z,preset),0)
    }
    assert.ok(lower>10&&upper>1&&lowCount>0&&hiCount>0)
    signal.push({preset,lower,upper,lowCount,hiCount})
  }
  assert.ok(signal[0].lowCount<signal[1].lowCount&&signal[1].lowCount<signal[2].lowCount)
  t.diagnostic(JSON.stringify({scope:'Density reference sampled at two altitude slices; no pixels, timing or appearance claim',signal}))
})
test('perspective ray enters cloud from below, inside and above, never invents a horizon deck',()=>{
  assert.deepEqual(cloudSlab(90,.5),[1480,9420])
  assert.deepEqual(cloudSlab(1100,-.5),[0,540])
  assert.deepEqual(cloudSlab(5900,-.5),[2200,10140])
  assert.deepEqual(cloudSlab(1100,0),[0,36000])
  assert.equal(cloudSlab(100,0),null)
  assert.equal(cloudSlab(100,.005),null)
  const s=cloudSun()
  assert.ok(s[2]<0&&Math.abs(Math.hypot(...s)-1)<1e-15)
})
