// Mlaska / Residen3d Ridge WebGPU integration
let relief
const by=id=>document.getElementById(id)
function decode(s){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
 const bytes=new Uint8Array(3*(s.length/4)-(s.endsWith('==')?2:s.endsWith('=')?1:0))
 for(let i=0,k=0;i<s.length;i+=65536){
   const block=atob(s.slice(i,i+65536))
   for(let j=0;j<block.length;j++)bytes[k++]=block.charCodeAt(j)
 }
 return bytes
}
async function loadAsset(key){
 const bytes=await unpack(assets[key])
 return ML_PHONE&&!ML_PACK_PHONE?phoneAsset(key,bytes):bytes
}
async function unpack(asset){
 let stream
 if(typeof asset==='string')stream=new Blob([decode(asset)]).stream()
 else{
   if(location.protocol==='file:')throw Error('Open Start-Mlaska.cmd or run node serve.cjs for the repository edition. The portable Camp-Mlaska-12.1.html works directly.')
   const r=await fetch(asset.src)
   if(!r.ok)throw Error('Could not load '+asset.src+' ('+r.status+')')
   stream=r.body
 }
 return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
const progress=msg=>by('message').textContent=msg
function restartSafely(){
 const url=new URL(location.href)
 url.searchParams.set('profile','safe')
 if(url.href===location.href)location.reload()
 else location.replace(url.href)
}
let failed=false
let stage='WebGPU',stopWork=()=>{},completed=0
function fatal(e){
 if(failed)return
 failed=true
 stopWork()
 by('splash').hidden=false;by('wheel').hidden=true
 const msg=e?.message||String(e)
 progress(stage+' · '+msg)
 const recovery=by('retry')
 if(ML_PHONE&&navigator.gpu){
  recovery.hidden=false
  recovery.onclick=restartSafely
 }
 console.error(e)
}
function makeWorker(js){let url=URL.createObjectURL(new Blob([js],{type:'text/javascript'})),w=new Worker(url);URL.revokeObjectURL(url);w.onerror=e=>fatal(Error(e.message||'Worker unavailable. Try localhost.'));return w}
// One deterministic birth stream per contact and lane. Short solver
// batches interpolate sites in chart space before the beach is curved.
// The clock stays on the liquid tick even when a draw is skipped.
function shoreJets(){
 const data=new Float32Array(6144*8)
 let count=0,last=-1,previous=null
 const rocks=[[-8,-1.52,.18,.043],[-4,-.77,.145,.036],[-1,-1.184,.20,.049],[1.6,-.66,.124,.033],[5.7,-1.21,.174,.044]]
 const {sqrt,min,max,abs,cos,sin}=Math
 const sat=x=>min(1,max(0,x)),mix=(a,b,f)=>a+(b-a)*f
 let seed=1
 const next=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
 function jet(x,y,u,t,vx,vy,vu,r){
  if(count*8>=data.length)return
  const m=count++*8
  data[m]=x;data[m+1]=y;data[m+2]=u-.008*x*x;data[m+3]=t
  data[m+4]=vx;data[m+5]=vy;data[m+6]=vu-.016*x*vx;data[m+7]=r
 }
 function emit(sample){
  const now=sample.tick,sites=sample.sites
  if(now<=last)return
  let n=0
  for(let j=0;j<count;j++){
   const k=j*8,t=now*.005-data[k+3]
   if(t>.58||t>.122+.199*data[k+5])continue
   if(n!==j)data.copyWithin(n*8,k,k+8)
   n++
  }
  count=n
  if(!previous)previous=sites
  for(let tick=max(last+1,now-9);tick<=now;tick++){
   const f=last<0?1:(tick-last)/(now-last),time=tick*.005
   for(let row=2;row<38;row++)for(let slot=0;slot<4;slot++){
    const m=row*24+slot*6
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
 return {data,emit,get count(){return count}}
}
// A tensor-product split keeps both sides of every edge on identical
// knots. Publish one tiny schedule for the entire strip. The source
// solver's 513 samples and 40 lanes remain the conserved state.
function shoreGrid(phone=false,safe=false){
 const knots=new Uint32Array(3072),cuts=new Uint8Array(512),bands=new Uint8Array(40)
 const follow=new Float32Array(513)
 const {abs,max,sqrt,min}=Math
 let columns=0,rows=0
 function fit(s,sites){
  cuts.fill(1);bands.fill(4)
  for(let j=0;j<=40;j++){
   const base=j*513*8
   let arc=s[base+2],oldZ=1,oldY=0,lat=4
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
      if(pressure>.72)lat=12
      else if(pressure>.28&&lat<8)lat=8
    }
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
   if(j<40){
    for(let m=24*j;m<24*j+24;m+=6)if(sites[m+3]>.24)lat=max(lat,8)
    bands[j]=max(lat,bands[j])
   }
   if(j>0)bands[j-1]=max(bands[j-1],lat)
  }
  // Cap both axes without changing the common knots on patch edges.
  if(phone){
   for(let i=0;i<512;i++)cuts[i]=cuts[i]===4?2:1
   for(let j=0;j<40;j++)bands[j]=!safe&&bands[j]===12?4:2
  }
  columns=rows=0
  for(let i=0;i<512;i++)for(let k=0;k<cuts[i];k++)knots[2+columns++]=i*4+k*4/cuts[i]
  for(let j=0;j<40;j++)for(let k=0;k<bands[j];k++)knots[2052+rows++]=j*24+k*24/bands[j]
  const u=Math.ceil(columns/16),v=Math.ceil(rows/8)
  knots.fill(512*4,2+columns,3+u*16)
  knots.fill(40*24,2052+rows,2053+v*8)
  knots[0]=u;knots[1]=v
  return u*v
 }
 return {knots,cuts,bands,fit,get rows(){return rows},get columns(){return columns}}
}

async function boot(){
 const canvas=by('bay'),gpu=navigator.gpu
 if(!gpu)throw Error('This scene requires WebGPU. Open the HTML in a WebGPU browser using HTTPS or the downloaded file. In-app previews may disable GPU access.')
 if(ML_PHONE){
   by('safe').hidden=!!ML_SAFE
   by('safe').onclick=restartSafely
   by('retry').onclick=restartSafely
   if(!ML_SAFE)setTimeout(()=>{if(!completed)by('retry').hidden=false},15000)
 }
 const adapter=await gpu.requestAdapter({powerPreference:'high-performance'})
 if(!adapter)throw Error('WebGPU found no compatible device. Check GPU acceleration or use the included localhost launcher.')
 const time=!ML_PHONE&&adapter.features.has('timestamp-query')
 let d
 try{d=await adapter.requestDevice({requiredFeatures:time?['timestamp-query']:[]})}catch(e){
  if(!time)throw e
  d=await (await gpu.requestAdapter({powerPreference:'high-performance'})).requestDevice()
 }
 const timed=time&&d.features.has('timestamp-query')
 d.onuncapturederror=e=>fatal(e.error)
 d.lost.then(info=>{if(info.reason!=='destroyed')fatal(Error('GPU device lost. '+(info.message||'The browser reset the device.')))})
 const ctx=canvas.getContext('webgpu'),fmt=gpu.getPreferredCanvasFormat(),T=GPUTextureUsage,B=GPUBufferUsage,q=d.queue
 ctx.configure({device:d,format:fmt,alphaMode:'opaque'})
 const registry={},pipes={},groups={},jobs=[]
 if(ML_PHONE){
   pendingBoot(true)
   by('fps').textContent=ML_SAFE?'Safe':'Phone'
   by('splashMode').textContent=ML_SAFE?'Phone  /  Safe mode':'Phone  /  Live water'
 }
 stage='Compiling shaders'
 const mod=d.createShaderModule({code:wgsl.replace('const PHONE=false;',ML_PHONE?'const PHONE=true;':'const PHONE=false;'),label:'Mlaska · surf and coast'})
 const shaderCheck=mod.getCompilationInfo().then(info=>{for(let m of info.messages)if(m.type==='error')throw Error('Shader line '+m.lineNum+' · '+m.message)})
 function pipeline(key,v,f,layout,bindings){
  if(ML_PHONE&&(key.endsWith('AA')||['lightCache','photo','present','trace','tree'].includes(key)))return
  let loc=0
  const buffers=layout.map(([stepMode,ns])=>{
    let bytes=0
    let attributes=ns.map(n=>{const a={shaderLocation:loc++,offset:bytes,format:'float32x'+n};bytes+=n*4;return a})
    return {arrayStride:bytes,stepMode,attributes}
  })
  const target={format:key==='post'||key==='present'?fmt:'rgba16float'}
  if(key==='photo')target.blend={color:{srcFactor:'constant',dstFactor:'one-minus-constant'},alpha:{srcFactor:'one',dstFactor:'zero'}}
  if(key==='spray')Object.assign(target,{writeMask:7,blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'zero'}}})
  const desc={label:key,layout:'auto',vertex:{module:mod,entryPoint:v,buffers},fragment:{module:mod,entryPoint:f,targets:(f==='shadeDepth'||f==='treeDepth')?[]:[target]},primitive:{topology:'triangle-list'}}
  if(!['post','present','photo','lightCache','occlusion','trace','sunFog','skyBake','glare','shaftLight'].includes(key))desc.depthStencil={format:'depth24plus',depthWriteEnabled:key!=='sky'&&key!=='skyAA'&&key!=='spray',depthCompare:'less-equal'}
  if(key.endsWith('AA'))desc.multisample={count:4}
  registry[key]=bindings
  // Limit simultaneous driver compilation on small devices.
  if(ML_PHONE)jobs.push(()=>d.createRenderPipelineAsync(desc).then(p=>pipes[key]=p))
  else jobs.push(d.createRenderPipelineAsync(desc).then(p=>pipes[key]=p))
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
 pipeline('sea','sea','water',[[v,[4]]],[0,2,3,4,5,6,7,12,13,14,15,19,21,23,24,26,30,32])
 pipeline('breaker','breaker','water',[],[0,2,3,4,5,6,7,12,13,14,15,19,21,23,24,25,26,30,32,35,36,37])
 pipeline('spray','spray','mist',[[i,[4,4]]],[0,3,4,5,7,13])
 pipeline('shaftLight','skyVertex','bakeShafts',[],[0,1,2,3,4,7,13,23])
 pipeline('post','skyVertex','finish',[],[0,3,4,7,8,13,17,18,20,30,33])
 pipeline('photo','skyVertex','finish',[],registry.post)
 pipeline('present','skyVertex','present',[],[0,22])
 pipeline('lightCache','skyVertex','lightCache',[],[0,3,4,7,13,14,15,19,21])
 pipeline('occlusion','skyVertex','occlusion',[],[0,8])
 pipeline('skyBake','skyVertex','skyBake',[],[0,2,7,10,11])
 pipeline('sunFog','skyVertex','sunFog',[],[0,2,11])
 pipeline('glare','skyVertex','glare',[],[0,7,8])
 pipeline('trace','skyVertex','traceIndirect',[],[0,2,7,8,12,13,14,15,16,21])
 progress('Building the two coves and lighting the pines…')
 const world=makeWorker('const ML_PHONE='+!!ML_PHONE+';\n'+worldJS),sim=makeWorker(workerJS)
 stopWork=()=>{world.terminate();sim.terminate()}
 const model=new Promise((resolve,reject)=>{world.onmessage=e=>{world.terminate();resolve(e.data)};world.onerror=e=>reject(Error(e.message))})
 const ready=ML_PHONE?(async()=>{
   await shaderCheck
   for(const [i,compile] of jobs.entries()){
     if(failed)return
     progress('Preparing shaders · '+(i+1)+' / '+jobs.length)
     await compile()
   }
   if(!failed)progress('Preparing the beach and the first wave…')
 })():Promise.all([shaderCheck,...jobs])
 ready.catch(fatal);model.catch(fatal)
 const wavesReady=makeSpectrum(d);wavesReady.catch(fatal)
 let state,idle=false,goal=550,seconds=0,lastTick=-1
 let firstReady
 const first=new Promise(r=>firstReady=r)
 const jets=shoreJets(),mistArray=jets.data
 let drops=0,stonePacket=-1
 sim.onmessage=({data})=>{
    if(failed)return
    if(state)sim.postMessage({buffer:state.buffer},[state.buffer])
    state=data;jets.emit(data);drops=jets.count
    if(data.tick<550){sim.postMessage({tick:550});return}
    firstReady();idle=true
 }
 sim.postMessage({wave:waveForcing(climates[1][3],climates[1][2])})
 sim.postMessage({tick:550})
 let [stone,sand,frustum]=await Promise.all([loadAsset('rock'),loadAsset('bed'),createResidentTreeFrustum(decode(assets.sim))])
 relief=new Int16Array(sand);world.postMessage(sand)
 const newBuffer=(size,usage=B.VERTEX)=>d.createBuffer({size,usage:usage|B.COPY_DST})
 const upload=(a,usage)=>{let b=newBuffer(a.byteLength,usage);q.writeBuffer(b,0,a);return b}
 const tile=ML_PHONE?256:512,packW=ML_PHONE?2048:4096
 const atlas=d.createTexture({size:[tile,tile,19],mipLevelCount:ML_PHONE?9:10,format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 let raw=new Uint8Array(19*tile*tile*4)
 raw.set(new Uint8Array(await loadAsset('atlas')))
 raw.set(new Uint8Array(await loadAsset('focus')),18*tile*tile*4)
 for(let level=0,n=tile;n>=1;n>>=1,level++){
    q.writeTexture({texture:atlas,mipLevel:level},raw,{bytesPerRow:n*4,rowsPerImage:n},[n,n,19])
    if(n===1)break
    let dest=new Uint8Array(raw.length/4)
    for(let y=0,b=0;y<n*19;y+=2)for(let x=0,a=y*n*4;x<n;x+=2,a+=8)for(let k=a;k<a+4;k++)dest[b++]=(raw[k]+raw[k+4]+raw[k+n*4]+raw[k+n*4+4]+2)>>2
    raw=dest
 }
 const sample=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
 const clampSample=d.createSampler({magFilter:'linear',minFilter:'linear'})
 const cmp=d.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})
 const [m]=await Promise.all([model,ready,first])
 stage='Preparing the shoreline'
 if(failed)return
 progress('Preparing shoreline reflections…')
 const objects={}
 const packing=d.createTexture({size:[packW,packW/4],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:packing},m.packing,{bytesPerRow:packW},[packW,packW/4])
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
     if(!n||hypot(x-eye[0],eye[1],z-eye[2])>(ML_SAFE?10:23)||!frustum.intersectsSphere({center:{x,y:z>4?1.8:.2,z},radius:z>4?3.65:2.6}))continue
     let end=runs.at(-1)
     if(end&&end.start+end.n===first)end.n+=n
     else runs.push({start:first,n})
     visiblePebbles+=n
   }
 }
 
 for(let [k,arr] of Object.entries(m))if(!['rocks','trees','grass','shoreIndices','pages','partition','packing','rawRocks','reefStart'].includes(k))objects[k]=upload(arr,['indices','surf','wi'].includes(k)?B.INDEX:B.VERTEX)
 objects.peb=upload(stone)
 const quads=n=>upload(new Uint32Array(Array.from({length:n},(_,j)=>[0,1,2,2,1,3].map(t=>t+j*4)).flat()),B.INDEX)
 objects.quad=quads(1);objects.blades=quads(5)
 // Three joined quads per blade, five blades per tuft.
 objects.nearBlades=upload(new Uint32Array(Array.from({length:15},(_,j)=>
  [0,1,2,2,1,3].map(t=>20+8*floor(j/3)+2*(j%3)+t)).flat()),B.INDEX)
 const grid=shoreGrid(ML_PHONE,ML_SAFE)
 let panels=0
 objects.knots=newBuffer(grid.knots.byteLength,B.STORAGE)
 objects.wave=newBuffer(513*41*32,B.STORAGE)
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
 // Uploaded static meshes need only their GPU copy after initialization.
 const woodCount=m.wood.length/12,shingleCount=m.shingle.length/8
 if(ML_PHONE)for(const key of ['mesh','indices','sea','wi','surf','wood','shingle','packing'])m[key]=null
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
    if(kind==='grass'&&dist>(ML_SAFE?24:54))continue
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
  set.count=count;set.nearCount=ML_PHONE&&mode!=='S'?0:trees.nearCount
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
   const bytes=await loadAsset(key)
   if(bytes.byteLength!==x*y*z*stride)throw Error('Volume size mismatch '+key)
   const t=d.createTexture({dimension:'3d',size:[x,y,z],format,usage:T.TEXTURE_BINDING|T.COPY_DST})
   q.writeTexture({texture:t},bytes,{bytesPerRow:x*stride,rowsPerImage:y},[x,y,z])
   return t.createView({dimension:'3d'})
 }
 // Live planar reflections do not sample the three ray-tracing volumes.
 // Keep a 1-texel view for WebGPU's statically declared bindings.
 const unused=ML_PHONE?d.createTexture({size:[1,1,1],dimension:'3d',format:'rgba8unorm',usage:T.TEXTURE_BINDING}).createView({dimension:'3d'}):null
 const [air,noise,nearSdf,farSdf,islandSdf]=ML_PHONE?[
  await volume('sky',64,40,24,'rgba16float',8),await volume('puffs',64,64,64,'rg8unorm',2),unused,unused,unused
 ]:await Promise.all([
  volume('sky',64,40,24,'rgba16float',8),volume('puffs',64,64,64,'rg8unorm',2),
  volume('near',192,64,144,'rgba8unorm',4),volume('far',256,80,256,'rgba8unorm',4),volume('island',256,72,256,'rgba8unorm',4)])
 const fft=await wavesReady
 async function layered(key,width,depth){
  const data=await loadAsset(key)
  const t=d.createTexture({size:[width,width,depth],mipLevelCount:1+Math.log2(width),format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
  let offset=0
  for(let level=0,n=width;n;n>>=1,level++){
   q.writeTexture({texture:t,mipLevel:level},data,{offset,bytesPerRow:n*4,rowsPerImage:n},[n,n,depth])
   offset+=n*n*depth*4
  }
  if(offset!==data.byteLength)throw Error('Invalid mip chain '+key)
  return t.createView({dimension:depth===1?'2d':'2d-array'})
 }
 const [foam,boreData,soil,arbor,boughs]=ML_PHONE?[
    await layered('foam',128,17),await loadAsset('bore'),await layered('soil',256,6),unused,await layered('boughs',64,256)
 ]:await Promise.all([
    layered('foam',256,17),unpack(assets.bore),unpack(assets.soil).then(raw=>uploadMatterGround(d,raw).createView({dimension:'2d-array'})),
    volume('arbor',96,96,384,'rgba8unorm',4),layered('boughs',128,256)])
 let lastSilt=-1
 const rind=await layered("rind",ML_PHONE?512:1024,1)
 const sediment=d.createTexture({size:[128,128],format:'rg8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 const bores=d.createTexture({size:[384,1536],format:'rgba8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:bores},boreData,{bytesPerRow:1536},[384,1536])
 // The active dome is never partially written. Twelve scissored writes
 // reference a frozen lighting/camera uniform, then publish together.
 const skyW=ML_PHONE?384:1152,skyH=ML_PHONE?112:320
 const dome=tex(skyW,skyH),sunAtlas=tex(128,128),incomingSky=tex(skyW,skyH)
 sets.A={ub:newBuffer(272,B.UNIFORM)}
 let slice=0,skyTime=0,skyEye=null
 const probes=tex(96,384),pendingProbes=tex(96,384)
 let lightSlice=0,cycles=0
 let gi0,gi1,glow,vis,photo
 const shadowSize=ML_SAFE?512:ML_PHONE?1024:3072
 const shadow=tex(shadowSize,shadowSize,true)
 // Stable centimetre-scale contact for the main beach, independent of
 // frustum culling and projected blade width. The outer grove uses the
 // coarser root and litter attributes of the terrain everywhere.
 const rootBed=d.createTexture({size:[packW,packW/2],format:'r8unorm',usage:T.TEXTURE_BINDING|T.COPY_DST})
 q.writeTexture({texture:rootBed},rootDensity(m.grass),{bytesPerRow:packW},[packW,packW/2])
 const shaftLight=tex(512,512)
 let shaftX=NaN,shaftZ=NaN,shaftTime=-1
 const sandWet=d.createTexture({size:[288,40],format:"r8unorm",usage:T.TEXTURE_BINDING|T.COPY_DST})
 let anti=!ML_PHONE,aaColor,aaDepth
 let images=[],W=0,H=0,mirror,rDepth,paint,depth,bed
 // Keep the half-resolution mirror's original pixel grid. The extra
 // texels on each side include scenery just outside the primary frustum.
 const mirrorExtent=n=>n/2+2*max(2,Math.ceil(n/32))
 let scale=ML_PHONE?.80:1,auto=true,changed=true,shadowDone=false,sceneAge=0,refAge=0
 function resize(){
   const limit=min(d.limits.maxTextureDimension2D,4096)
   const [w,h]=frameSize(innerWidth,innerHeight,devicePixelRatio,limit,scale,ML_PHONE?phoneLimit:Infinity)
   if(ML_PHONE&&w===W&&h===H)return
   W=canvas.width=w;H=canvas.height=h
   for(let image of images)image.destroy()
   const rw=mirrorExtent(W),rh=mirrorExtent(H)
   images=[tex(rw,rh),tex(rw,rh,true),tex(W,H),tex(W,H,true),tex(W,H)]
   ;[mirror,rDepth,paint,depth,bed]=images
   gi0=ML_PHONE?tex(1,1):tex(W/2,H/2);gi1=ML_PHONE?tex(1,1):tex(W/2,H/2);glow=tex(Math.ceil(W/4),Math.ceil(H/4));vis=tex(W/2,H/2);photo=tex(mode===2?W:1,mode===2?H:1);images.push(gi0,gi1,glow,vis,photo)
   const multi=format=>d.createTexture({size:[W,H],format,sampleCount:4,usage:T.RENDER_ATTACHMENT})
   if(anti){aaColor=multi('rgba16float');aaDepth=multi('depth24plus');images.push(aaColor,aaDepth)}
   const resources=[null,atlas.createView({dimension:'2d-array'}),sample,shadow.createView(),cmp,bed.createView(),mirror.createView(),clampSample,paint.createView(),sandWet.createView(),air,noise,dome.createView(),sunAtlas.createView(),nearSdf,farSdf,null,null,glow.createView(),probes.createView(),vis.createView(),islandSdf,photo.createView(),fft.view,foam,packing.createView(),bores.createView(),soil,arbor,boughs,sediment.createView(),rind,{buffer:foamRafts},shaftLight.createView(),rootBed.createView(),{buffer:objects.wave},{buffer:objects.strikes},{buffer:objects.knots}]
   for(let mode of ['S','D','R','B','A']){
    resources[16]=(mode==='B'?gi1:gi0).createView()
    resources[17]=(mode==='B'?gi0:gi1).createView()
    let store=groups[mode]={};resources[0]={buffer:sets[mode==='B'?'D':mode].ub}
    for(let [key,ids] of Object.entries(registry)){
      if(mode==='A'&&key!=='skyBake'&&key!=='sunFog')continue
      if(mode==='B'&&key!=='trace'&&key!=='post'&&key!=='photo')continue
      if((mode==='S')!==key.endsWith('S'))continue
      store[key]=d.createBindGroup({layout:pipes[key].getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:resources[binding]}))})
    }
   }
   history.length=metrics.length=0
   changed=true;by('res').textContent=W+' × '+H+' · '+Math.round(scale*100)+'%'
 }
 const qs=timed?d.createQuerySet({type:'timestamp',count:18}):null
 const timing=timed?newBuffer(144,B.QUERY_RESOLVE|B.COPY_SRC):null
 const rb=timed?newBuffer(144,B.MAP_READ):null
 let pending=false,gpuMs=null,wetMs=null,metrics=[]
 let sampleNow=false,stamp=(a,b)=>sampleNow?{timestampWrites:{querySet:qs,beginningOfPassWriteIndex:a,endOfPassWriteIndex:b}}:{}
 function opaque(enc,mode){
   const sh=mode==='S',r=mode==='R',set=sets[mode],aa=mode==='D'&&anti
   const pass=enc.beginRenderPass({...(sh?{}:r?stamp(14,15):stamp(16,17)),label:sh?'Sun depth':r?'Bay reflection':'Camp',colorAttachments:sh?[]:[{view:(r?mirror:aa?aaColor:bed).createView(),...(aa?{resolveTarget:bed.createView()}:{}),loadOp:'clear',storeOp:aa?'discard':'store',clearValue:[0,0,0,1]}],depthStencilAttachment:{view:(sh?shadow:r?rDepth:aa?aaDepth:depth).createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:sh?'store':'discard'}})
   const draw=(name,...buffers)=>{
    let key=name+(sh?'S':aa?'AA':'');pass.setPipeline(pipes[key]);pass.setBindGroup(0,groups[mode][key])
    buffers.forEach((buf,i)=>pass.setVertexBuffer(i,buf))
   }
   const indexed=(buf,c=1)=>{pass.setIndexBuffer(buf,'uint32');pass.drawIndexed(buf.size/4,c)}
   if(!sh){draw('sky');pass.draw(3)}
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
   if(!sh&&!(ML_PHONE&&r)){draw('wood',objects.wood);indexed(objects.quad,woodCount)}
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
 let pos,yaw,pitch,fov,selected,drag,paused=false,dirty=true,exposure=1,rate=1,keys=new Set(),inflight=0,skip=0
 function choose(j){
   selected=j;const [title,e,target,angle]=shots[j],dir=norm(sub(target,e))
   pos=e.slice();yaw=atan2(dir[0],-dir[2]);pitch=Math.asin(dir[1]);fov=angle;changed=true
   by('spot').textContent=title
   for(let [i,b] of [...by('shots').children].entries())b.classList.toggle('chosen',i===j)
 }
 shots.forEach(([title],i)=>{let b=document.createElement('button');b.textContent=(['T','R','G','B','L','K','I','J','P','U'][i-10]??(i+1)%10)+'  '+title;b.onclick=()=>{choose(i);b.blur()};by('shots').appendChild(b)})
 by('msaa').onchange=e=>{anti=e.target.checked;dirty=true}
 let ao=ML_PHONE?0:4,power=1.17,rayGI=ML_PHONE?0:1,solo=0,probeAge=-100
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
 if(ML_PHONE){
   document.documentElement.dataset.phone=ML_SAFE?'safe':'phone'
   by('ao').value='0';by('rayGI').value='0';by('msaa').checked=false
   for(let id of ['msaa','rayGI','mode'])by(id).disabled=true
   by('adaptive').textContent='Adaptive · 30 Hz';by('native').textContent='Phone limit · 100%'
   by('status').textContent=(ML_SAFE?'Safe mode':'Phone')+' · 30 Hz target · '+(phoneLimit/1000)+'k pixel cap'
   by('guide').textContent='Swipe the camera strip to reach Curl, Impact, Foam and Rock wake. Drag the view to look around.'
   by('detail').textContent='Five FFT bands and live shoreline foam. Phone mode uses a smaller scene, wind-driven tree impostors and planar reflections. The timing test measures frame intervals.'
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
 function showClock(){
   let m=Math.round(60*hour)%1440
   by('clock').textContent=String(floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 }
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
   if(ML_PHONE&&x!==0)return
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
 const toggle=()=>by('controls').hidden=!by('controls').hidden
 by('more').onclick=toggle
 by('close').onclick=toggle
 by('scale').onchange=e=>{auto=e.target.value==='auto';scale=auto?(ML_PHONE?.8:1):+e.target.value;dirty=true}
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
   if(/INPUT|SELECT/.test(e.target.tagName))return
   if(e.code==='Space')e.preventDefault()
   if(e.repeat)return
   keys.add(e.code)
   if(/^Digit[0-9]$/.test(e.code))choose((+e.code.slice(5)+9)%10)
   if(e.code==='KeyT')choose(10)
   if(e.code==='KeyR')choose(11)
   if(e.code==='KeyG')choose(12)
   if(e.code==='KeyB')choose(13)
   if(e.code==='KeyL')choose(14)
   if(e.code==='KeyK')choose(15)
   if(e.code==='KeyI')choose(16)
   if(e.code==='KeyJ')choose(17)
   if(e.code==='KeyP')choose(18)
   if(e.code==='KeyU')choose(19)
   if(e.code==='KeyV')by('audio').click()
   if(e.code==='Space')freeze()
   if(e.code==='KeyH')by('hud').hidden=!by('hud').hidden
   if(e.code==='KeyM')toggle()
   if(e.code==='KeyF')by('full').click()
   if(e.code==='Escape')by('controls').hidden=true
   if(e.code==='Home')choose(selected)
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 addEventListener('blur',()=>{keys.clear();drag=null})
 addEventListener('resize',()=>dirty=true)
 if(ML_PHONE)document.addEventListener('visibilitychange',()=>{
   last=lastDraw=windowStart=drawn=0;history.length=0
   if(document.hidden){
     if(trial){endTest(performance.now());by('status').textContent='Capture interrupted while hidden'}
   }else{dirty=changed=true}
 })
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);canvas.focus()}
 canvas.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.0029;pitch=max(-1.569,min(1.55,pitch-(e.clientY-drag[1])*.0029));drag=[e.clientX,e.clientY];changed=true}
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>drag=null
 canvas.onwheel=e=>{e.preventDefault();fov=max(.33,min(1.44,fov*Math.exp(e.deltaY*.0008)));changed=true}
 let fps=0,history=[],last=0,lastDraw=0,windowStart=0,drawn=0
 let trial=null,nextAdjust=0,lastAuto=0,total=0
 preset(1)
 const stat=(a,k)=>a.length?[...a].sort((a,b)=>a-b)[Math.ceil(a.length*k)-1]:null
 const ms=x=>x==null?'—':x.toFixed(2)+' ms'
 by('test').onclick=()=>{
  if(trial||mode===2)return
  trial={started:performance.now(),gpu:[],interval:[],parts:{opaque:[],reflection:[],spectrum:[],water:[],sky:[],cloudShadow:[],probeRefresh:[],occlusion:[]},tick:state.tick,resolution:[W,H],speed:rate,view:shots[selected][0],startSkip:skip}
  by('test').disabled=true;by('test').textContent='Measuring…';by('status').textContent='20 second capture · resolution locked'
  for(let k of ['speed','scale','wave','entrainment','halfLife','foamView','exposure','mode','grade','ao','rayGI','solo','msaa','strength','climate','bloom',...controls])by(k).disabled=true
 }
 function endTest(now){
  const a=trial;trial=null
  let span=(now-a.started)*.001
  const report={label:'Mlaska 12.1',profile:ML_SAFE?'safe':ML_PHONE?'phone':'desktop',completed,surfaceIntervals:[grid.columns,grid.rows],submittedTriangles:Object.fromEntries(Object.entries(sets.D.ranges).map(([k,v])=>[k,v.reduce((a,x)=>a+x.n/3,0)])),nearCrowns:sets.D.nearCount,farCrowns:sets.D.count-sets.D.nearCount,grassTufts:visibleGrass,nearTufts:grass.nearCount,shingle:shingleCount,mobile:looseSize/32,lastMoving:state.active,visiblePebbles,reef:m.rawRocks,cycles,sound:sound.status(),snow,anti,mode,grade,ao,power,rayGI,solo,hour,cover,rain,wind,haze,wet,bloom,paused,adapter:adapter.info?.description||adapter.info?.architecture||'WebGPU',viewAtStart:a.view,seconds:span,renderPixels:a.resolution,simRate:a.speed,solverStepsPerSecond:(state.tick-a.tick)/span,skips:skip-a.startSkip,medianFrameMs:stat(a.interval,.5),p95FrameMs:stat(a.interval,.95),gpuP95Ms:stat(a.gpu,.95),gpuMedianMs:stat(a.gpu,.5),frames:a.interval.length,volume:state.mass,roll:state.roll,splashJets:drops,airLitres:state.air,rafts:state.rafts,inlet:state.inlet,targetWave,entrainment,halfLife,foamView,gpuPassMs:Object.fromEntries(Object.entries(a.parts).map(([key,arr])=>[key,{samples:arr.length,median:stat(arr,.5),p95:stat(arr,.95)}])),gpuSamples:a.gpu,intervalMs:a.interval}
  by('status').textContent='Frame p95 '+ms(report.p95FrameMs)+' · GPU p95 '+ms(report.gpuP95Ms)+' · '+Math.round(report.solverStepsPerSecond)+' steps/s'
  const link=by('json');if(link.href)URL.revokeObjectURL(link.href)
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));link.hidden=false
  by('test').disabled=false;by('test').textContent='Measure 20 s'
  for(let k of ['speed','scale','wave','entrainment','halfLife','foamView','exposure','mode','grade','ao','rayGI','solo','msaa','strength','climate','bloom',...controls])by(k).disabled=!!ML_PHONE&&['mode','msaa','rayGI'].includes(k)
 }
 function flat(enc,key,target,group='D',column=-1){
  const id={skyBake:4,sunFog:6,lightCache:8,occlusion:10}[key]
  const pass=enc.beginRenderPass({label:key,...(id?stamp(id,id+1):{}),colorAttachments:[{view:target.createView(),loadOp:column>0?'load':'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
  if(column>=0){
    if(key==='lightCache')pass.setScissorRect(0,column*32,96,32)
    else pass.setScissorRect(skyW/12*column,0,skyW/12,skyH)
  }
  pass.setPipeline(pipes[key]);pass.setBindGroup(0,groups[group][key]);pass.draw(3);pass.end()
 }
 function radical(i,b){
  let a=0,f=1
  while(i>0){f/=b;a+=f*(i%b);i=floor(i/b)}
  return a
 }
 // Stop physics requests when hidden. Pace submissions against completed
 // frames, so a slow GPU cannot build a queue of stale shoreline uploads.
 function draw(now){
  if(failed)return
  requestAnimationFrame(draw)
  if(ML_PHONE&&document.hidden)return
  try{render(now)}catch(error){fatal(error)}
 }
 function render(now){
  const dt=last?min(.06,(now-last)*.001):0;last=now
  if(!paused&&mode!==2&&(!ML_PHONE||completed>0)){
   // Stop advancing the solver while the first frame is pending. Later,
   // limit excess CPU work during a stall to a single unpublished snapshot.
   wet=mix(wet,sat(rain*3.2),1-exp(-dt*(rain>.02?.38:.044)))
   goal=min(goal+200*dt*rate,state.tick+14)
   if(idle&&floor(goal)>state.tick&&(!ML_PHONE||lastTick===state.tick)){idle=false;sim.postMessage({tick:goal})}
  }
  if(inflight>=(ML_PHONE?1:2)){skip++;return}
  if(ML_PHONE&&lastDraw&&now-lastDraw<32)return
  if(ML_PHONE&&paused&&!dirty&&!changed&&!keys.size&&!trial&&lastTick===state.tick&&now-lastDraw<220)return
  if(dirty){resize();dirty=false}
  const dtDraw=lastDraw?now-lastDraw:0
  if(dtDraw>0){
   if(trial)trial.interval.push(dtDraw)
   history.push(dtDraw);if(history.length>180)history.shift()
  }
  lastDraw=now
  if(trial&&now-trial.started>=20000)endTest(now)
  if(keys.size){
   const key=k=>+keys.has('Key'+k),a=key('W')-key('S'),b=key('D')-key('A'),c=key('E')-key('Q')
   let speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?22:keys.has('ControlLeft')?1.05:4.4)*min(.06,dtDraw*.001)
   if(a||b||c){
    pos[0]=max(-182,min(154,pos[0]+speed*(a*sin(yaw)+b*cos(yaw))))
    pos[2]=max(-216,min(120,pos[2]+speed*(-a*cos(yaw)+b*sin(yaw))))
    pos[1]=max(-16,terrain(pos[0],pos[2])+.18,min(173,pos[1]+speed*c));changed=true
   }
  }
  if(changed||lastTick!==state.tick)accum=0
  if(lastTick!==state.tick){
    lastTick=state.tick;seconds=state.tick/200
    panels=grid.fit(new Float32Array(state.buffer,0,objects.wave.size/4),state.sites)
    q.writeBuffer(objects.knots,0,grid.knots)
    q.writeBuffer(objects.wave,0,state.buffer,0,objects.wave.size)
    q.writeBuffer(objects.strikes,0,state.sites)
    q.writeBuffer(foamRafts,0,state.buffer,objects.wave.size+40*288+looseSize,foamRafts.size)
    q.writeTexture({texture:sandWet},new Uint8Array(state.buffer,objects.wave.size,40*288),{bytesPerRow:288},[288,40])

    if(lastSilt!==floor(state.tick/10)){
     q.writeTexture({texture:sediment},new Uint8Array(state.buffer,state.buffer.byteLength-32768),{bytesPerRow:256},[128,128])
     lastSilt=floor(state.tick/10)
    }
    if(drops)q.writeBuffer(objects.mist,0,mistArray,0,drops*8)
  }
  if(stonePacket!==floor(state.tick/5)&&hypot(...pos)<37){
    q.writeBuffer(objects.loose,0,state.buffer,objects.wave.size+40*288,looseSize)
    stonePacket=floor(state.tick/5)
  }
  const front=[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)]
  carryWind(seconds,wind)
  sound.update({seconds,hour,cover,rain,snow,wind,windRun,wet,eye:pos,front,surge:state.surge,stones:state.stones,paused:paused||mode===2,volume:volumeLevel})
  if(mode===2&&accum===128){
   by('fps').textContent='Still'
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
   envAge=seconds;envDirty=false;slice=0;skyEye=pos.slice()
  }else if(mode!==2&&!paused&&(slice||seconds-envAge>=.12)){
   skyWork=true
   if(slice===0){q.writeBuffer(sets.A.ub,0,mat);skyTime=seconds;skyEye=pos.slice()}
   flat(enc,'skyBake',incomingSky,'A',slice++)
   if(slice===12){
    enc.copyTextureToTexture({texture:incomingSky},{texture:dome},[skyW,skyH,1])
    flat(enc,'sunFog',sunAtlas,'A')
    envAge=skyTime;slice=0;bakeNow=true
   }
  }
  const spectrumUpdated=fft.update(enc,seconds,wind,sampleNow?qs:null)
  const wasLit=shadowDone
  if(!shadowDone){const light=new Float32Array(mat);light[35]=0;q.writeBuffer(sets.S.ub,0,light);cull('S',light);opaque(enc,'S');shadowDone=true}
  // Illuminate into a distinct atlas. Each ray hit gathers the previously
  // published indirect radiance. Publish a whole atlas after all 12 slices.
  let needGI=!!rayGI&&(!wasLit||lightSlice>0||seconds-probeAge>(cycles<3?.06:.72))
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
     enc.copyTextureToTexture({texture:pendingProbes},{texture:probes},[96,384,1])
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
  const reflectNow=pos[1]>=0&&(changed||fresh||litChange||seconds-refAge>(ML_PHONE?.5:.26))
  if(reflectNow){
   const mr=params(true);q.writeBuffer(sets.R.ub,0,mr)
   if(changed)cull('R',mr)
   opaque(enc,'R');refAge=seconds
  }
  const refreshPeriod=ML_PHONE?(ML_SAFE?.12:.06):(showLoose||pos[1]<0||wind>8?.022:.038)
  const redraw=changed||fresh||litChange||bakeNow||seconds-sceneAge>=refreshPeriod
  if(redraw){
   if(changed)cull('D',mat)
   opaque(enc,'D');sceneAge=seconds
  }
  changed=false
  enc.copyTextureToTexture({texture:bed},{texture:paint},[W,H,1])
  let pass=enc.beginRenderPass({label:'STING · moving shore',...stamp(1,2),colorAttachments:[{view:paint.createView(),loadOp:'load',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}})
  for(let [name,buffer,idx,instances] of [['sea',objects.sea,objects.wi,1],['breaker',null,objects.surf,panels],['spray',objects.mist,objects.strands,drops]]){
   if(!instances)continue
   pass.setPipeline(pipes[name]);pass.setBindGroup(0,groups.D[name]);if(buffer)pass.setVertexBuffer(0,buffer);pass.setIndexBuffer(idx,'uint32')
   if(name==='sea'){for(const r of sets.D.ranges.bay)pass.drawIndexed(r.n,1,r.start)}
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
  if(sampleNow){enc.resolveQuerySet(qs,0,18,timing,0);enc.copyBufferToBuffer(timing,0,rb,0,144)}
  q.submit([enc.finish()]);inflight++;total++
  if(!ML_PHONE)drawn++
  q.onSubmittedWorkDone().then(()=>{
    inflight--;completed++
    if(!ML_PHONE||failed)return
    if(completed===1){
      by('splash').hidden=true
      stage='Live water'
    }
    if(completed===8)pendingBoot(false)
    drawn++
  }).catch(fatal)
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
       for(const [key,i,used] of [['opaque',16,redraw],['reflection',14,reflectNow],['spectrum',12,spectrumUpdated],['sky',4,skyWork],['cloudShadow',6,bakeNow],['probeRefresh',8,needGI],['occlusion',10,sampledAO]]){
         if(used&&t[i+1]>=t[i])capture.parts[key].push(Number(t[i+1]-t[i])*1e-6)
       }
      }
    }
    rb.unmap();pending=false
   }).catch(fatal)
  }
  if(!windowStart){
   windowStart=now;nextAdjust=now+(ML_PHONE?550:2000)
   if(!ML_PHONE)by('splash').hidden=true
   else progress('Rendering the first wave…')
  }
  if(now-windowStart>460){
   fps=1000*drawn/(now-windowStart);drawn=0;windowStart=now
   by('fps').textContent=ML_PHONE&&paused?'Paused':ML_PHONE&&fps<1?(fps<.05?'<0.1':fps.toFixed(1))+' FPS':Math.round(fps)+' FPS'
   by('gpu').textContent=ms(stat(metrics,.95))
   by('dt').textContent=ms(stat(history,.95))
   by('wt').textContent=ms(wetMs)
   const litres=x=>x<1?x.toFixed(2):x.toFixed(1)
   by('stocks').textContent=[state.air.fine+state.air.coarse,state.air.wet,state.air.drained].map(litres).join(' / ')
   by('forcing').textContent=state.inlet.toFixed(2)+'× → '+targetWave.toFixed(2)+'×'
   by('solver').textContent=state.tick.toLocaleString('en')+' · '+state.roll.large+' folds'
   by('rafts').textContent=state.rafts.components.toLocaleString('en')+' / '+state.rafts.active.toLocaleString('en')
   by('stones').textContent=state.active.toLocaleString('en')+' / '+(looseSize/32).toLocaleString('en')
   indicateAudio()
   by('spray').textContent=drops+' · '+visibleTrees.toLocaleString('en')
   if(trial)by('test').textContent=Math.ceil(20-(now-trial.started)*.001)+' s left'
  }
  if(ML_PHONE&&auto&&!paused&&!trial&&now>=nextAdjust&&history.length>=5){
   const cost=stat(history,.5)
   const target=max(.5,min(1,scale+(cost>51?-.15:cost<37&&history.length>=30?.05:0)))
   if(abs(target-scale)>.001){scale=target;dirty=true;history.length=0}
   nextAdjust=now+(cost>51?700:2700)
  }
  if(!ML_PHONE&&auto&&mode!==2&&!trial&&now>=nextAdjust&&history.length>40){
   let val=metrics.length>16?stat(metrics,.95):stat(history,.5)
   const over=timed?val>8.13:(val>9.8&&val<15||val>18.7||skip>lastAuto+2)
   const under=timed?val<5.34:val<8.67
   let target=max(.55,min(1,scale+(over?-.075:under ? .05 : 0)))
   if(abs(target-scale)>.001){scale=target;dirty=true;history.length=metrics.length=0}
   lastAuto=skip;nextAdjust=now+1800
  }
 }
 stage='Submitting first frame'
 requestAnimationFrame(draw)
}
boot().catch(fatal)
