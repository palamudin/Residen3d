// Capture the Windward canopy using the packed renderer. The first draw
// builds the real scene's sun map, cloud transmittance and GI probes.
// Keep these fixed for a 4 s burst of wind. Rasterize only the crowns
// during the burst and measure the 4x MSAA resolve before the post pass.
// Run with Node + Chromium/Playwright. Optional CLI arguments are the
// directory containing a packed demo and an output path for rgba16f.
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=process.env.LAUNCH?require(process.env.LAUNCH):()=>require('playwright').chromium.launch({headless:true,args:['--enable-unsafe-webgpu']})
const dir=path.resolve(process.argv[2]||path.join(__dirname,'..'))
const out=process.argv[3]
const W=640,H=360,rows=128,N=33
const file=fs.readdirSync(dir).filter(n=>/^Camp-Mlaska-\d+\.html$/.test(n)).sort().pop()
const tmp=path.join(dir,'qa-'+require('node:crypto').randomUUID()+'.html')
const code=fs.readFileSync(path.join(dir,file),'utf8')
function patch(src,before,after){
 if(!src.includes(before))throw Error('Missing render hook '+before)
 return src.replace(before,()=>after)
}
async function burst(){
 const b=await launch()
 try{
  let src=patch(code,' requestAnimationFrame(draw)\n}',`
  window.inspectStand=async()=>{
   paused=true;auto=false;scale=1;dirty=true;choose(16);preset(2)
   wind=6.8
   draw(performance.now())
   await q.onSubmittedWorkDone()
   if(failed)throw Error(by("message").textContent)
   return [W,H,sets.D.count,sets.D.nearCount]
  }
 }`).replaceAll('requestAnimationFrame(draw)','void 0')
  src=patch(src,'   if(!sh){draw(\'sky\')','   if(!sh)pass.setScissorRect(0,0,W,'+rows+')\n   if(sh){\n   if(!sh){draw(\'sky\')')
  src=patch(src,'   if(set.nearCount){draw','   }\n   if(set.nearCount){draw')
  src=patch(src,"   if(mode==='D'&&visibleGrass){draw","   if(false){draw")
  src=patch(src,'  const reflectNow=',`
   cull('D',mat);q.submit([enc.finish()])
   const size=W*${rows}*8
   const capture=d.createBuffer({size,usage:B.COPY_DST|B.MAP_READ})
   window.standFrame=async(time)=>{
    mat[51]=time;mat[67]=time*mat[65]
    q.writeBuffer(sets.D.ub,0,mat)
    const commands=d.createCommandEncoder()
    sampleNow=false
    opaque(commands,'D')
    commands.copyTextureToBuffer({texture:bed},{buffer:capture,bytesPerRow:W*8},[W,${rows}])
    q.submit([commands.finish()])
    await capture.mapAsync(GPUMapMode.READ)
    const a=new Uint8Array(capture.getMappedRange())
    let s=''
    for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384))
    capture.unmap()
    if(failed)throw Error(by('message').textContent)
    return btoa(s)
   }
   return
   const reflectNow=`)
  fs.writeFileSync(tmp,src)
  const p=await b.newPage({viewport:{width:W,height:H}})
  p.on('pageerror',e=>console.error(e.message))
  p.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,380))})
  await p.goto(pathToFileURL(tmp).href)
  await p.waitForFunction(()=>!!window.inspectStand||document.getElementById('wheel').hidden,null,{timeout:120000})
  const [w,h,visible,near]=await p.evaluate(()=>window.inspectStand())
  if(w!==W||h!==H||visible<100)throw Error('Unexpected view')
  console.error(file,'Windward',visible,near)
  const frames=[]
  for(let f=0;f<N;f++){
   frames.push(Buffer.from(await p.evaluate(t=>window.standFrame(t),f/8),'base64'))
   if(f%8===0)console.error('frame',f)
  }
  if(out)fs.writeFileSync(out,Buffer.concat(frames))
  // Average signed log-luminance changes within each block before
  // taking the magnitude. Opposite edge changes tend to cancel.
  const half=Float64Array.from({length:65536},(_,u)=>{
   const sig=u&1023,e=(u>>10)&31
   return (u&32768?-1:1)*(e===31?NaN:e===0?sig*2**-24:(1+sig/1024)*2**(e-15))
  })
  const area=W*rows,sz=8,blocks=area/(sz*sz),lumas=[],common=new Uint8Array(area).fill(1)
  for(const raw of frames){
   const values=new Float32Array(area)
   for(let j=0;j<area;j++){
    const i=j*8,depth=half[raw.readUInt16LE(i+6)]
    if(depth<=1)common[j]=0
    const l=.2126*half[raw.readUInt16LE(i)]+.7152*half[raw.readUInt16LE(i+2)]+.0722*half[raw.readUInt16LE(i+4)]
    if(!Number.isFinite(l+depth))throw Error('Nonfinite pixel')
    values[j]=Math.log2(.004+Math.max(0,l))
   }
   lumas.push(values)
  }
  const diff=[],counts=new Uint32Array(blocks),block=i=>Math.floor((i%W)/sz)+Math.floor(i/W/sz)*W/sz
  for(let i=0;i<area;i++)if(common[i])counts[block(i)]++
  for(let j=1;j<N;j++){
   const d=new Float64Array(blocks)
   for(let i=0;i<area;i++)if(common[i])d[block(i)]+=lumas[j][i]-lumas[j-1][i]
   for(let k=0;k<blocks;k++)if(counts[k]===sz*sz)diff.push(Math.abs(d[k]/counts[k]))
  }
  diff.sort((a,b)=>a-b)
  if(diff.length<100||diff.at(-1)<1e-6)throw Error('Insufficient moving foliage')
  console.log(JSON.stringify({file,W,H,rows,visible,near,frames:N,seconds:4,wind:6.8,msaa:4,blockWidth:sz,
    persistentBlockPairs:diff.length,stepEV:{p95:diff[Math.floor(.95*diff.length)],p99:diff[Math.floor(.99*diff.length)],worst:diff.at(-1)},aboveTenthEV:diff.filter(x=>x>.1).length},null,2))
 }finally{fs.rmSync(tmp,{force:true});await b.close()}
}
burst().catch(e=>{console.error(e);process.exitCode=1})
