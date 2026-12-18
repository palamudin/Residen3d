import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {CLOUD_MARCH,cloudBins,cloudIntervals,cloudLod,cloudDiagnostics,noSkyHistory} from './cloud-march.mjs'
import {createRegion} from './region.mjs'
import {terrainSite} from './world-flight.mjs'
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
function opticalDensity(t,x,y,z,preset,{baseline=false,coarse=0,detail=.85}={}){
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
  const bill=[0,1].map(i=>volume(.28125,v,Math.min(t.volume.length-1,coarse),i))
  const fine=[0,1].map(i=>volume(1.09375,[v[2],v[0],v[1]],Math.min(t.volume.length-1,detail),i))
  const edge=Math.max(.075,Math.min(.96,.48+(.5-bill[0])*1.13+(.5-bill[1])*.53+(.5-fine[0])*.34+(.5-fine[1])*.24))*1.40
  const g=.31*(.97-flatness*.12)
  return Math.max(smooth(edge,edge+g,shape[0]),.53*smooth(edge,edge+g,shape[1]))
}
test('Tarmac cloud weather and exact RIGHT volume data are immutable pins',()=>{
  const t=cloudTextures()
  assert.equal(digest(t.weather),'a29ef5acf9386a5f7acf99d08138583a9aa1878229ecf8ebad2985ecc2ba9242')
  assert.equal(digest(t.volume[0].data),'3441013b2811e84804da9b31f6a3a0bf7e839f836e3dfdc7837ea86e83370d17')
  assert.deepEqual(t.volume.map(m=>m.size),[56,28,14,7,3,1])
  assert.deepEqual(CLOUD_PRESETS.map(x=>x.cover),[.37,.525,.75])
  assert.equal(cloudRatio(1,true).cover,.54)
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
  assert.ok(signal[0].lowCount<signal[1].lowCount&&signal[1].lowCount<signal[2].lowCount,JSON.stringify(signal))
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

test('a depth cut cannot rephase cloud bins before impact; upper and lower support integrate without clipping or filling the gap',t=>{
  const inner=cloudBins(1402,.043,17120,.18),open=cloudBins(1402,.043,24500,.18)
  assert.ok(inner.length>10&&open.length>=inner.length)
  assert.deepEqual(inner.slice(0,-1),open.slice(0,inner.length-1))
  assert.equal(inner.at(-1).begin,open[inner.length-1].begin)
  assert.equal(inner.at(-1).end,17120)
  const oldStep=(b,a)=>(b-a)/200
  // Original method re-spaces every sample when the same ray is clipped.
  assert.notEqual(oldStep(17120,0),oldStep(24500,0))
  let most=0
  for(const y of [90,1068,1104,1402,3020,3510,3700,4730,6110])
    for(const dy of [-1,-.26,-.09,-.008,0,.014,.12,.51,1])
      for(const flat of [0,.18,.84]){
        const spans=cloudIntervals(y,dy,36000,flat),runs=cloudBins(y,dy,36000,flat)
        const exact=spans.reduce((s,[a,b])=>s+b-a,0),integrated=runs.reduce((s,k)=>s+k.end-k.begin,0)
        assert.ok(Math.abs(integrated-exact)<1e-8)
        assert.ok(runs.every(k=>spans.some(([a,b])=>k.begin>=a&&k.end<=b)))
        assert.ok(runs.every((k,i)=>i===0||runs[i-1].end<=k.begin))
        most=Math.max(most,runs.length)
      }
  const ray=cloudBins(1020,.024,36000,.18)
  const near=Math.max(...ray.filter(x=>x.begin<4500).map(x=>x.end-x.begin)),far=Math.max(...ray.map(x=>x.end-x.begin))
  assert.ok(near<100&&far>450&&most<=CLOUD_MARCH.count)
  const coarse=cloudLod(18000,far),native=cloudLod(2000,9)
  assert.ok(coarse[1]>4.5&&coarse[0]>2.8)
  assert.deepEqual(native,[0,.85])
  t.diagnostic(JSON.stringify({scope:'Same-ray analytic integration; not rendered pixels',legacyCoherentRayStepM:(36000-2500)/200,
    nearCellMaximumM:near,farCellMaximumM:far,maxViewBins:most,farFootprintMip:coarse}))
})

test('true terrain masks do not substitute for coverage: Cloudy keeps more open sightlines between hills',t=>{
  const map=cloudTextures(),region=createRegion(undefined,'rocky'),seen=[]
  for(const [name,raise] of [['ridge',0],['rock',0],['rock',125],['rock',245],['thermal',0]]){
    const here=terrainSite(region,name),az=here.yaw,eye=[here.x,here.y+raise,here.z]
    for(const elev of [.014,.029,.061,.107,.176,.27,.41])for(let a=-5;a<=5;a++){
      const dir=[-Math.sin(az+a*.116)*Math.cos(elev),Math.sin(elev),-Math.cos(az+a*.116)*Math.cos(elev)]
      const point=t=>eye.map((v,i)=>v+dir[i]*t)
      let open=true
      for(let d=38;d<15500;d*=1.105){
        const [x,y,z]=point(d)
        if(region.heightAt(x,z)>y){open=false;break}
      }
      if(!open)continue
      // An optical-depth ray fixture over the same terrain-visible directions
      // for every preset. No guessed pixel coverage from a map-area fraction.
      const trans=(preset,baseline)=>{
        let depth=0
        for(const bin of cloudBins(eye[1],dir[1],36000,cloudRatio(preset,baseline).flatness)){
          const step=bin.end-bin.begin,d=.5*(bin.begin+bin.end),[x,y,z]=point(d)
          const [coarse,detail]=cloudLod(d*Math.cos(elev),step)
          const rho=opticalDensity(map,x*.001+4.7,y*.001,-z*.001+10.8,preset,{baseline,coarse,detail})
          if(rho>=.003)depth+=rho*.0086*step
        }
        return -Math.expm1(-depth)
      }
      seen.push({name,alpha:[trans(0,false),trans(1,false),trans(1,true),trans(2,false)]})
    }
  }
  assert.ok(seen.length>120)
  const burden=range=>[0,1,2,3].map(i=>range.filter(r=>r.alpha[i]>=.5).length)
  const hillRays=seen.filter(r=>r.name==='rock'),total=burden(seen),hills=burden(hillRays)
  const hillDepth=[0,1,2,3].map(i=>hillRays.reduce((s,r)=>s+r.alpha[i],0)/hillRays.length)
  assert.ok(total[0]<total[1]&&total[1]<total[2]&&total[1]<total[3],JSON.stringify({total,hills,hillDepth}))
  assert.ok(total[2]-total[1]>=8&&hills[2]-hills[1]>=4,JSON.stringify({total,hills,hillDepth}))
  t.diagnostic(JSON.stringify({scope:'CPU optical-depth ray probes with terrain masking, not raster coverage',names:['Partly','Cloudy','Prior Cloudy','Overcast'],
    visibleRays:seen.length,coveredRays:total,rockVisible:seen.filter(r=>r.name==='rock').length,rockCovered:hills,rockMeanExtinction:hillDepth}))
})

test('resolution, old march and no-sky-history switches do not alter one another or original Ridge',()=>{
  assert.deepEqual(cloudDiagnostics('?cloudres=full'),{baseline:false,fullResolution:true,separateSkyHistory:false})
  assert.deepEqual(cloudDiagnostics('?cloudhistory=off'),{baseline:false,fullResolution:false,separateSkyHistory:true})
  assert.deepEqual(cloudDiagnostics('?cloudmarch=old'),{baseline:true,fullResolution:false,separateSkyHistory:false})
  const v=readFileSync(new URL('../vendor/ridge/src/coast/temporal.wgsl',import.meta.url),'utf8')
  assert.ok(!v.includes('depth<.999999'))
  assert.equal(noSkyHistory(v).replace('depth<.999999 && ',''),v)
  const kernel=readFileSync(new URL('./cloud-kernel.wgsl',import.meta.url),'utf8')
  assert.ok(kernel.includes('let growth='+String(CLOUD_MARCH.growth).replace(/^0/,'')+';')&&kernel.includes('let scale='+CLOUD_MARCH.scale+'.;'))
  assert.ok(kernel.includes('optical')||kernel.includes('(.66+.42*exp(-.27*tau))'))
  assert.match(kernel,/let q=\.5\+\(marchPhase\(ray,i\)-\.5\)\*decorrelate/)
  assert.match(kernel,/let path=cloudRay\(eye\+ray\*seaT,reflected,36000\.\)/)
})

test('Dawn-safe cloud ray hash groups every multiply before XOR without changing uint32 output',()=>{
  const kernel=readFileSync(new URL('./cloud-kernel.wgsl',import.meta.url),'utf8')
  const line=kernel.match(/var n=(.*);/)[1]
  const factors=line.split('^').map(x=>x.match(/^\((code\.x|code\.y|code\.z|cell)\*(\d+)u\)$/))
  assert.deepEqual(factors.map(x=>[x?.[1],Number(x?.[2])]),[
    ['code.x',374761393],['code.y',668265263],['code.z',1446647037],['cell',1274126177]
  ])
  const u=x=>BigInt.asUintN(32,x)
  for(let i=0;i<512;i++){
    const xyz=[(i*191+47)%2039,(i*17+11)%2039,(i*541+947)%2039,i%200]
    const before=Number(u(BigInt(xyz[0])*374761393n^BigInt(xyz[1])*668265263n^BigInt(xyz[2])*1446647037n^BigInt(xyz[3])*1274126177n))
    const grouped=factors.reduce((n,f,k)=>(n^Math.imul(xyz[k],Number(f[2])))>>>0,0)
    assert.equal(grouped,before)
  }
})
