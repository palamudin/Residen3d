const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=process.env.LAUNCH?require(process.env.LAUNCH):()=>require('playwright').chromium.launch({headless:true})
;(async()=>{
 const browser=await launch(),cb=process.env.FALLBACK==='1'
 let media=Object.fromEntries(fs.readdirSync('audio').filter(f=>f.endsWith('.mp3')).map(f=>[f.slice(0,-4),fs.readFileSync('audio/'+f).toString('base64')]))
 let code=fs.readFileSync('audio.js','utf8')
 code=code.replace('limiter.connect(ctx.destination)',`
 window.ctx=ctx
 window.meter=ctx.createAnalyser()
 meter.fftSize=4096
 limiter.connect(meter)
 meter.connect(ctx.destination)
 `)
 code=code.replace('}catch(e){weatherFallback()}','}catch(e){console.warn(e.name,e.message,e.stack);weatherFallback()}')
 if(cb)code=code.replace('if(!ctx.audioWorklet','if(true||!ctx.audioWorklet')
 const tmp='qa-'+require('node:crypto').randomUUID()+'.html'
 fs.writeFileSync(tmp,'<html><meta charset="utf-8"><button id="a">Go</button><script>const mlaskaClips='+JSON.stringify(media)+';\n'+code+
 '\nconst aud=makeMlaskaSound();window.boot=false;a.onclick=async()=>{await aud.enable(true);window.boot=true}</script></html>')
 try{
  const p=await browser.newPage()
  p.on('pageerror',e=>console.log(e.message.slice(0,174)))
  p.on('console',e=>console.log(e.type(),e.text().slice(0,274)))
  await p.goto(pathToFileURL(path.resolve(tmp)).href)
  await p.click('button');await p.waitForFunction(()=>boot,null,{timeout:45000})
  const start=await p.evaluate(()=>aud.inspect());console.log('start',start)
  assert.equal(start.sources,Object.keys(media).length)
  assert.equal(start.weather,!cb)
  const result=await p.evaluate(async()=>{
   const sleep=ms=>new Promise(r=>setTimeout(r,ms))
   const a=new Float32Array(4096)
   const output={}
   for(let [name,hour,wind,rain,snow,cover,eye,len] of [
    ['shingle',15,6.8,0,0,.5,[6,1,1],3],
    ['terrace',19,2.1,0,0,.34,[-35,2,-33],1.7],
    ['dive',11,4,0,0,.16,[21,-1.8,-85],1.95],
    ['night',23,1.4,0,0,.12,[-11,2,6],6],
    ['rain',16,14,.93,0,.89,[2,.5,-.4],2],
    ['snow',12,5,.0,.82,.7,[5,.5,0],2],
    ['dawn',5.5,3,0,0,.34,[-7,3,14],2.5]
   ]){
    let n=0,energy=0,top=0,st=ctx.currentTime
    while(ctx.currentTime-st<len){
      const t=ctx.currentTime-st
      const wave=name==='shingle'||name==='rain'
      aud.update({seconds:t,hour,wind,gust:Math.sin(t*2),rain,snow,wet:rain,cover,eye,surge:wave?.5+.49*Math.sin(4*t):0,stones:wave?Math.max(0,Math.cos(6*t)):0,volume:.8})
      if(name==='rain'&&t===0)aud.flash({distance:200,pan:-.32,strength:.8})
      await sleep(44)
      if(t>.56){meter.getFloatTimeDomainData(a);for(let v of a){energy+=v*v;n++;top=Math.max(top,Math.abs(v))}}
    }
    output[name]={rms:Math.sqrt(energy/n),peak:top}
   }
   aud.update({paused:true});await sleep(460)
   output.pause=ctx.state
   aud.update({paused:false});await sleep(380)
   output.resume=ctx.state
   output.inspect=aud.inspect()
   await aud.enable(false);await sleep(430)
   output.off=ctx.state
   await ctx.close()
   return output
  })
  console.log(JSON.stringify(result,null,2))
  for(let v of Object.values(result))if(v.rms!=null){assert.ok(v.rms>.001);assert.ok(v.peak<1)}
  assert.equal(result.off,'suspended');assert.equal(result.resume,'running');assert.equal(result.pause,'suspended')
  assert.ok(result.inspect.events.shingle>0&&result.inspect.events.impact>0&&result.inspect.events.fish>0)
  fs.writeFileSync('qa/qa-'+(cb?'fallback':'worklet')+'.json',JSON.stringify(result,null,2))
 }finally{fs.rmSync(tmp,{force:true});await browser.close()}
})().catch(e=>{console.log(String(e).slice(0,320));process.exitCode=1})

