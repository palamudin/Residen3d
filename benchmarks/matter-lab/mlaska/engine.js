// Mlaska / Residen3d Ridge WebGPU integration
let relief
const by=id=>document.getElementById(id)
const progress=msg=>by('message').textContent=msg
let failed=false
function fatal(e){failed=true;by('splash').hidden=false;by('wheel').hidden=true;progress(e.message||String(e));console.error(e)}
function makeWorker(js){let url=URL.createObjectURL(new Blob([js],{type:'text/javascript'})),w=new Worker(url);URL.revokeObjectURL(url);w.onerror=e=>fatal(Error(e.message||'Worker unavailable. Try localhost.'));return w}
// One deterministic birth stream per contact and lane. Short solver
// batches interpolate sites in chart space before the beach is curved.
// The clock stays on the liquid tick even when a draw is skipped.
function shoreJets(){
 const capacity=6144, data=new Float32Array(capacity*8)
 const parent=new Uint32Array(capacity),clearance=new Float32Array(capacity)
 let secondary=0
 let count=0,last=-1,previous=null
 const rocks=[[-8,-1.52,.18,.043],[-4,-.77,.145,.036],[-1,-1.184,.20,.049],[1.6,-.66,.124,.033],[5.7,-1.21,.174,.044]]
 const {sqrt,min,max,abs,cos,sin,floor}=Math
 const sat=x=>min(1,max(0,x)),mix=(a,b,f)=>a+(b-a)*f
 let seed=1
 const next=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
 // The worker publishes 40 lanes plus the seam. The same rest columns
 // can turn back on themselves as a lip curls. Bound all crossings in
 // each lane with two monotone envelopes, then take the highest one.
 // Only y, u and depth are needed. Grid fitting may overwrite channel 0.
 const stride=513, size=stride*41
 // Most jets travel over unchanged cross-shore coordinates. The surface
 // height still moves there, but height queries need just four corners.
 const rest=Float32Array.from({length:stride},(_,i)=>
  -4.8+.04*Math.fround(i<48?i:i<384?48+(i-48)/3:160+(i-384)*127/128))
 function profile(){
  return {p:null,begin:new Float32Array(41),end:new Float32Array(41),high:new Float32Array(size),low:new Float32Array(size)}
 }
 let left=profile(),right=profile()
 function index(page,buffer){
  const p=page.p=new Float32Array(buffer,0,size*8)
  const {high,low,begin,end}=page
  for(let row=0;row<size;row+=stride){
   let hi=-Infinity,lo=Infinity,beginU=Infinity,endU=-Infinity
   for(let i=row,j=row+512;i<=row+512;i++,j--){
    const u=p[8*i+2],base=rest[i-row]
    high[i]=hi=max(hi,u)
    low[j]=lo=min(lo,p[8*j+2])
    if(u!==base){beginU=min(beginU,u,base);endU=max(endU,u,base)}
   }
   // Adjacent segments extend up to one 4 cm base cell on each side.
   begin[row/stride]=beginU-.041;end[row/stride]=endU+.041
  }
 }
 let level=0,depth=0,gradientX=0,gradientZ=0
 function probe(page,x,u,full){
  const {p,high,low}=page
  const lane=x/.60+20,j=floor(lane)
  if(j<0||j>=40)return false
  const f=lane-j,row=j*stride
  let a=row,b=row+512
  while(b-a>1){
   const k=(a+b)>>1
   if(mix(high[k],high[k+stride],f)<u)a=k
   else b=k
  }
  level=-Infinity
  for(let i=a;i<row+512&&mix(low[i],low[i+stride],f)<=u;i++){
   const l=8*i,r=8*(i+stride)
   const u0=mix(p[l+2],p[r+2],f),u1=mix(p[l+10],p[r+10],f)
   if((u0-u)*(u1-u)>0||abs(u1-u)<1e-7)continue
   const g=(u-u0)/(u1-u0)
   const y0=mix(p[l+1],p[r+1],f),y1=mix(p[l+9],p[r+9],f)
   const y=mix(y0,y1,g)
   if(y<=level)continue
   level=y
   if(!full)continue
   depth=mix(mix(p[l+4],p[r+4],f),mix(p[l+12],p[r+12],f),g)
   gradientZ=(y1-y0)/(u1-u0)
   const dy=mix(p[r+1]-p[l+1],p[r+9]-p[l+9],g)
   const du=mix(p[r+2]-p[l+2],p[r+10]-p[l+10],g)
   gradientX=(dy-gradientZ*du)/.60+.016*x*gradientZ
  }
  return level> -Infinity
 }
 function receive(x,u,f,full=false){
  if(!full&&x>=-12&&x<12&&u>=-4.8&&u<6.68){
   const lane=x/.60+20,j=floor(lane),a=lane-j
   const start=min(left.begin[j],left.begin[j+1],right.begin[j],right.begin[j+1])
   const end=max(left.end[j],left.end[j+1],right.end[j],right.end[j+1])
   if(u<start||u>end){
    const col=(u+4.8)*25
    const i=floor(col<=48?col:col<=160?48+3*(col-48):384+128*(col-160)/127)
    const g=(u-rest[i])/(rest[i+1]-rest[i]),l=8*(j*stride+i)+1,r=l+8*stride
    const p=right.p
    level=mix(mix(p[l],p[r],a),mix(p[l+8],p[r+8],a),g)
    if(f<1){
     const q=left.p
     level=mix(mix(mix(q[l],q[r],a),mix(q[l+8],q[r+8],a),g),level,f)
    }
    return true
   }
  }
  if(!probe(right,x,u,full))return false
  if(f>=1||!left.p)return true
  const Y=level,H=depth,X=gradientX,Z=gradientZ
  if(!probe(left,x,u,full))return false
  level=mix(level,Y,f)
  if(!full)return true
  depth=mix(depth,H,f)
  gradientX=mix(gradientX,X,f);gradientZ=mix(gradientZ,Z,f)
  return true
 }
 let phase=1
 function jet(x,y,u,t,vx,vy,vu,r,child=false){
  if(count>=capacity)return
  // Start above the displaced surface, including the raised side of a
  // folded lip. Contact droplets come from a known receiver intersection.
  if(!child&&receive(x,u,phase))y=max(y,level+.011)
  const m=count*8
  parent[count]=child?0:seed|1
  clearance[count++]=child?1.1*r:.011
  data[m]=x;data[m+1]=y;data[m+2]=u-.008*x*x;data[m+3]=t
  data[m+4]=vx;data[m+5]=vy;data[m+6]=vu-.016*x*vx;data[m+7]=r
 }
 function splash(m,time,dt,ratio,closing,r){
  // Signed relative speed from the two clearances captures a moving
  // receiver, including rising water. Project it on the surface normal.
  if(closing<.29||r<.003||count>=capacity-512)return
  const t=time-.005*(1-ratio),age=max(0,dt-.005*(1-ratio))
  const k=1/(1+min(3.4,.004/max(.0005,r))*age)
  const x=data[m]+data[m+4]*age*k,z=data[m+2]+data[m+6]*age*k,u=z+.008*x*x
  if(!receive(x,u,max(0,phase-(1-ratio)/stepSpan),true)||depth<=.0019)return
  const inv=1/sqrt(1+gradientX*gradientX+gradientZ*gradientZ)
  const impact=min(3.8,closing*inv)
  if(impact<.29||inv<.33)return
  const dose=sat((impact-.29)/1.25)*sat((depth-.0019)/.012)*sat((r-.003)/.003)
  seed=parent[m>>3]
  if(next()>=.65*dose)return
  // Tangential momentum persists. The normal component pays for a
  // small fan of children. Even five at maximum radius use <43% of
  // the parent's sphere volume. No child can trigger another fan.
  const n=3+floor(3*next()),vx=.33*data[m+4]*k*k,vz=.33*data[m+6]*k*k
  for(let i=0;i<n;i++){
   const angle=6.283185307*(i+next())/n
   const size=r*(.24+.20*next())
   const spread=impact*(.11+.26*next()),rise=impact*(.19+.34*next())
   const dx=vx+cos(angle)*spread-gradientX*inv*rise
   const dz=vz+sin(angle)*spread-gradientZ*inv*rise
   jet(x,level+1.1*size,u,t,dx,rise*inv,dz+.016*x*dx,size,true)
   secondary++
  }
 }
 let stepSpan=1
 function settle(time){
  // Match water.wgsl filament at the leading tip (s=0) including drag.
  // Resolve only entries from above. A dry landing simply retires the
  // trajectory. Swap removal never visits a newborn in its birth tick.
  for(let i=count-1;i>=0;i--){
   const m=i*8,age=time-data[m+3],r=data[m+7]
   if(age<=.58){
    const flight=age/(1+min(3.4,.004/max(.0005,r))*age)
    const x=data[m]+data[m+4]*flight,z=data[m+2]+data[m+6]*flight
    if(receive(x,z+.008*x*x,phase)){
     const gap=data[m+1]+data[m+5]*flight-4.905*age*age-level
     if(gap>0){clearance[i]=gap;continue}
     const before=clearance[i]
     if(parent[i]&&before>0&&age>.006){
      const crossed=before-gap
      splash(m,time,age,before/crossed,200*crossed,r)
     }
    }
   }
   if(i!==--count){
    data.copyWithin(m,count*8,count*8+8)
    parent[i]=parent[count];clearance[i]=clearance[count]
   }
  }
 }
 function emit(sample){
  const now=sample.tick,sites=sample.sites
  if(now<=last)return
  const swap=left;left=right;right=swap
  index(right,sample.buffer)
  const reset=last<0||now-last>24
  if(reset){count=0;previous=sites;left.p=null}
  stepSpan=reset?1:now-last
  for(let tick=reset?max(0,floor(now)-9):floor(last)+1;tick<=floor(now);tick++){
   const f=reset?1:(tick-last)/stepSpan,time=tick*.005
   phase=f
   settle(time)
   for(let row=2;row<38;row++)for(let slot=0;slot<4;slot++){
    const m=row*24+slot*6
    // During catch-up, use the impact tick, even if the most recent
    // display sample already contains a full strength strike.
    if(sample.onset&&sample.onset[2*row+(slot===3?1:0)]>tick)continue
    const valid=sites[m+3]>.002&&previous[m+3]>.002&&abs(sites[m]-previous[m])<.4
    const strength=valid?mix(previous[m+3],sites[m+3],f):sites[m+3]
    if(strength<.036)continue
    seed=Math.imul(tick+71,0x9e3779b1)^Math.imul(m+31,0x85ebca6b)
    const speed=valid?mix(previous[m+2],sites[m+2],f):sites[m+2]
    const rate=slot===0?.235:slot===1?.119:.32
    if(next()>rate*strength*sat((speed-.19)/1.45))continue
    const lane=row+next(),x=(lane-20)*.60
    const fall=sat((11.7-abs(x))/2.65)
    if(next()>fall)continue
    const interp=k=>{
     const v=sites[m+k],v0=valid?mix(previous[m+k],v,f):v
     const i=m+24
     if(sites[i+3]<.002||abs(sites[m]-sites[i])>.58)return v0
     const v1=previous[i+3]>.002&&abs(previous[i]-sites[i])<.4?mix(previous[i+k],sites[i+k],f):sites[i+k]
     return mix(v0,v1,lane-row)
    }
    const u=interp(0),y=interp(1),side=interp(5)
    const amp=min(3.2,speed)*(.45+.55*strength)
    const centre=(next()-.5)*.66,angle=next()
    const high=slot===0?.38+.56*angle:slot===1?.40+.59*angle:.53+.69*angle
    const reach=slot===0?.67+.50*next():.21+.38*next()
    const members=2+Math.floor(3*next())
    for(let j=0;j<members;j++){
     const spread=next()-.5,scale=j?.25+.74*next():1
     const radius=(.0027+.006*next())*(.43+.57*strength)*(.49+.51*scale)
     jet(x+.024*spread,y+.012,u,time,
       .52*side+amp*(centre+.41*spread),amp*high*scale,amp*(reach+.25*spread),radius)
    }
   }
   // Rollover Rig obstacle response. Only the exposed, incoming side
   // emits. Seven angular sectors partition normal and glancing velocity.
   for(let i=0;i<rocks.length;i++){
    const [rx,rz,r,lift]=rocks[i],u=rz+.008*rx*rx
    const row=Math.round(rx/.60)+20,m=row*24+6
    if(sample.onset&&sample.onset[2*row]>tick)continue
    if(sites[m+3]<.05||sites[m+2]<.7)continue
    const x0=sites[m],x1=previous[m]
    const face=Number.isFinite(x1)&&previous[m+3]>.01&&abs(x1-x0)<.45?mix(x1,x0,f):x0
    const delta=face-(u-r)
    if(delta<-.072||delta>2.32*r)continue
    const base=.125*u,top=base+lift+1.19*r
    const wet=sites[m+1],exposed=sat((top-wet+.036)/(r*.62))
    const speed=sites[m+2]*sites[m+3]
    const hit=exposed*sat(1-abs(delta-.33*r)/(1.86*r))*sat(speed/1.62)
    for(let k=0;k<7;k++){
      seed=Math.imul(tick+3,0x27d4eb2d)^Math.imul(7*i+k+29,0x165667b1)
      if(next()>hit*.51)continue
      const phi=(k-3+next()-.5)*.405,dx=sin(phi),dz=cos(phi)
      const liftY=min(top+.013,max(wet,base+.059)+.038*dz)
      const hi=min(3.25,speed*(.34+dz*(.47+.71*next())))
      const radius=r*(1.06-.38*sat((liftY-base-lift)/(r*1.19)))
      const x=rx+dx*radius
      jet(x,liftY,rz-dz*radius+.008*x*x,time,speed*(dx*.82+.18*(next()-.5)),hi,
          speed*(.46*abs(dx)-.21*dz),.003+.006*next())
    }
   }
  }
  previous=sites;last=now
 }
 return {data,emit,get count(){return count},get secondary(){return secondary}}
}
// Local lane pairs use a common knot at every shared panel edge.
function shoreGrid(){
 // Each 16-interval block and pair of lanes chooses 4, 12 or 24
 // alongshore intervals per lane. Adjacent blocks share edge vertices.
 const knots=new Uint32Array(2052+128*27*6),cuts=new Uint8Array(512)
 const detail=new Uint32Array(512),impact=new Uint32Array(512),step=new Uint8Array(128)
 const follow=new Float32Array(513)
 const {abs,max,sqrt,min}=Math
 let columns=0,rows=0
 function fit(s,sites){
  cuts.fill(1);detail.fill(0);impact.fill(0)
  for(let j=0;j<=40;j++){
   const base=j*513*8
   let arc=s[base+2],oldZ=1,oldY=0
   // Lane 0 is the middle of a pair, lane 1 is a shared edge.
   const mask=(1<<((j>>1)%20))|(1<<(((j+1)>>1)%20))
   // x is redundant on the regular solver lattice. Replace it only in
   // the upload, after all physics, with intrinsic distance in metres.
   s[base]=arc
   for(let i=1;i<=512;i++){
    const k=base+8*i,z=s[k+2],dz=z-s[k-6],dy=s[k+1]-s[k-7]
    const len=sqrt(dz*dz+dy*dy)
    arc+=len;s[k]=arc
    if(max(s[k+4],s[k-4])<.0019||len<.000001)continue
    const tz=dz/len,ty=dy/len
    const turn=abs(ty*oldZ-tz*oldY)
    oldZ=tz;oldY=ty
    // A rapid turn, suspending lip, opposing flow, compressed body
    // or advancing toe can independently trigger extra resolution.
    const air=max(s[k+3],s[k-5]),work=max(s[k+7],s[k-1])
    const climb=abs(ty),strain=abs(s[k+6]-s[k-2])
    const pressure=max(turn*2.7,climb*.94,min(1,work)*.75,min(1,strain*.8),air*.42)
    let n=1
    if(pressure>.14){
      const pitch=pressure>.65?.007:.016
      if(len>pitch*2||turn>.41)n=4
      else if(len>pitch||turn>.105)n=2
    }
    // A flowing toe refines even if contact work falls briefly to zero.
    // Keep narrow gas and thickness gradients inside the dense band.
    const depth=min(s[k+4],s[k-4])
    if(depth<.059&&(work>.075||depth<.012&&max(s[k+6],s[k-2])>.25)){
      impact[i-1]|=mask
      if(len>.006)n=4
    }else if(pressure>.265||work>.024||depth<.046&&abs(s[k+6])>.18)detail[i-1]|=mask
    if(n>cuts[i-1])cuts[i-1]=n
    if(turn>.27&&i>1)cuts[i-2]=max(2,cuts[i-2])
   }
   // Excess arc on a passing crest must not slide all the foam
   // shoreward of it. Fit the offset locally from both ends. Its slope
   // is bounded in horizontal space, so a vertical face retains its
   // full length, and a flat patch recovers its own flow coordinates.
   let bias=0
   follow[0]=0
   for(let i=1;i<=512;i++){
     const k=base+8*i,limit=.115*abs(s[k+2]-s[k-6])
     bias+=max(-limit,min(limit,s[k]-s[k+2]-bias))
     follow[i]=bias
   }
   bias=s[base+4096]-s[base+4098]
   for(let i=512;i>=0;i--){
     const k=base+8*i,limit=i===512?0:.115*abs(s[k+10]-s[k+2])
     bias+=max(-limit,min(limit,s[k]-s[k+2]-bias))
     s[k]-=.5*(bias+follow[i])
   }
  }
  columns=rows=0
  for(let i=0;i<512;i++)for(let k=0;k<cuts[i];k++)knots[2+columns++]=i*4+k*4/cuts[i]
  const blocks=Math.ceil(columns/16)
  knots.fill(512*4,2+columns,3+blocks*16)
  // Merge the twenty pair masks for each block in place.
  for(let b=0;b<blocks;b++){
   const start=knots[2+b*16]>>2,end=knots[17+b*16]>>2
   let medium=0,high=0
   for(let i=start;i<=end&&i<512;i++){medium|=detail[i];high|=impact[i]}
   detail[b]=medium;impact[b]=high
  }
  let panels=0
  // Repeat seven solver lanes at either bend, sampling the same grades.
  // Outer edges of denser tiles snap onto adjoining lower density knots.
  for(let g=0;g<27;g++){
   const mask=1<<((g+17)%20)
   let finest=6
   for(let b=0;b<blocks;b++){
    step[b]=impact[b]&mask?1:detail[b]&mask?2:6
    finest=min(finest,step[b])
   }
   rows+=48/finest
   for(let b=0;b<blocks;b++){
    const pitch=step[b]
    const left=max(pitch,b?step[b-1]:0),right=max(pitch,b+1<blocks?step[b+1]:0)
    const word=b|(pitch<<18)|(left<<21)|(right<<24)
    for(let y=g*48;y<(g+1)*48;y+=8*pitch)knots[2052+panels++]=word|(y<<7)
   }
  }
  knots[0]=blocks;knots[1]=panels
  return panels
 }
 return {knots,cuts,fit,get rows(){return rows},get columns(){return columns}}
}

async function boot(){
 const canvas=by('bay'),gpu=navigator.gpu
 if(!gpu)throw Error('This scene requires WebGPU. Open the downloaded HTML in a current Chrome or Edge with hardware acceleration enabled.')
 const adapter=await gpu.requestAdapter({powerPreference:'high-performance'})
 if(!adapter)throw Error('WebGPU found no compatible device. Check GPU acceleration or use the included localhost launcher.')
 const time=adapter.features.has('timestamp-query')
 let d
 try{d=await adapter.requestDevice({requiredFeatures:time?['timestamp-query']:[]})}catch(e){
  if(!time)throw e
  d=await (await gpu.requestAdapter({powerPreference:'high-performance'})).requestDevice()
 }
 const timed=d.features.has('timestamp-query')
 d.onuncapturederror=e=>fatal(e.error)
 d.lost.then(info=>{if(info.reason!=='destroyed')fatal(Error('GPU device lost. '+info.message+' Reload to reconnect.'))})
 const ctx=canvas.getContext('webgpu'),fmt=gpu.getPreferredCanvasFormat(),T=GPUTextureUsage,B=GPUBufferUsage,q=d.queue
 ctx.configure({device:d,format:fmt,alphaMode:'opaque'})
 const registry={},pipes={},groups={},jobs=[]
 const mod=d.createShaderModule({code:wgsl,label:'Mlaska · surf and coast'})
 const shaderCheck=mod.getCompilationInfo().then(info=>{for(let m of info.messages)if(m.type==='error')throw Error('Shader line '+m.lineNum+' · '+m.message)})
 function pipeline(key,v,f,layout,bindings){
  let loc=0
  const buffers=layout.map(([stepMode,ns])=>{
    let bytes=0
    let attributes=ns.map(n=>{const a={shaderLocation:loc++,offset:bytes,format:'float32x'+n};bytes+=n*4;return a})
    return {arrayStride:bytes,stepMode,attributes}
  })
  const target={format:key==='post'||key==='present'?fmt:'rgba16float'}
  if(key==='cacheBlend')target.blend={color:{srcFactor:'constant',dstFactor:'one-minus-constant'},alpha:{srcFactor:'constant',dstFactor:'one-minus-constant'}}
  if(key==='photo')target.blend={color:{srcFactor:'constant',dstFactor:'one-minus-constant'},alpha:{srcFactor:'one',dstFactor:'zero'}}
  if(key==='spray')Object.assign(target,{writeMask:7,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'zero'}}})
  const desc={label:key,layout:'auto',vertex:{module:mod,entryPoint:v,buffers},fragment:{module:mod,entryPoint:f,targets:(f==='shadeDepth'||f==='treeDepth')?[]:[target]},primitive:{topology:'triangle-list'}}
  if(!['post','present','photo','lightCache','occlusion','trace','sunFog','skyBake','glare','shaftLight','mirrorReduce','cacheBlend','orbitMap','capStep'].includes(key))desc.depthStencil={format:'depth24plus',depthWriteEnabled:key!=='sky'&&key!=='skyAA'&&key!=='spray',depthCompare:'less-equal'}
  if(key.endsWith('AA'))desc.multisample={count:4}
  registry[key]=bindings
  jobs.push(d.createRenderPipelineAsync(desc).then(p=>pipes[key]=p))
 }
 for(const suffix of ['','AA'])pipeline('grit'+suffix,'gritVertex','gritPixel',[['instance',[4,4]]],[0,1,2,3,4,7,9,13])
 const v='vertex',i='instance'
 for(let [k,l] of Object.entries({ground:[[v,[3,3,3,3]]],stone:[[v,[3,3]],[i,[4,4]]],tree:[[i,[4,4]]]})){
   const crown=k==='tree'
   let ids=crown?[0,1,2,3,4,7,13,19,28,29]:[0,1,2,3,4,7,9,12,13,14,15,19,21]
   if(!crown)ids.push(23,25,27,30,34)
   for(const suffix of ['','AA'])pipeline(k+suffix,k,crown?'needles':k==='ground'?'land':'prop',l,ids)
   if(k==='ground')for(const suffix of ['','AA'])pipeline('camp'+suffix,'mooring','prop',l,ids)
   pipeline(k+'S',k,crown?'treeDepth':'shadeDepth',l,crown?[0,2,29]:[0])
 }
 for(const suffix of ['','AA'])pipeline('blade'+suffix,'blade','bladePixel',[[i,[4,4]]],[0,3,4,7,13,19])
 for(const suffix of ['','AA'])pipeline('wood'+suffix,'woodVertex','woodPixel',[[i,[4,4,4]]],[0,1,2,3,4,7,13,19,31])
 for(const suffix of ['','AA'])pipeline('stand'+suffix,'tree','farNeedles',[[i,[4,4]]],[0,2,3,4,7,13,19,29])
 pipeline('skyAA','skyVertex','skyPixel',[],[0,2,12])
 pipeline('sky','skyVertex','skyPixel',[],[0,2,12])
 pipeline('orbitMap','skyVertex','orbitMap',[],[0,2,23])
 pipeline('capStep','skyVertex','capStep',[],[0,7,38,39,40])
 pipeline('sea','sea','water',[[v,[4]]],[0,2,3,4,5,6,7,12,13,14,15,19,21,23,24,26,30,32,38,41])
 pipeline('breaker','breaker','water',[],[0,2,3,4,5,6,7,12,13,14,15,19,21,23,24,25,26,30,32,35,36,37,38,41])
 pipeline('spray','spray','mist',[[i,[4,4]]],[0,3,4,5,7,13])
 pipeline('shaftLight','skyVertex','bakeShafts',[],[0,1,2,3,4,7,13,23])
 pipeline('post','skyVertex','finish',[],[0,3,4,7,8,13,17,18,20,30,33])
 pipeline('photo','skyVertex','finish',[],registry.post)
 pipeline('present','skyVertex','present',[],[0,22])
 pipeline('lightCache','skyVertex','lightCache',[],[0,3,4,7,13,14,15,19,21])
 pipeline('occlusion','skyVertex','occlusion',[],[0,8])
 pipeline('skyBake','skyVertex','skyBake',[],[0,2,7,10,11])
 pipeline('sunFog','skyVertex','sunFog',[],[0,2,11])
 pipeline('mirrorReduce','skyVertex','mirrorReduce',[],[0,6,7])
 pipeline('cacheBlend','skyVertex','cacheBlend',[],[0,6])
 pipeline('glare','skyVertex','glare',[],[0,7,8])
 pipeline('trace','skyVertex','traceIndirect',[],[0,2,7,8,12,13,14,15,16,21])
 progress('Building the two coves and lighting the pines…')
 const world=makeWorker(worldJS),sim=makeWorker(workerJS)
 const model=new Promise((resolve,reject)=>{world.onmessage=e=>{world.terminate();resolve(e.data)};world.onerror=e=>reject(Error(e.message))})
 const ready=Promise.all([shaderCheck,...jobs])
 let state,seconds=0,lastTick=-1
 const jets=shoreJets(),mistArray=jets.data
 let drops=0
 let firstReady
 const first=new Promise(r=>firstReady=r)
 const clock=makeFrameClock(tick=>sim.postMessage({tick}),
   packet=>sim.postMessage({buffer:packet.buffer},[packet.buffer]))
 sim.onmessage=({data})=>{
   try{
     clock.push(data)
     if(!state&&clock.ready){state=clock.lower;firstReady()}
   }catch(err){fatal(err)}
 }
 sim.postMessage({wave:waveForcing(climates[1][3],climates[1][2])})
 clock.fill()
 const prepared=prepareMlaska(assets,makeWorker,sand=>{relief=new Int16Array(sand);world.postMessage(sand)})
 const wavesReady=makeSpectrum(d,prepared.then(data=>data.bank))
 const [bootData,frustum,fft]=await Promise.all([prepared,createResidentTreeFrustum(decode(assets.sim)),wavesReady])
 bootData.bank=null
 const {unpack}=bootData
 const [stone,atlasRaw]=await Promise.all([unpack('rock'),unpack('atlas')])
 const newBuffer=(size,usage=B.VERTEX)=>d.createBuffer({size,usage:usage|B.COPY_DST})
 const upload=(a,usage)=>{let b=newBuffer(a.byteLength,usage);q.writeBuffer(b,0,a);return b}
 const atlas=d.createTexture({size:[512,512,19],mipLevelCount:10,format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 let raw=new Uint8Array(19*512*512*4);raw.set(new Uint8Array(atlasRaw));raw.set(new Uint8Array(await unpack('focus')),atlasRaw.byteLength)
 for(let level=0,n=512;n>=1;n>>=1,level++){
    q.writeTexture({texture:atlas,mipLevel:level},raw,{bytesPerRow:n*4,rowsPerImage:n},[n,n,19])
    if(n===1)break
    let dest=new Uint8Array(raw.length/4)
    for(let y=0,b=0;y<n*19;y+=2)for(let x=0,a=y*n*4;x<n;x+=2,a+=8)for(let k=a;k<a+4;k++)dest[b++]=(raw[k]+raw[k+4]+raw[k+n*4]+raw[k+n*4+4]+2)>>2
    raw=dest
 }
 const sample=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
 const clampSample=d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
 const cmp=d.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})
 const [m]=await Promise.all([model,ready,first])
 if(failed)return
 progress('Preparing shoreline reflections…')
 const objects={}
 const packing=d.createTexture({size:[4096,1024],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:packing},m.packing,{bytesPerRow:4096},[4096,1024])
 const foamRafts=newBuffer(96*56*16*2+3072*20*4+8192,B.STORAGE)
 const looseSize=state.buffer.byteLength-513*41*32-40*288-32768-foamRafts.size
 objects.loose=newBuffer(looseSize)
 let runs=[],visiblePebbles=0,showLoose=false
 function beachPages(eye){
   runs=[];visiblePebbles=0
   showLoose=hypot(max(0,abs(eye[0])-11),eye[1],max(0,abs(eye[2])-3))<22
   if(!showLoose&&hypot(eye[0],eye[1],eye[2])>85)return
   for(let i=0;i<m.pages.length;i+=4){
     const x=m.pages[i],z=m.pages[i+1],first=m.pages[i+2],n=m.pages[i+3]
     if(!n||hypot(x-eye[0],eye[1],z-eye[2])>23||!frustum.intersectsSphere({center:{x,y:z>4?1.8:.2,z},radius:z>4?3.65:2.6}))continue
     let end=runs.at(-1)
     if(end&&end.start+end.n===first)end.n+=n
     else runs.push({start:first,n})
     visiblePebbles+=n
   }
 }
 
 for(let [k,arr] of Object.entries(m))if(!['sea','wi','rocks','trees','grass','shoreIndices','pages','partition','packing','rawRocks','reefStart'].includes(k))objects[k]=upload(arr,['indices','surf','wi'].includes(k)?B.INDEX:B.VERTEX)
 const bayGrid=makeSeaGridStream(m.sea,m.wi,m.partition.bay,syncBay)
 objects.sea=upload(bayGrid.vertices,B.VERTEX)
 objects.wi=upload(bayGrid.indices,B.INDEX)
 function syncBay(dv,di){
   if(dv.length)q.writeBuffer(objects.sea,m.sea.byteLength,dv)
   if(di.length)q.writeBuffer(objects.wi,m.wi.byteLength,di)
 }
 objects.peb=upload(stone)
 const quads=n=>upload(new Uint32Array(Array.from({length:n},(_,j)=>[0,1,2,2,1,3].map(t=>t+j*4)).flat()),B.INDEX)
 objects.quad=quads(1);objects.blades=quads(5)
 // Three joined quads per blade, five blades per tuft.
 objects.nearBlades=upload(new Uint32Array(Array.from({length:15},(_,j)=>
  [0,1,2,2,1,3].map(t=>20+8*floor(j/3)+2*(j%3)+t)).flat()),B.INDEX)
 const grid=shoreGrid()
 let panels=0
 objects.knots=newBuffer(grid.knots.byteLength,B.STORAGE)
 objects.wave=newBuffer(513*41*32,B.STORAGE)
 const sampleShore=makeShoreSampler(objects.wave.size,looseSize,foamRafts.size)
 // Separate residual dampness from a covering water column. Use the
 // same presentation sample as the mesh, including sub-packet draws.
 const wetMap=new Uint8Array(288*40*2)
 function bedsheet(buffer){
   const damp=new Uint8Array(buffer,objects.wave.size,288*40)
   const wave=new Float32Array(buffer,0,objects.wave.size/4)
   for(let j=0;j<40;j++){
    let k=j*513*8
    for(let i=0;i<288;i++){
     const a=2*(j*288+i)
     // Regular rest cells, three substeps between columns 48 and 160.
     const ix=i<=48?i:i<=160?48+3*(i-48):384+Math.round((i-160)*128/127)
     wetMap[a]=damp[a/2]
     wetMap[a+1]=Math.min(255,Math.round(8500*wave[k+ix*8+4]))
    }
   }
   return wetMap
 }
 objects.strikes=newBuffer(40*4*6*4,B.STORAGE)
 objects.mist=newBuffer(mistArray.byteLength);objects.strands=quads(5)
 const setPages=(array,s=8)=>{
  const cells=new Map()
  for(let i=0;i<array.length;i+=8){
   let a=floor(array[i]/s),b=floor(array[i+2]/s),key=a+b*5000
   if(!cells.has(key))cells.set(key,{center:{x:(a+.5)*s,y:array[i+1],z:(b+.5)*s},radius:1.8*s,list:[]})
   const page=cells.get(key);page.list.push(i);page.radius=max(page.radius,s+abs(array[i+1]-page.center.y)+array[i+3])
  }
  return {array,cells:[...cells.values()],dest:new Float32Array(array.length)}
 }
 const trees=setPages(m.trees,12),grass=setPages(m.grass),stones=m.rocks.map(a=>setPages(a,9))
 grass.buffer=newBuffer(m.grass.byteLength)
 const stoneBytes=stones.reduce((n,s)=>n+s.dest.byteLength,0)
 let visibleTrees=0,visibleGrass=0
 function compact(page,eye,kind,pass){
   let n=0;const {array:a,cells,dest}=page
   // Only visible tree pages need a distance ordering. The back row
   // uses interpolated view depth and can take advantage of early Z.
   let queue=cells,near=-1,closeCount=0
   if(kind==='tree'&&pass!=='S'){
    queue=page.visible||(page.visible=[])
    queue.length=0
    for(let pageCell of cells){
     if(!frustum.intersectsSphere(pageCell))continue
     const {x,y,z}=pageCell.center
     pageCell.minDist=hypot(x-eye[0],y-eye[1],z-eye[2])-pageCell.radius
     queue.push(pageCell)
    }
    queue.sort((a,b)=>a.minDist-b.minDist)
   }
   for(let cell of queue){
    if(kind==='tree'&&pass!=='S'&&near<0&&cell.minDist>50)near=n/8
    const {x,z}=cell.center,dist=hypot(x-eye[0],z-eye[2])
    if(kind!=='tree'&&pass!=='S'&&!frustum.intersectsSphere(cell))continue
    if(kind==='grass'&&dist>54)continue
    // The cached sun map uses the resting canopy. Both colour cameras
    // share the live wind field at every distance.
    if(kind==='tree'&&pass==='S'&&hypot(x,z+24)>192)continue
    if(kind==='pebble'&&pass==='S')continue
    if(kind==='rocks'&&pass==='R'&&dist>240)continue
    for(let j of cell.list){
     if(pass==='R'&&kind!=='tree'&&a[j+1]+a[j+3]*a[j+5]<.01)continue
     if(kind==='pebble'&&pass==='R')continue
     if(kind==='grass'){
      const h=a[j+5],d2=hypot(a[j]-eye[0],a[j+2]-eye[2])
      if(d2>45||h>mix(1,.27,sat((d2-12)/33)))continue
      // Keep pliable grass and broad leaves at the front of the same
      // upload. Flowers and loose needles keep their own topology.
      if(a[j+7]<2&&d2*d2+(a[j+1]-eye[1])**2<25){
       const offset=8*closeCount++
       if(offset!==n)for(let k=0;k<8;k++)dest[n+k]=dest[offset+k]
       for(let k=0;k<8;k++)dest[offset+k]=a[j+k]
       n+=8
       continue
      }
     }
     if(kind==='pebble'&&pass!=='S'&&(dist-8>max(20,a[j+3]*1100)||pass==='R'&&dist>32))continue
     for(let k=0;k<8;k++)dest[n++]=a[j+k]
    }
   }
   page.nearCount=kind==='grass'?closeCount:near<0?n/8:near
   return n/8
 }
 // Independent instance buffers for the reflected and direct cameras.
 const sets={}
 for(let mode of ['S','R','D']){
  let set=sets[mode]={ub:newBuffer(272,B.UNIFORM),trees:newBuffer(m.trees.byteLength),stones:newBuffer(stoneBytes),counts:[]}
 }
 function cull(mode,view){
  let set=sets[mode],eye=view.subarray(16,19)
  if(mode!=='S')frustum.setFromProjectionMatrix({elements:view.subarray(0,16)},false)
  if(mode!=='S'){
    set.ranges={}
    for(let name of ['land','camp','bay']){
      let visible=set.ranges[name]=[]
      for(let cell of m.partition[name]){
        if(mode==='R'&&cell.top<-.02||!frustum.intersectsSphere(cell))continue
        const end=visible.at(-1)
        if(end&&end.start+end.n===cell.start)end.n+=cell.n
        else visible.push({n:cell.n,start:cell.start})
      }
    }
  }
  let count=compact(trees,eye,'tree',mode)
  set.count=count;set.nearCount=trees.nearCount
  if(count)q.writeBuffer(set.trees,0,trees.dest,0,count*8)
  if(mode==='D'){
   beachPages(eye);visibleTrees=count;visibleGrass=compact(grass,eye,'grass',mode)
   if(visibleGrass)q.writeBuffer(grass.buffer,0,grass.dest,0,visibleGrass*8)
  }
  let first=0
  stones.forEach((s,i)=>{
    const n=compact(s,eye,i<16?'rocks':'pebble',mode)
    set.counts[i]=n
    if(n)q.writeBuffer(set.stones,first*32,s.dest,0,n*8)
    first+=n
  })
 }
 const tex=(w,h,depth=false)=>d.createTexture({size:[w,h],format:depth?'depth24plus':'rgba16float',usage:T.TEXTURE_BINDING|T.RENDER_ATTACHMENT|T.COPY_SRC|T.COPY_DST})
 async function volume(key,x,y,z,format,stride){
   const bytes=await unpack(key)
   if(bytes.byteLength!==x*y*z*stride)throw Error('Volume size mismatch '+key)
   const t=d.createTexture({dimension:'3d',size:[x,y,z],format,usage:T.TEXTURE_BINDING|T.COPY_DST})
   q.writeTexture({texture:t},bytes,{bytesPerRow:x*stride,rowsPerImage:y},[x,y,z])
   return t.createView({dimension:'3d'})
 }
 const [air,noise,nearSdf,farSdf,islandSdf]=await Promise.all([
  volume('sky',64,40,24,'rgba16float',8),volume('puffs',64,64,64,'rg8unorm',2),
  volume('near',192,64,144,'rgba8unorm',4),volume('far',256,80,256,'rgba8unorm',4),volume('island',256,72,256,'rgba8unorm',4)])
 // Physical history survives resolution, camera, MSAA and mode changes.
 const capSize=768,capHistory=tex(capSize,capSize),orbits=tex(capSize,capSize),nextCaps=tex(capSize,capSize)
 const bayHeight=newBuffer(40*104*4,B.STORAGE)
 const capParams=newBuffer(16,B.UNIFORM),capValues=new Float32Array(4)
 let lastSeaTime=-1,capSide=0
 async function layered(key,width,depth){
  const data=await unpack(key)
  const t=d.createTexture({size:[width,width,depth],mipLevelCount:1+Math.log2(width),format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
  let offset=0
  for(let level=0,n=width;n;n>>=1,level++){
   q.writeTexture({texture:t,mipLevel:level},data,{offset,bytesPerRow:n*4,rowsPerImage:n},[n,n,depth])
   offset+=n*n*depth*4
  }
  if(offset!==data.byteLength)throw Error('Invalid mip chain '+key)
  return t.createView({dimension:depth===1?'2d':'2d-array'})
 }
 const [foam,boreData,soil,arbor,boughs]=await Promise.all([
    layered('foam',256,17),unpack('bore'),unpack('soil').then(raw=>uploadMatterGround(d,raw).createView({dimension:'2d-array'})),
    volume('arbor',96,96,384,'rgba8unorm',4),layered('boughs',128,256)])
 const rind=await layered("rind",1024,1)
 const sediment=d.createTexture({size:[128,128],format:'rg8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 const bores=d.createTexture({size:[384,1536],format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:bores},boreData,{bytesPerRow:1536},[384,1536])
 // The active dome is never partially written. Twelve scissored writes
 // reference a frozen lighting/camera uniform, then publish together.
 const dome=tex(1152,320),sunAtlas=tex(128,128),incomingSky=tex(1152,320),incomingSun=tex(128,128)
 sets.A={ub:newBuffer(272,B.UNIFORM)}
 let slice=0,skyTime=0,skyEye=null,skyBlend=null,giBlend=null
 const probes=tex(96,384),pendingProbes=tex(96,384)
 let lightSlice=0,cycles=0
 let gi0,gi1,glow,vis,photo
 const shadow=tex(3072,3072,true)
 // Stable centimetre-scale contact for the main beach, independent of
 // frustum culling and projected blade width. The outer grove uses the
 // coarser root and litter attributes of the terrain everywhere.
 const rootBed=d.createTexture({size:[4096,2048],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:rootBed},rootDensity(m.grass),{bytesPerRow:4096},[4096,2048])
 const shaftLight=tex(512,512)
 let shaftX=NaN,shaftZ=NaN,shaftTime=-1
 const sandWet=d.createTexture({size:[288,40],format:"rg8unorm",usage:T.TEXTURE_BINDING|T.COPY_DST})
 let anti=true,aaColor,aaDepth,aaMirror,mirrorLevels,mirrorGroups
 let images=[],W=0,H=0,mirror,rDepth,paint,depth,bed
 // Keep the half-resolution mirror's original pixel grid. The extra
 // texels on each side include scenery just outside the primary frustum.
 const mirrorExtent=n=>n/2+2*max(2,Math.ceil(n/32))
 let scale=1,auto=true,changed=true,shadowDone=false
 function resize(){
   const limit=min(d.limits.maxTextureDimension2D,4096)
   const ratio=min(devicePixelRatio,limit/max(innerWidth,innerHeight))*scale
   W=canvas.width=max(2,2*floor(innerWidth*ratio/2));H=canvas.height=max(2,2*floor(innerHeight*ratio/2))
   for(let image of images)image.destroy()
   const rw=mirrorExtent(W),rh=mirrorExtent(H)
   // Colour premultiplied by coverage, including the clear pixels. The
   // two reduced levels retain thin highlights without mixing sky depths.
   const count=min(3,1+floor(Math.log2(min(rw,rh))))
   const mirrorImage=d.createTexture({size:[rw,rh],mipLevelCount:count,format:'rgba16float',usage:T.TEXTURE_BINDING|T.RENDER_ATTACHMENT})
   const multi=(format,w=W,h=H)=>d.createTexture({size:[w,h],format,sampleCount:4,usage:T.RENDER_ATTACHMENT})
   images=[mirrorImage,anti?multi('depth24plus',rw,rh):tex(rw,rh,true),tex(W,H),tex(W,H,true),tex(W,H)]
   mirrorLevels=Array.from({length:count},(_,baseMipLevel)=>mirrorImage.createView({baseMipLevel,mipLevelCount:1}))
   mirrorGroups=mirrorLevels.slice(0,-1).map(resource=>d.createBindGroup({layout:pipes.mirrorReduce.getBindGroupLayout(0),
     entries:[{binding:0,resource:{buffer:sets.R.ub}},{binding:6,resource},{binding:7,resource:clampSample}]}))
   ;[mirror,rDepth,paint,depth,bed]=images
   gi0=tex(W/2,H/2);gi1=tex(W/2,H/2);glow=tex(Math.ceil(W/4),Math.ceil(H/4));vis=tex(W/2,H/2);photo=tex(mode===2?W:1,mode===2?H:1);images.push(gi0,gi1,glow,vis,photo)
   if(anti){aaColor=multi('rgba16float');aaDepth=multi('depth24plus');aaMirror=multi('rgba16float',rw,rh);images.push(aaColor,aaDepth,aaMirror)}
   const resources=[null,atlas.createView({dimension:'2d-array'}),sample,shadow.createView(),cmp,bed.createView(),mirror.createView(),clampSample,paint.createView(),sandWet.createView(),air,noise,dome.createView(),sunAtlas.createView(),nearSdf,farSdf,null,null,glow.createView(),probes.createView(),vis.createView(),islandSdf,photo.createView(),fft.view,foam,packing.createView(),bores.createView(),soil,arbor,boughs,sediment.createView(),rind,{buffer:foamRafts},shaftLight.createView(),rootBed.createView(),{buffer:objects.wave},{buffer:objects.strikes},{buffer:objects.knots},capHistory.createView(),orbits.createView(),{buffer:capParams},{buffer:bayHeight}]
   for(let mode of ['S','D','R','B','A']){
    resources[16]=(mode==='B'?gi1:gi0).createView()
    resources[17]=(mode==='B'?gi0:gi1).createView()
    let store=groups[mode]={};resources[0]={buffer:sets[mode==='B'?'D':mode].ub}
    for(let [key,ids] of Object.entries(registry)){
      if(key==='mirrorReduce'||key==='cacheBlend')continue
      if(mode==='A'&&key!=='skyBake'&&key!=='sunFog')continue
      if(mode==='B'&&key!=='trace'&&key!=='post'&&key!=='photo')continue
      if((mode==='S')!==key.endsWith('S'))continue
      const bind=alt=>d.createBindGroup({layout:pipes[key].getBindGroupLayout(0),
         entries:ids.map(binding=>({binding,resource:binding===38&&alt?alt:resources[binding]}))})
      store[key]=bind()
      // Select the other pre-bound history without a 4.5 MiB copy per frame.
      if(mode==='D'&&ids.includes(38))store[key+'Alt']=bind(nextCaps.createView())
    }
   }
   changed=true;by('res').textContent=W+' × '+H+' · '+Math.round(scale*100)+'%'
 }
 const qs=timed?d.createQuerySet({type:'timestamp',count:22}):null
 const timing=timed?newBuffer(176,B.QUERY_RESOLVE|B.COPY_SRC):null
 const rb=timed?newBuffer(176,B.MAP_READ):null
 let pending=false,gpuMs=null,wetMs=null,metrics=[]
 let sampleNow=false,stamp=(a,b)=>sampleNow?{timestampWrites:{querySet:qs,beginningOfPassWriteIndex:a,endOfPassWriteIndex:b}}:{}
 function filterMirror(enc){
   for(let j=0;j<mirrorGroups.length;j++){
     const last=j===mirrorGroups.length-1
     const pass=enc.beginRenderPass({label:'Mirror footprint '+(j+1),
       ...(last&&sampleNow?{timestampWrites:{querySet:qs,endOfPassWriteIndex:15}}:{}),
       colorAttachments:[{view:mirrorLevels[j+1],loadOp:'clear',storeOp:'store'}]})
     pass.setPipeline(pipes.mirrorReduce);pass.setBindGroup(0,mirrorGroups[j]);pass.draw(3);pass.end()
   }
 }
 function opaque(enc,mode){
   const sh=mode==='S',r=mode==='R',set=sets[mode],aa=!sh&&anti
   const target=r?mirrorLevels[0]:bed.createView()
   let timestamps=sh?{}:stamp(16,17)
   if(r&&sampleNow)timestamps={timestampWrites:{querySet:qs,beginningOfPassWriteIndex:14}}
   const pass=enc.beginRenderPass({...timestamps,label:sh?'Sun depth':r?'Bay reflection':'Camp',
     colorAttachments:sh?[]:[{view:aa?(r?aaMirror:aaColor).createView():target,...(aa?{resolveTarget:target}:{}),
       loadOp:'clear',storeOp:aa?'discard':'store',clearValue:[0,0,0,r?0:1]}],
     depthStencilAttachment:{view:(sh?shadow:r?rDepth:aa?aaDepth:depth).createView(),
       depthLoadOp:'clear',depthClearValue:1,depthStoreOp:sh?'store':'discard'}})
   const draw=(name,...buffers)=>{
    let key=name+(sh?'S':aa?'AA':'');pass.setPipeline(pipes[key]);pass.setBindGroup(0,groups[mode][key])
    buffers.forEach((buf,i)=>pass.setVertexBuffer(i,buf))
   }
   const indexed=(buf,c=1)=>{pass.setIndexBuffer(buf,'uint32');pass.drawIndexed(buf.size/4,c)}
   if(!sh&&!r){draw('sky');pass.draw(3)}
   draw('ground',objects.mesh);pass.setIndexBuffer(objects.indices,'uint32')
   if(sh)pass.drawIndexed(m.reefStart)
   else{
    for(const r of set.ranges.land)pass.drawIndexed(r.n,1,r.start)
    draw('camp',objects.mesh)
    for(const r of set.ranges.camp)pass.drawIndexed(r.n,1,r.start)
    if(!r&&hypot(pos[0]-24,pos[1]+1.7,pos[2]+82)<52)
      pass.drawIndexed(objects.indices.size/4-m.reefStart,1,m.reefStart)
   }
   draw('stone',objects.peb,set.stones)
   let first=0,k=0
   for(let i=0;i<24;i++){
    let n=set.counts[i],verts=[456,240,108][floor(i/8)]
    if(n)pass.draw(verts,n,first,k)
    k+=n;first+=verts
   }
   if(mode==='D'&&(runs.length||showLoose)){
    draw('grit',objects.shingle)
    pass.setIndexBuffer(objects.quad,'uint32')
    for(let batch of runs)pass.drawIndexed(6,batch.n,0,0,batch.start)
    if(showLoose){
      pass.setVertexBuffer(0,objects.loose)
      pass.drawIndexed(6,looseSize/32)
    }
   }
   if(!sh){draw('wood',objects.wood);indexed(objects.quad,m.wood.length/12)}
   if(set.nearCount){draw('tree',set.trees);indexed(objects.quad,set.nearCount)}
   if(!sh&&set.count>set.nearCount){
    draw('stand',set.trees);pass.setIndexBuffer(objects.quad,'uint32')
    pass.drawIndexed(6,set.count-set.nearCount,0,0,set.nearCount)
   }
   if(mode==='D'&&visibleGrass){
    draw('blade',grass.buffer)
    if(grass.nearCount)indexed(objects.nearBlades,grass.nearCount)
    if(visibleGrass>grass.nearCount){
     pass.setIndexBuffer(objects.blades,'uint32')
     pass.drawIndexed(30,visibleGrass-grass.nearCount,0,0,grass.nearCount)
    }
   }
   pass.end()
 }
 let pos,yaw,pitch,fov,selected,paused=false,dirty=true,exposure=1,rate=1,keys=new Set(),inflight=0,skip=0
 const drone=makeDrone(terrain)
 const isDrone=()=>selected===droneIndex
 function publishDrone(){
   const pose=drone.pose()
   pos=pose.pos;yaw=pose.yaw;pitch=pose.pitch;fov=pose.fov;changed=true
   const range=pose.distance<10?pose.distance.toFixed(2):pose.distance.toFixed(1)
   by('droneInfo').textContent=range+' m range · '+pose.clearance.toFixed(1)+' m clearance'
 }
 const cancelLook=bindLook(canvas,isDrone,drone,publishDrone,
   (dx,dy)=>{yaw+=dx*.0029;pitch=max(-1.569,min(1.55,pitch-dy*.0029));changed=true},
   delta=>{
     fov=max(.33,min(1.44,fov*Math.exp(delta*.0008)))
     if(isDrone())drone.lens(fov)
     changed=true
   })
 const markView=makeViewBar(by,shots,choose)
 function choose(j){
   cancelLook()
   selected=j
   const [,eye,target,angle]=shots[j]
   by('droneInfo').hidden=!isDrone()
   if(isDrone()){
     drone.reset(eye,target,angle)
     publishDrone()
   }else{
     const dir=norm(sub(target,eye))
     pos=eye.slice();yaw=atan2(dir[0],-dir[2]);pitch=Math.asin(dir[1]);fov=angle;changed=true
   }
   markView(j)
 }
 by('msaa').onchange=e=>{anti=e.target.checked;dirty=true}
 let ao=4,power=1.17,rayGI=1,solo=0,probeAge=-100
 by('ao').onchange=e=>{ao=+e.target.value}
 by('strength').oninput=e=>power=+e.target.value
 by('rayGI').onchange=e=>{rayGI=+e.target.value;invalidate()}
 by('solo').onchange=e=>solo=+e.target.checked
 let id=1,snow=0,hour,cover,rain,wind,haze,wet=.04,mode=0,grade=1,bloom=.22,accum=0,envAge=-100,envDirty=true
 // Exact integral of a first-order wind response. Changing a preset
 // does not teleport the gust field or rewind its oscillators.
 let windRun=0,canopyWind=0,windAt=-1
 function carryWind(now,speed){
   if(windAt<0){canopyWind=speed;windAt=0}
   const dt=Math.max(0,now-windAt),tau=.67
   const change=(speed-canopyWind)*(-Math.expm1(-dt/tau))
   windRun+=speed*dt-tau*change
   windAt=now;canopyWind+=change
 }
 let trim=1,foamView=0,entrainment=1,halfLife=3.5,targetWave=-1
 function updateSea(){
    const wave=waveForcing(wind,rain,trim)
    if(wave!==targetWave){sim.postMessage({wave});targetWave=wave}
    by('windSpeed').textContent=wind.toFixed(1)+' m/s'
 }
 const controls=['hour','cover','rain','wind','haze','snow']
 const sound=makeMlaskaSound()
 let soundOn=false,volumeLevel=.8
 function indicateAudio(){
   by('audio').textContent='Sound '+sound.status().toLowerCase()
   by('audio').setAttribute?.('aria-pressed',String(soundOn))
 }
 by('audio').onclick=async()=>{
   soundOn=!soundOn
   const result=sound.enable(soundOn)
   indicateAudio()
   await result
   soundOn=!['Off','Unavailable'].includes(sound.status())
   indicateAudio()
 }
 by('volume').oninput=e=>volumeLevel=+e.target.value
 const picker=makeWeatherPicker(by,preset,value=>{
   by('hour').value=value
   by('hour').oninput()
 })
 function showClock(){picker.update(id,hour,cover,rain,wind,haze,snow)}
 function invalidate(){
   envDirty=changed=true;shadowDone=false;accum=0
   metrics.length=history.length=0
 }
 function preset(i){
   id=i;[hour,cover,rain,wind,haze]=climates[i]
   wet=climates[i][5];snow=climates[i][7];showClock()
   controls.forEach((name,j)=>by(name).value=name==='snow'?snow:climates[i][j])
   by('climate').value=String(i);updateSea()
   invalidate()
 }
 by('climate').onchange=e=>preset(+e.target.value)
 for(let name of controls)by(name).oninput=()=>{
   ;[hour,cover,rain,wind,haze,snow]=controls.map(n=>+by(n).value);showClock();updateSea()
   invalidate()
 }
 by('grade').onchange=e=>grade=+e.target.value
 by('bloom').oninput=e=>bloom=+e.target.value
 function setMode(x){
   if((x===2)!==(mode===2))dirty=true
   mode=x;by('mode').value=String(x);invalidate()
   by('pause').textContent=x===2?'Resume live':paused?'Play':'Pause'
   by('test').disabled=x===2
   by('progress').textContent=x===2?'Accumulating light…':''
 }
 by('mode').onchange=e=>setMode(+e.target.value)
 choose(1)
 for(let key of ['grade','ao','strength','solo','bloom']){
   const el=by(key),event=['bloom','strength'].includes(key)?'oninput':'onchange',fn=el[event]
   el[event]=e=>{fn(e);accum=0}
 }
 const freeze=()=>{if(trial)return;if(mode===2){paused=false;setMode(1);return}paused=!paused;by('pause').textContent=paused?'Play':'Pause'}
 by('pause').onclick=freeze
 const toggle=()=>{picker.close();by('controls').hidden=!by('controls').hidden}
 by('more').onclick=toggle
 by('close').onclick=toggle
 by('scale').onchange=e=>{auto=e.target.value==='auto';scale=auto?1:+e.target.value;dirty=true}
 by('exposure').oninput=e=>{exposure=+e.target.value;changed=true}
 by('speed').oninput=e=>{rate=+e.target.value}
 by('wave').onchange=e=>{trim=+e.target.value;updateSea()}
 by('foamView').onchange=e=>{foamView=+e.target.value;changed=true;accum=0}
 function syncFilm(){
   sim.postMessage({entrainment,halfLife})
   by('airGain').textContent=entrainment.toFixed(2)+'×'
   by('life').textContent=halfLife.toFixed(1)+' s'
 }
 by('entrainment').oninput=e=>{entrainment=+e.target.value;syncFilm()}
 by('halfLife').oninput=e=>{halfLife=+e.target.value;syncFilm()}
 syncFilm()
 by('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){by('status').textContent='Fullscreen unavailable'}}
 addEventListener('keydown',e=>{
   if(e.code==='Escape'){picker.close(true);by('controls').hidden=true;return}
   if(/INPUT|SELECT/.test(e.target.tagName)||e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
   if(e.code==='Space')e.preventDefault()
   if(e.repeat)return
   keys.add(e.code)
   if(/^(Digit[0-9]|Key[A-Z])$/.test(e.code)){
     const view=viewKeys.indexOf(e.code.slice(-1))
     if(view>=0)choose(view)
   }
   if(e.code==='KeyZ'&&isDrone()){drone.overhead();publishDrone()}
   if(e.code==='KeyV')by('audio').click()
   if(e.code==='Space')freeze()
   if(e.code==='KeyH'){picker.close();by('hud').hidden=!by('hud').hidden}
   if(e.code==='KeyM')toggle()
   if(e.code==='KeyF')by('full').click()
   if(e.code==='Home')choose(selected)
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 addEventListener('blur',()=>{keys.clear();cancelLook()})
 addEventListener('resize',()=>dirty=true)
 let fps=0,history=[],lastDraw=0,windowStart=0,drawn=0,moved=0,mirrored=0,simStart=0
 let trial=null,nextAdjust=0,lastAuto=0,total=0
 preset(1)
 const stat=(a,k)=>a.length?[...a].sort((a,b)=>a-b)[Math.ceil(a.length*k)-1]:null
 const ms=x=>x==null?'—':x.toFixed(2)+' ms'
 by('test').onclick=()=>{
  if(trial||mode===2)return
  picker.close()
  trial={started:performance.now(),audit:frameAudit(),gpu:[],interval:[],parts:{opaque:[],reflection:[],spectrum:[],orbitMap:[],capStep:[],water:[],sky:[],cloudShadow:[],probeRefresh:[],occlusion:[]},tick:state.tick,solved:clock.solved,resolution:[W,H],speed:rate,view:shots[selected][0],startSkip:skip}
  by('test').disabled=true;by('test').textContent='Measuring…';by('status').textContent='20 second capture · resolution locked'
  for(let k of ['speed','scale','wave','entrainment','halfLife','foamView','exposure','mode','grade','ao','rayGI','solo','msaa','strength','climate','bloom',...controls])by(k).disabled=true
 }
 function endTest(now){
  const a=trial;trial=null
  let span=(now-a.started)*.001
  const pace=a.audit.report(stat)
  const report={label:'Mlaska 18',startup:bootData.stats,adaptiveBay:{worker:bayGrid.threaded,refinedCells:bayGrid.refinedCells,extraVertices:bayGrid.vertexCount-m.sea.length/4},surfaceIntervals:[grid.columns,grid.rows],submittedTriangles:Object.fromEntries(Object.entries(sets.D.ranges).map(([k,v])=>[k,v.reduce((a,x)=>a+x.n/3,0)])),nearCrowns:sets.D.nearCount,farCrowns:sets.D.count-sets.D.nearCount,grassTufts:visibleGrass,nearTufts:grass.nearCount,shingle:m.shingle.length/8,mobile:looseSize/32,lastMoving:state.active,displacedAtRest:state.deposited,belowMinus2m:state.offshore,visiblePebbles,reef:m.rawRocks,cycles,sound:sound.status(),snow,anti,mode,grade,ao,power,rayGI,solo,hour,cover,rain,wind,haze,wet,bloom,paused,adapter:adapter.info?.description||adapter.info?.architecture||'WebGPU',viewAtStart:a.view,seconds:span,renderPixels:a.resolution,simRate:a.speed,solverStepsPerSecond:(clock.solved-a.solved)/span,displayedTicksPerSecond:(state.tick-a.tick)/span,pacing:pace,skips:skip-a.startSkip,medianFrameMs:stat(a.interval,.5),p95FrameMs:stat(a.interval,.95),gpuP95Ms:stat(a.gpu,.95),gpuMedianMs:stat(a.gpu,.5),frames:pace.draws,volume:state.mass,roll:state.roll,splashJets:drops,secondaryBirths:jets.secondary,airLitres:state.air,rafts:state.rafts,inlet:state.inlet,targetWave,entrainment,halfLife,foamView,gpuPassMs:Object.fromEntries(Object.entries(a.parts).map(([key,arr])=>[key,{samples:arr.length,median:stat(arr,.5),p95:stat(arr,.95)}])),gpuSamples:a.gpu,intervalMs:a.interval}
  by('status').textContent='Frame p95 '+ms(report.p95FrameMs)+' · GPU p95 '+ms(report.gpuP95Ms)+' · '+pace.mirrorDraws+'/'+pace.aboveWater+' mirrors · '+pace.heldAnimationFrames+' holds · '+report.skips+' skipped'
  const link=by('json');if(link.href)URL.revokeObjectURL(link.href)
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));link.hidden=false
  by('test').disabled=false;by('test').textContent='Measure 20 s'
  for(let k of ['speed','scale','wave','entrainment','halfLife','foamView','exposure','mode','grade','ao','rayGI','solo','msaa','strength','climate','bloom',...controls])by(k).disabled=false
 }
 function flat(enc,key,target,group='D',column=-1){
  const id={skyBake:4,sunFog:6,lightCache:8,occlusion:10,orbitMap:18,capStep:20}[key]
  const pass=enc.beginRenderPass({label:key,...(id?stamp(id,id+1):{}),colorAttachments:[{view:target.createView(),loadOp:column>0?'load':'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
  if(column>=0){
    if(key==='lightCache')pass.setScissorRect(0,column*32,96,32)
    else pass.setScissorRect(96*column,0,96,320)
  }
  pass.setPipeline(pipes[key]);pass.setBindGroup(0,groups[group][key==='capStep'&&capSide?key+'Alt':key]);pass.draw(3);pass.end()
 }
 // Publish only finished atlas pairs. Move from the previous published value
 // to the new value over simulation time, with exactly one final replacement.
 function cachePair(source,dest){
   const group=d.createBindGroup({layout:pipes.cacheBlend.getBindGroupLayout(0),
     entries:[{binding:0,resource:{buffer:sets.D.ub}},{binding:6,resource:source.createView()}]})
   return {group,view:dest.createView()}
 }
 const skyPairs=[cachePair(incomingSky,dome),cachePair(incomingSun,sunAtlas)]
 const probePairs=[cachePair(pendingProbes,probes)]
 function fadeCache(enc,pairs,fade){
   if(!fade||seconds<=fade.last)return fade
   const amount=min(1,(seconds-fade.last)/(fade.end-fade.last))
   for(const {group,view} of pairs){
     const p=enc.beginRenderPass({label:'Lighting cache transition',colorAttachments:[{view,loadOp:'load',storeOp:'store'}]})
     p.setPipeline(pipes.cacheBlend);p.setBindGroup(0,group)
     p.setBlendConstant([amount,amount,amount,amount]);p.draw(3);p.end()
   }
   fade.last=seconds
   return amount>=1?null:fade
 }
 function radical(i,b){
  let a=0,f=1
  while(i>0){f/=b;a+=f*(i%b);i=floor(i/b)}
  return a
 }
 function draw(now){
  if(failed)return
  requestAnimationFrame(draw)
  // Backpressure applies to the whole image. Accumulate elapsed wall time
  // until the next submitted draw, with a 60 ms cap after tab suspension.
  if(inflight>=2){skip++;return}
  if(dirty){resize();dirty=false}
  const dtDraw=lastDraw?now-lastDraw:0
  if(dtDraw>0){
   if(trial&&lastDraw>=trial.started&&now-trial.started<20000)trial.interval.push(dtDraw)
   history.push(dtDraw);if(history.length>180)history.shift()
  }
  lastDraw=now
  if(trial&&now-trial.started>=20000)endTest(now)
  if(keys.size){
   const key=k=>+keys.has('Key'+k),a=key('W')-key('S'),b=key('D')-key('A'),c=key('E')-key('Q')
   let speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?22:keys.has('ControlLeft')?1.05:4.4)*min(.06,dtDraw*.001)
   if(isDrone()&&(a||b||c)){
    drone.move(speed*a,speed*b,speed*c);publishDrone()
   }else if(a||b||c){
    pos[0]=max(-182,min(154,pos[0]+speed*(a*sin(yaw)+b*cos(yaw))))
    pos[2]=max(-216,min(120,pos[2]+speed*(-a*cos(yaw)+b*sin(yaw))))
    pos[1]=max(-16,terrain(pos[0],pos[2])+.18,min(173,pos[1]+speed*c));changed=true
   }
  }
  const steps=paused||mode===2?0:min(60,dtDraw)*.2*rate
  const tick=clock.advance(steps)
  const advanced=tick!==lastTick
  if(bayGrid.fit(...pos)||changed||advanced)accum=0
  if(advanced){
    const elapsed=lastTick<0?0:(tick-lastTick)/200
    lastTick=tick;seconds=tick/200
    wet=mix(wet,sat(rain*3.2),1-exp(-elapsed*(rain>.02?.38:.044)))
    state=sampleShore(clock.lower,clock.upper,tick)
    jets.emit(state);drops=jets.count
    panels=grid.fit(new Float32Array(state.buffer,0,objects.wave.size/4),state.sites)
    q.writeBuffer(objects.knots,0,grid.knots,0,2052+panels)
    q.writeBuffer(objects.wave,0,state.buffer,0,objects.wave.size)
    q.writeBuffer(objects.strikes,0,state.sites)
    q.writeBuffer(bayHeight,0,state.swell)
    q.writeBuffer(foamRafts,0,state.buffer,objects.wave.size+40*288+looseSize,foamRafts.size)
    q.writeTexture({texture:sandWet},bedsheet(state.buffer),{bytesPerRow:576},[288,40])
    q.writeTexture({texture:sediment},new Uint8Array(state.buffer,state.buffer.byteLength-32768),{bytesPerRow:256},[128,128])
    if(drops)q.writeBuffer(objects.mist,0,mistArray,0,drops*8)
  }
  if((changed||advanced)&&hypot(...pos)<37)
    q.writeBuffer(objects.loose,0,state.buffer,objects.wave.size+40*288,looseSize)
  const front=[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)]
  carryWind(seconds,wind)
  sound.update({seconds,hour,cover,rain,snow,wind,windRun,wet,eye:pos,front,surge:state.surge,stones:state.stones,paused:paused||mode===2,volume:volumeLevel})
  if(mode===2&&accum===128){
   by('fps').textContent='Still';by('motion').textContent='0 / 0';by('simSpeed').textContent='0.00×';windowStart=0;lastDraw=0
   return
  }
  let dir=front
  const met=weatherState(id,hour,cover,rain,wind,haze,wet,seconds,mode,grade,accum,bloom,snow)
  const fresh=mode===2&&accum<128
  const params=reflected=>{
   const out=new Float32Array([...camera(pos,dir,fov,W/H,seconds,W,H,exposure,reflected),...met,ao,power,rayGI,solo+(anti?0:2),snow,nightFactor(hour,snow),hour,max(0,-pos[1]),foamView,canopyWind,halfLife,windRun])
   if(mode===2){
    const j=min(128,accum+1),dx=(radical(j,2)*2-1)/W,dy=(radical(j,3)*2-1)/H
    for(let i=0;i<16;i+=4){out[i]+=dx*out[i+3];out[i+1]+=dy*out[i+3]}
    for(let i=0;i<3;i++)out[28+i]-=dx*out[23]*out[20+i]+dy*out[27]*out[24+i]
   }
   if(reflected){
    // Expand after Still jitter so the projected subpixel offset stays
    // identical. Culling, sky rays and geometry must all see the guard.
    const sx=.5*W/mirror.width,sy=.5*H/mirror.height
    for(let i=0;i<16;i+=4){out[i]*=sx;out[i+1]*=sy}
    out[23]/=sx;out[27]/=sy
    out[32]/=sx;out[33]/=sy
   }
   return out
  }
  const mat=params(false)
  q.writeBuffer(sets.D.ub,0,mat)
  const enc=d.createCommandEncoder()
  sampleNow=timed&&!pending&&[0,3,7,10,13,16].includes(total%19)&&shadowDone
  if(sampleNow){const t=enc.beginComputePass({timestampWrites:{querySet:qs,beginningOfPassWriteIndex:0}});t.end()}
  if(!skyEye||hypot(...sub(pos,skyEye))>42)envDirty=true
  let bakeNow=envDirty,skyWork=envDirty
  if(envDirty){
   flat(enc,'skyBake',dome);flat(enc,'sunFog',sunAtlas)
   envAge=seconds;envDirty=false;slice=0;skyEye=pos.slice();skyBlend=null
  }else if(skyBlend){
   skyBlend=fadeCache(enc,skyPairs,skyBlend)
  }else if(mode!==2&&!paused&&(slice||seconds-envAge>=.12)){
   skyWork=true
   if(slice===0){q.writeBuffer(sets.A.ub,0,mat);skyTime=seconds;skyEye=pos.slice()}
   flat(enc,'skyBake',incomingSky,'A',slice++)
   if(slice===12){
    flat(enc,'sunFog',incomingSun,'A')
    skyBlend={last:seconds,end:seconds+.10}
    envAge=skyTime;slice=0;bakeNow=true
   }
  }
  const spectrumUpdated=fft.update(enc,seconds,wind,sampleNow?qs:null)
  if(spectrumUpdated){
   const gap=seconds-lastSeaTime
   const reset=lastSeaTime<0||gap<0||gap>.5
   capValues[0]=reset ? .15 : gap
   capValues[1]=reset?1:0
   capValues[2]=entrainment
   q.writeBuffer(capParams,0,capValues)
   flat(enc,'orbitMap',orbits)
   flat(enc,'capStep',capSide?capHistory:nextCaps)
   capSide^=1
   lastSeaTime=seconds
  }
  const wasLit=shadowDone
  if(!shadowDone){const light=new Float32Array(mat);light[35]=0;q.writeBuffer(sets.S.ub,0,light);cull('S',light);opaque(enc,'S');shadowDone=true}
  // Illuminate into a distinct atlas. Each ray hit gathers the previously
  // published indirect radiance. Publish a whole atlas after all 12 slices.
  if(!wasLit)giBlend=null
  if(giBlend)giBlend=fadeCache(enc,probePairs,giBlend)
  const needGI=!!rayGI&&!giBlend&&(!wasLit||lightSlice>0||seconds-probeAge>(cycles<3?.06:.72))
  let litChange=false
  if(needGI){
    if(!wasLit){
     lightSlice=cycles=0
     enc.beginRenderPass({colorAttachments:[{view:probes.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]}).end()
     flat(enc,'lightCache',pendingProbes)
     litChange=true
    }else{
     flat(enc,'lightCache',pendingProbes,'D',lightSlice++)
     if(lightSlice===12){lightSlice=0;litChange=true}
    }
    if(litChange){
     if(wasLit)giBlend={last:seconds,end:seconds+.12}
     else enc.copyTextureToTexture({texture:pendingProbes},{texture:probes},[96,384,1])
     probeAge=seconds;cycles++
    }
  }
  // The light field is never drawn above water. During a paused dive,
  // reuse it until a world-grid crossing or a lighting change.
  if(pos[1]<0){
   const x=floor(mat[16]+.5),z=floor(mat[18]+.5)
   if(x!==shaftX||z!==shaftZ||seconds!==shaftTime||spectrumUpdated||!wasLit||bakeNow){
    flat(enc,'shaftLight',shaftLight)
    shaftX=x;shaftZ=z;shaftTime=seconds
   }
  }else shaftTime=-1
  // One camera sample drives both views and the FFT above. Reuse conservative
  // visibility lists when parked, never the animated colour/depth buffers.
  const mr=pos[1]>=0?params(true):null
  if(mr){
    q.writeBuffer(sets.R.ub,0,mr)
    if(changed)cull('R',mr)
    opaque(enc,'R')
    filterMirror(enc)
  }
  if(changed)cull('D',mat)
  opaque(enc,'D')
  changed=false
  enc.copyTextureToTexture({texture:bed},{texture:paint},[W,H,1])
  let pass=enc.beginRenderPass({label:'STING · moving shore',...stamp(1,2),colorAttachments:[{view:paint.createView(),loadOp:'load',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}})
  for(let [name,buffer,idx,instances] of [['sea',objects.sea,objects.wi,1],['breaker',null,objects.surf,panels],['spray',objects.mist,objects.strands,drops]]){
   if(!instances)continue
   pass.setPipeline(pipes[name]);pass.setBindGroup(0,groups.D[capSide&&name!=='spray'?name+'Alt':name]);if(buffer)pass.setVertexBuffer(0,buffer);pass.setIndexBuffer(idx,'uint32')
   if(name==='sea'){bayGrid.draw(pass,sets.D.ranges.bay)}
   else pass.drawIndexed(idx.size/4,instances)
  }
  pass.end()
  if(ao)flat(enc,'occlusion',vis)
  flat(enc,'glare',glow)
  let side='D'
  if(mode===2){
   const sample=min(accum,127)
   side=sample%2?'B':'D'
   if(accum<128){
     flat(enc,'trace',side==='D'?gi1:gi0,side)
     accum++
     by('progress').textContent='Still · '+accum+' / 128 spp'
   }
  }
  if(fresh){
    const p=enc.beginRenderPass({label:'Accumulate subpixels',colorAttachments:[{view:photo.createView(),loadOp:accum===1?'clear':'load',storeOp:'store',clearValue:[0,0,0,0]}]})
    p.setPipeline(pipes.photo);p.setBindGroup(0,groups[side].photo)
    p.setBlendConstant([1/accum,1/accum,1/accum,1/accum]);p.draw(3);p.end()
  }
  pass=enc.beginRenderPass({label:'Finish',...(sampleNow?{timestampWrites:{querySet:qs,endOfPassWriteIndex:3}}:{}),colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',clearValue:[0,0,0,1],storeOp:'store'}]})
  const end=mode===2?'present':'post'
  pass.setPipeline(pipes[end]);pass.setBindGroup(0,mode===2?groups.D.present:groups[side].post);pass.draw(3);pass.end()
  if(sampleNow){enc.resolveQuerySet(qs,0,22,timing,0);enc.copyBufferToBuffer(timing,0,rb,0,176)}
  q.submit([enc.finish()]);inflight++;total++;drawn++
  if(advanced)moved++
  if(mr)mirrored++
  if(trial)trial.audit.record(mat,mr,pos[1]<0,seconds,clock.solved,steps)
  q.onSubmittedWorkDone().then(()=>inflight--).catch(fatal)
  if(sampleNow){
   pending=true;let capture=trial
   const sampledAO=ao>0
   rb.mapAsync(GPUMapMode.READ).then(()=>{
    let t=new BigUint64Array(rb.getMappedRange())
    if(t[3]>t[0]&&t[2]>=t[1]){
      gpuMs=Number(t[3]-t[0])*1e-6;wetMs=Number(t[2]-t[1])*1e-6
      metrics.push(gpuMs);if(metrics.length>120)metrics.shift()
      if(capture&&capture===trial){
       capture.gpu.push(gpuMs);capture.parts.water.push(wetMs)
       for(const [key,i,used] of [['opaque',16,true],['reflection',14,!!mr],['spectrum',12,spectrumUpdated],['orbitMap',18,spectrumUpdated],['capStep',20,spectrumUpdated],['sky',4,skyWork],['cloudShadow',6,bakeNow],['probeRefresh',8,needGI],['occlusion',10,sampledAO]]){
         if(used&&t[i+1]>=t[i])capture.parts[key].push(Number(t[i+1]-t[i])*1e-6)
       }
      }
    }
    rb.unmap();pending=false
   }).catch(fatal)
  }
  if(!windowStart){windowStart=now;simStart=seconds;drawn=moved=mirrored=0;by('splash').hidden=true;nextAdjust=now+2000}
  if(now-windowStart>460){
   const hz=1000/(now-windowStart)
   fps=drawn*hz
   by('motion').textContent=Math.round(moved*hz)+' / '+Math.round(mirrored*hz)
   by('simSpeed').textContent=((seconds-simStart)*hz).toFixed(2)+'×'
   drawn=moved=mirrored=0;windowStart=now;simStart=seconds
   by('fps').textContent=Math.round(fps)+' FPS'
   by('gpu').textContent=ms(stat(metrics,.95))
   by('dt').textContent=ms(stat(history,.95))
   by('wt').textContent=ms(wetMs)
   const litres=x=>x<1?x.toFixed(2):x.toFixed(1)
   by('stocks').textContent=[state.air.fine+state.air.coarse,state.air.wet,state.air.drained].map(litres).join(' / ')
   by('forcing').textContent=state.inlet.toFixed(2)+'× → '+targetWave.toFixed(2)+'×'
   by('solver').textContent=floor(state.tick).toLocaleString('en')+' · '+state.roll.large+' folds'
   by('rafts').textContent=state.rafts.components.toLocaleString('en')+' / '+state.rafts.active.toLocaleString('en')
   by('stones').textContent=state.active.toLocaleString('en')+' / '+(looseSize/32).toLocaleString('en')
   indicateAudio()
   by('spray').textContent=drops+' · '+visibleTrees.toLocaleString('en')
   if(trial)by('test').textContent=Math.ceil(20-(now-trial.started)*.001)+' s left'
  }
  if(auto&&mode!==2&&!trial&&now>=nextAdjust&&history.length>40){
   let val=metrics.length>16?stat(metrics,.95):stat(history,.5)
   const over=timed?val>8.13:(val>9.8&&val<15||val>18.7||skip>lastAuto+2)
   const under=timed?val<5.34:val<8.67
   let target=max(.55,min(1,scale+(over?-.075:under ? .05 : 0)))
   if(abs(target-scale)>.001){scale=target;dirty=true;history.length=metrics.length=0}
   lastAuto=skip;nextAdjust=now+1800
  }
 }
 requestAnimationFrame(draw)
}
boot().catch(fatal)
