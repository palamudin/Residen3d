// Read back the final sRGB WebGPU output. No DOM, overlays or browser compositing.
const fs=require('fs')
const launch=process.env.LAUNCH?require(process.env.LAUNCH):()=>require('playwright').chromium.launch({headless:true,args:['--enable-unsafe-webgpu']})
;(async()=>{
 const [dir,w,...queue]=process.argv.slice(2)
 let name=fs.readdirSync(dir).filter(s=>s.startsWith("Camp-")&&s.endsWith(".html")).sort().pop()
 const b=await launch();try{
 const p=await b.newPage({viewport:{width:+w,height:Math.round(+w*9/16)}})
 p.on('pageerror',e=>console.error('pageerror',e.message));p.on('console',e=>console.log(e.type(),e.text().slice(0,475)))
 let file=fs.readFileSync(dir+'/'+name,'utf8')
 file=file.replace('requestAnimationFrame(draw)\n}',"window.stateFn=()=>({draw,d,ctx,by,choose,preset,setMode,canvas,step:z=>{pos[2]+=z;changed=true},stats:()=>[failed,paused,accum,seconds],finish:async()=>await q.onSubmittedWorkDone(),set:async(tick,pass)=>{if(pass){changed=true}if(tick<state.tick)throw Error('Render ticks must be non-decreasing');while(state.tick<tick){idle=false;sim.postMessage({tick});while(!idle)await new Promise(r=>setTimeout(r,1))}paused=true;auto=false;dirty=dirty||scale!==1;scale=1;}})\n}").replaceAll('requestAnimationFrame(draw)','void 0')
 file=file.replace("alphaMode:'opaque'","alphaMode:'opaque',usage:T.COPY_SRC|T.RENDER_ATTACHMENT")
 .replace("view:ctx.getCurrentTexture().createView()","view:resolveImage.createView()")
 .replace("pass=enc.beginRenderPass({label:'Finish'", "const resolveImage=ctx.getCurrentTexture();pass=enc.beginRenderPass({label:'Finish'")
 .replace("q.submit([enc.finish()]);inflight", `
   const copyPitch=Math.ceil(W/64)*256
   const download=d.createBuffer({size:H*copyPitch,usage:B.COPY_DST|B.MAP_READ})
   enc.copyTextureToBuffer({texture:resolveImage},{buffer:download,bytesPerRow:copyPitch},[W,H])
   window.download=async ext=>{
      await download.mapAsync(GPUMapMode.READ)
      const bytes=new Uint8ClampedArray(download.getMappedRange())
      const a=new Uint8ClampedArray(4*W*H)
      for(let y=0;y<H;y++)a.set(bytes.subarray(copyPitch*y,copyPitch*y+W*4),W*y*4)
      if(fmt.startsWith('bgra'))for(let i=0;i<a.length;i+=4){const b=a[i];a[i]=a[i+2];a[i+2]=b}
      for(let i=3;i<a.length;i+=4)a[i]=255
      download.unmap();download.destroy()
      const c=document.createElement('canvas');c.width=W;c.height=H
      c.getContext('2d').putImageData(new ImageData(a,W,H),0,0)
      return c.toDataURL(ext==='jpg'?'image/jpeg':'image/png',.967).split(',')[1]
   }
   q.submit([enc.finish()]);inflight`)
 const tmp=dir+'-'+require('node:crypto').randomUUID()+'-read.html'
 fs.writeFileSync(tmp,file)
 let t=Date.now()
 await p.goto(require('node:url').pathToFileURL(require('node:path').resolve(tmp)).href)
 await p.waitForFunction(()=>!!window.stateFn||document.getElementById('wheel').hidden,null,{timeout:90000})
 console.log('ready',Date.now()-t,await p.evaluate(()=>document.getElementById('message').innerText))
 fs.unlinkSync(tmp);await p.evaluate(()=>{window.S=stateFn();document.querySelector('#hud').hidden=true})
 for(let el of queue){
 let [x,c,mode=0,tick=550,f=1,suffix='',step=0]=el.split(':')
 t=Date.now()
 let res=await p.evaluate(async([x,c,mode,tick,f,step])=>{
 let s=S;if(x>0)s.choose(x-1);if(step)s.step(step);if(c>=0)s.preset(c);if(mode>=0)s.setMode(mode)
 for(let j=0;j<f;j++){
 await s.set(tick,false);s.draw(performance.now());await s.finish();if(j+1<f)await window.download("jpg")
 }
 return s.stats()
 },[+x,+c,+mode,+tick,+f,+step])
 const ext=process.env.EXT||'jpg',path=(process.env.PREFIX||dir)+'-'+(suffix||x)+'-'+c+'-'+tick+'.'+ext
 console.log(path,res,Date.now()-t)
 fs.writeFileSync(path,Buffer.from(await p.evaluate(e=>window.download(e),ext),'base64'))
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
