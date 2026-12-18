import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {CLOUD_MARCH,cloudBins,cloudIntervals,cloudLod,cloudDiagnostics,noSkyHistory} from './cloud-march.mjs'
import {neutralSdr} from './grade.mjs'
import {cloudBaseProfile,cloudBaseReview,underbaseStart} from './cloud-underbase.mjs'
import {ridgeWorldDomain} from './ridge-region.mjs'
import {createPilot,PITCH_PROFILE} from '../flight/controller.mjs'
import {createRegion} from './region.mjs'
import {terrainSite} from './world-flight.mjs'
import {CLOUD,CLOUD_PRESETS,cloudTextures,cloudRatio,smooth,saturate,lerp,cloudSlab,cloudSun} from './cloud-field.mjs'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
import {opticalDensity,remapLowerDeck} from './cloud-oracle.mjs'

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
  assert.deepEqual(cloudSlab(90,.5),[1020,9420])
  assert.deepEqual(cloudSlab(1100,-.5),[0,1000])
  assert.deepEqual(cloudSlab(5900,-.5),[2200,10600])
  assert.deepEqual(cloudSlab(1100,0),[0,36000])
  assert.equal(cloudSlab(100,0),null)
  assert.equal(cloudSlab(100,.005),null)
  assert.deepEqual(cloudIntervals(500,.5,36000,0),[[200,5960],[6080,8560]])
  assert.deepEqual(cloudIntervals(599,0,36000,0),[])
  assert.deepEqual(cloudIntervals(601,0,36000,0),[[0,36000]])
  const t=cloudTextures()
  const low=Array.from({length:48},(_,i)=>opticalDensity(t,.17+i*.42,.96,8.97,2))
  assert.ok(low.some(r=>r>.03)&&low.some(r=>r===0),'real lower density has both cloud and gaps')
  const shader=readFileSync(new URL('./cloud-kernel.wgsl',import.meta.url),'utf8')
  assert.ok(shader.includes('const LOW_CLOUD_BASE_M:f32='+CLOUD.min+'.;'))
  assert.match(shader,/cloudSpan\(origin.y,ray.y,LOW_CLOUD_BASE_M,/)
  assert.match(shader,/let lower=\(LOW_CLOUD_BASE_M-y\)\/dy/)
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

test('cloud-base review axes stay independent of the default profile',()=>{
  assert.deepEqual(cloudDiagnostics('?cloudbase=both&cloudhistory=off'),{
    baseline:false,fullResolution:false,separateSkyHistory:true,baseVariant:'both'})
  assert.deepEqual(cloudDiagnostics('?cloudbase=light&cloudres=full'),{
    baseline:false,fullResolution:true,separateSkyHistory:false,baseVariant:'light'})
  assert.deepEqual(cloudDiagnostics('?cloudbase=bogus'),cloudDiagnostics(''))
  assert.deepEqual(cloudBaseProfile().pipeline('rayField'),{})
  assert.deepEqual(cloudBaseProfile().pipeline('sunMap'),{})
  assert.deepEqual(cloudBaseProfile('both').pipeline('rayField'),{constants:{CLOUD_BASE_SHAPE:1,CLOUD_BASE_LIGHT:1}})
  assert.deepEqual(cloudBaseProfile('both').pipeline('sunMap'),{constants:{CLOUD_BASE_SHAPE:1}})
  assert.deepEqual(cloudBaseProfile('light').pipeline('sunMap'),{})
  assert.equal(cloudBaseReview('?cloudbase=both'),null)
  assert.equal(cloudBaseReview('?cloudview=underside&cloudpreset=cloudy').preset,1)
  assert.equal(cloudBaseReview('?cloudview=underside&cloudpreset=__proto__').preset,2)
  const domain=ridgeWorldDomain(2,true,true),heightAt=()=>100
  const start=underbaseStart(domain,heightAt,false)
  const pilot=createPilot({domain,start,heightAt,profile:PITCH_PROFILE})
  assert.equal(pilot.snapshot().position[1],740)
  assert.equal(pilot.start.z,175)
  const [qx,qy,qz,qw]=pilot.pose().slice(3,7)
  const centreY=2*(qw*qx-qy*qz)
  assert.ok(centreY>-.11&&centreY<.02,'comparison looks nearly along the horizon')
  assert.throws(()=>underbaseStart(domain,()=>1190,false),/clear air launch/)
  assert.equal(domain.start.y,187)
  const shader=readFileSync(new URL('./cloud-kernel.wgsl',import.meta.url),'utf8')
  assert.match(shader,/override CLOUD_BASE_SHAPE:bool=false;/)
  assert.match(shader,/override CLOUD_BASE_LIGHT:bool=false;/)
  assert.match(shader,/let remap=lowDeckCoordinate\(h,p\.xz,flatness\);/)
  assert.match(shader,/\.115\*\(\.47\+\.78\*flatness\)/)
  assert.match(shader,/\.23\*\(1\.-smoothstep\(1300\.,2020\.,p.y\)\)\*day\*\(open-\.50\)/)
  assert.match(shader,/sunMap\([\s\S]*cloudDensityAt\(point,/)
  const incident=shader.slice(shader.indexOf('fn cloudIncident('),shader.indexOf('fn transport('))
  assert.equal(incident.match(/cloudDensityAt\(/g).length,1)
  assert.match(incident,/j<5u/)
  assert.match(incident,/vec3f\(1\.,\.94,\.83\).*exp\(-tau\)\*phase\*day\*2\.1/)
})

test('base relief is monotonic inside the unchanged slab and preserves vertical optical mass',t=>{
  let minJac=Infinity,maxJac=-Infinity
  for(const {flatness} of CLOUD_PRESETS)for(const climate of [0,.29,.42,.5,.67,.72,1]){
    assert.deepEqual(remapLowerDeck(.6,climate,flatness),[.6,1])
    assert.deepEqual(remapLowerDeck(2.02,climate,flatness),[2.02,1])
    for(let h=.615;h<2.01;h+=.019){
      const [warp,jac]=remapLowerDeck(h,climate,flatness)
      const dh=.0000001
      const numeric=(remapLowerDeck(h+dh,climate,flatness)[0]-remapLowerDeck(h-dh,climate,flatness)[0])/(2*dh)
      assert.ok(Math.abs(jac-numeric)<1e-7)
      assert.ok(warp>.6&&warp<2.02&&Math.abs(warp-h)<.066)
      minJac=Math.min(minJac,jac);maxJac=Math.max(maxJac,jac)
    }
  }
  assert.ok(minJac>=.58&&maxJac<=1.42)
  const optics=cloudTextures(),mass=[]
  for(let preset=0;preset<3;preset++){
    let plain=0,folded=0
    for(let x=-2.37;x<18;x+=1.18)for(let z=1.23;z<20;z+=1.18){
      for(let y=.601;y<4.82;y+=.02){
        const a=opticalDensity(optics,x,y,z,preset)
        const b=opticalDensity(optics,x,y,z,preset,{fold:true})
        if(y<=.6||y>=2.02)assert.equal(a,b)
        plain+=a;folded+=b
      }
    }
    const delta=(folded-plain)/plain
    assert.ok(Math.abs(delta)<.0015)
    mass.push(delta)
  }
  t.diagnostic(JSON.stringify({scope:'vertical extinction integral at matched LOD; not pixel coverage',massChange:mass,minJac,maxJac}))
})

const qray=(yaw,pitch)=>[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]
const at=(p,v,t)=>p.map((a,i)=>a+v[i]*t)
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
function phaseHash(ray,i){
  const [x,y,z]=ray.map(x=>Math.floor((x+1)*1019))
  let n=(Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1446647037)^Math.imul(i,1274126177))>>>0
  n=Math.imul(n^(n>>>13),1597334677)>>>0
  return ((n^(n>>>16))&65535)/65535
}
function reviewRay(eye,ray,preset,{fold=false,light=false,time=0,elevation=27,range=36000}={}){
  const map=cloudTextures(),sun=cloudSun(elevation),day=smooth(-.035,.12,sun[1])
  const rayLobe=.24+.17*Math.max(0,dot(ray,sun))**3
  const density=(p,footprint)=>{
    const [coarse,detail]=cloudLod(Math.hypot(p[0]-eye[0],p[2]-eye[2]),footprint)
    const h=p[1]*.001,motion=time*.001*(1+.24*smooth(3.54,3.80,h))
    return opticalDensity(map,p[0]*.001+4.7+8*motion,h,-p[2]*.001+10.8+1.6*motion,preset,{coarse,detail,fold})
  }
  let T=1
  const L=[0,0,0],samples=cloudBins(eye[1],ray[1],range,cloudRatio(preset).flatness)
  const radiance=(p,rho,footprint)=>{
    let tau=0,near=0
    for(let j=0;j<5;j++){
      const q=density(at(p,sun,90+j*190+j*j*45),footprint)
      if(!j)near=q
      tau+=q*(.16+j*.065)
    }
    tau*=5.6
    const h=saturate((p[1]-1000)/2650),eta=(.66+.42*Math.exp(-.27*tau))*lerp(.26,1,day)
    const factor=light?1+.23*(1-smooth(1300,2020,p[1]))*day*(Math.exp(-1.55*(.60*rho+.40*near))-.50):1
    return [.18,.23,.31].map((v,i)=>lerp(v,[.52,.62,.76][i],h)*eta*factor+
      lerp([1,.54,.29][i],[1,.94,.83][i],smooth(0,.6,sun[1]))*Math.exp(-tau)*rayLobe*day*2.1)
  }
  for(const cell of samples){
    const step=cell.end-cell.begin,next=CLOUD_MARCH.scale*Math.expm1((cell.i+1)*CLOUD_MARCH.growth)
    const prev=CLOUD_MARCH.scale*Math.expm1(cell.i*CLOUD_MARCH.growth),foot=next-prev
    const k=.5+(phaseHash(ray,cell.i)-.5)*.66*smooth(38,190,foot)
    const p=at(eye,ray,lerp(cell.begin,cell.end,k)),rho=density(p,foot)
    if(rho<.003)continue
    const alpha=-Math.expm1(-rho*.0086*step),c=radiance(p,rho,foot)
    for(let i=0;i<3;i++)L[i]+=T*alpha*c[i]
    T*=1-alpha
    if(T<.007)break
  }
  // Identical backdrop and transfer in both modeled states. This is the
  // reflection's labSky background, not a readback of the main compositor.
  const sky=[.57,.71,.85].map((c,i)=>lerp(c,[.14,.37,.63][i],Math.max(0,ray[1])**.49)+
    [.40,.24,.12][i]*Math.max(0,dot(ray,sun))**23*.34)
  const pixels=neutralSdr(L.map((c,i)=>c+sky[i]*T))
  return {alpha:1-T,L,luma:dot(pixels,[.2126,.7152,.0722])}
}
const benchModes=[{}, {fold:true}, {light:true}, {fold:true,light:true}]
function skyProbe(eye,preset,elevations,{time=0,yaw=.85}={}){
  const samples=elevations.flatMap(el=>Array.from({length:19},(_,i)=>qray(yaw+.069*(i-9),el)))
  const cases=benchModes.map(mode=>samples.map(ray=>reviewRay(eye,ray,preset,{time,...mode})))
  const average=a=>a.reduce((s,d)=>s+d.alpha,0)/a.length
  const dense=a=>a.filter(r=>r.alpha>.76)
  const open=a=>a.filter(r=>r.alpha<.12).length
  const contrast=a=>{
    const values=a.map(r=>r.luma).sort((x,y)=>x-y),q=p=>values[Math.floor((values.length-1)*p)]
    return a.length>3?(q(.95)-q(.05))/q(.50):null
  }
  const sameDensityIndex=cases[0].map((x,i)=>x.alpha>.76&&cases[3][i].alpha>.76?i:-1).filter(i=>i>=0)
  return {eyes:eye,preset,time,n:samples.length,coverage:cases.map(average),dense:cases.map(a=>dense(a).length),
    open:cases.map(open),denseContrast:cases.map(a=>contrast(sameDensityIndex.map(i=>a[i]))),
    sameOpacity:cases[0].every((r,i)=>r.alpha===cases[2][i].alpha)&&cases[1].every((r,i)=>r.alpha===cases[3][i].alpha)}
}
test('underbase optical range adds structure without indiscriminately filling clear sides',t=>{
  const stations=[[250,600,970],[250,740,970],[250,740,175],[3150,600,7750],[-6150,90,4300]]
  const rows=[]
  for(const eye of stations)for(let p=0;p<3;p++){
    const y=eye[1],time=eye[0]===250?0:63
    rows.push(skyProbe(eye,p,y===90?[.14,.22,.36,.58,.84]:[.002,.008,.016,.031,.058],{time}))
  }
  for(const row of rows){
    assert.ok(row.sameOpacity,'ambient must not affect extinction')
    const [before,,,candidate]=row.coverage
    const [dense,,,folded]=row.dense
    assert.ok(candidate-before<.065&&folded-dense<=7,JSON.stringify(row))
    assert.ok(row.open[0]-row.open[3]<=7,JSON.stringify(row))
  }
  const overcast=rows.find(x=>x.eyes[1]===740&&x.eyes[2]===970&&x.preset===2)
  assert.ok(overcast.denseContrast[3]>overcast.denseContrast[0]+.01,JSON.stringify(overcast))
  const ridge=rows.find(x=>x.eyes[1]===740&&x.eyes[2]===175&&x.preset===2)
  assert.ok(ridge.denseContrast[3]>ridge.denseContrast[0]+.01&&Math.abs(ridge.dense[0]-ridge.dense[3])<=1,JSON.stringify(ridge))
  const slope=rows.find(x=>x.eyes[1]===600&&x.eyes[2]===970&&x.preset===2)
  assert.ok(Math.abs(slope.dense[0]-slope.dense[3])<=2,JSON.stringify(slope))
  assert.ok(slope.open[0]===slope.open[3]&&Math.abs(slope.coverage[0]-slope.coverage[3])<.015,JSON.stringify(slope))
  // Path stays above the deformed deck. Below the solar horizon the new
  // diffuse correction must be exactly off (the existing sky isn't retuned).
  for(let p=0;p<3;p++){
    assert.deepEqual(reviewRay([250,3490,175],qray(.85,.093),p),
      reviewRay([250,3490,175],qray(.85,.093),p,{fold:true,light:true}))
    const ray=qray(.85,.02)
    assert.deepEqual(reviewRay([250,1120,175],ray,p,{elevation:-11,fold:true}),
      reviewRay([250,1120,175],ray,p,{elevation:-11,fold:true,light:true}))
  }
  // Two inverse look rays traverse lower support from above and resolve
  // non-zero lighting; a planet-wide cutoff/opacity adjustment would fail.
  for(const mode of benchModes){
    const r=reviewRay([250,2650,175],qray(.85,-.39),2,mode)
    assert.ok(r.alpha>.55&&r.L.every(c=>Number.isFinite(c)&&c>0))
  }
  t.diagnostic(JSON.stringify({scope:'Matched CPU volume and SDR optical proxies, not pixels or timing',modes:['off','shape','light','both'],rows}))
})

test('terrain-clipped cloud view preserves low gaps across two world seeds and weather phases',t=>{
  const receipts=[]
  for(const seed of [519,1741]){
    const region=createRegion(seed,'rocky'),site=terrainSite(region,'rock')
    const eye=[site.x,Math.max(1080,site.y),site.z],result=[]
    for(const elevation of [-.12,0,.037,.12,.25,.42,.61])for(let i=-4;i<=4;i++){
      const ray=qray(site.yaw+i*.144,elevation)
      let range=34000
      for(let step=20;step<34000;step*=1.073){
        const [x,y,z]=at(eye,ray,step)
        if(y<=region.heightAt(x,z)){range=step;break}
      }
      const time=seed===519?13:101
      const slots=[0,1,2].map(preset=>benchModes.filter((_,i)=>i===0||i===3)
        .map(mode=>reviewRay(eye,ray,preset,{...mode,time,range}).alpha))
      result.push({slots,range})
    }
    const land=result.filter(r=>r.range<34000).length
    assert.ok(land>0&&land<result.length,JSON.stringify({seed,eye,land}))
    const covered=[0,1,2].map(p=>[0,1].map(i=>result.filter(r=>r.slots[p][i]>.5).length))
    assert.ok(covered.map(r=>r[1]-r[0]).every(d=>d<=4),JSON.stringify({seed,covered}))
    assert.ok(covered[0][1]<=covered[1][1]&&covered[1][1]<=covered[2][1],JSON.stringify({seed,covered}))
    receipts.push({seed,eye,stops:land,rays:result.length,covered})
  }
  t.diagnostic(JSON.stringify({scope:'terrain seeds filter view depth; the approved weather texture seed itself is unchanged',receipts}))
})

test('candidate cloud fast-out excludes only empty layers, even with the folded underside',()=>{
  const map=cloudTextures()
  for(const baseline of [false,true])for(let preset=0;preset<3;preset++){
    const {flatness}=cloudRatio(preset,baseline),end=Math.max(2.02,3.48-1.42*flatness)
    for(const h of [.49,.599,.6,end+.00001,(end+3.54)/2,3.54,4.78,4.799]){
      for(const fold of [false,true])for(const [x,z] of [[.3,5.7],[6.3,1.1],[8.5,17.9]])
        assert.equal(opticalDensity(map,x,h,z,preset,{baseline,fold}),0)
    }
  }
  // rgba16float log depths around log2(166) are spaced 2^-8. Allow
  // a full ULP plus f32 error (round-to-nearest is at most half a ULP).
  assert.ok(Math.log2(177)-(Math.log2(166)+2**-8+.00001)>.08)
})
