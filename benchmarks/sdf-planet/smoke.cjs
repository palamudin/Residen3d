// Run with the local planet server active and Playwright + Chrome installed.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')

async function probeRoute(reuseTerrain){
  const {tour,DURATION}=await import('./camera.mjs')
  const {packFrame,noiseBytes,volumeView,cacheSize}=await import('./gpu.mjs')
  const gpu=await navigator.gpu.requestAdapter()
  const device=await gpu.requestDevice()
  try{
    // Query the actual shader at 60 Hz along the tour, without sampling
    // the screen. A negative value means the camera entered a solid.
    const code=await (await fetch('planet.wgsl')).text()
    const module=device.createShaderModule({code:code+`
      @group(0) @binding(6) var<storage,read> eyes: array<vec4f>;
      @group(0) @binding(7) var<storage,read_write> values: array<f32>;
      @compute @workgroup_size(64) fn probe(@builtin(global_invocation_id) id:vec3u){
        if id.x<arrayLength(&eyes) {values[id.x]=field(eyes[id.x].xyz,0.).x;}
      }`})
    const pipeline=await device.createComputePipelineAsync({layout:'auto',
      compute:{module,entryPoint:'probe',constants:{reuseTerrain}}})
    const n=DURATION*60
    const eye=new Float32Array(n*4)
    for(let i=0;i<n;i++)eye.set(tour(i/60).eye,4*i)
    const buf=(size,usage)=>device.createBuffer({size,usage})
    const {UNIFORM,STORAGE,COPY_SRC,COPY_DST,MAP_READ}=GPUBufferUsage
    const uniforms=buf(128,UNIFORM|COPY_DST),points=buf(eye.byteLength,STORAGE|COPY_DST)
    const values=buf(4*n,STORAGE|COPY_SRC),result=buf(4*n,MAP_READ|COPY_DST)
    const data=new Float32Array(32)
    packFrame(data,1920,1080,{camera:tour(0),time:0,frame:0,quality:2,debug:0,detail:9,seed:17,rocks:true,fast:true,snow:510,shadows:true})
    // Test both endpoints of the distance fade, including full map weight.
    data[28]=1/cacheSize
    data[29]=1
    device.queue.writeBuffer(uniforms,0,data)
    device.queue.writeBuffer(points,0,eye)
    const common=[
      {binding:0,resource:{buffer:uniforms}},
      {binding:3,resource:device.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',magFilter:'linear',minFilter:'linear'})},
      {binding:4,resource:volumeView(device,'probe',[128,128,128],'r8unorm',noiseBytes())}
    ]
    const side=reuseTerrain?cacheSize:1
    const view=device.createTexture({size:[side,side],format:'rg16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}).createView()
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[...common,
      {binding:6,resource:{buffer:points}},{binding:7,resource:{buffer:values}},
      {binding:8,resource:view}
    ]})
    const encoder=device.createCommandEncoder()
    if(reuseTerrain){
      const baker=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vertex'},
        fragment:{module,entryPoint:'buildValley',targets:[{format:'rg16float'}]}})
      const build=encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
      build.setPipeline(baker)
      build.setBindGroup(0,device.createBindGroup({layout:baker.getBindGroupLayout(0),entries:common}))
      build.draw(3);build.end()
    }
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n/64));pass.end()
    encoder.copyBufferToBuffer(values,0,result,0,n*4)
    device.queue.submit([encoder.finish()])
    await result.mapAsync(GPUMapMode.READ)
    const distances=new Float32Array(result.getMappedRange())
    const minimum=Math.min(...distances),time=distances.indexOf(minimum)/60
    result.unmap()
    return {poses:n,minimum,time}
  }finally{device.destroy()}
}

async function smoke(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  try{
    const page=await browser.newPage({viewport:{width:1152,height:720},acceptDownloads:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto('http://127.0.0.1:'+(process.env.PLANET_PORT||8771)+'/')
    await page.waitForFunction(()=>document.querySelector('#notice').hidden)
    for(const reuse of [false,true]){
      const check=await page.evaluate(probeRoute,reuse)
      console.log('Route field',{reuse,...check})
      assert.ok(check.minimum>0)
    }
    const click=selector=>page.locator(selector).click()
    const place=()=>page.textContent('#place')
    assert.equal(await place(),'Basalt valley')
    await click('#play')
    await page.waitForFunction(()=>+document.querySelector('#time').value>.05)
    await page.keyboard.press('Space')
    assert.equal(await page.getAttribute('#play','aria-label'),'Play flight')
    await click('#shots button:nth-child(5)')
    await page.waitForFunction(()=>document.querySelector('#place').textContent==='Low orbit')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>document.querySelector('#place').textContent==='Free flight')
    await page.keyboard.up('w')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('#place').textContent==='Planetary limb')
    await click('#tune')
    assert.equal(await page.isChecked('#reuse'),true)
    assert.equal(await page.inputValue('#pixels'),'full')
    await page.selectOption('#pixels','adaptive')
    await page.selectOption('#debug','5')
    await page.waitForFunction(()=>!document.querySelector('#classes').hidden)
    assert.match(await page.textContent('#pixelStatus'),/Checkerboard/)
    await page.selectOption('#debug','4')
    await page.waitForFunction(()=>document.querySelector('#legend').hidden)
    await page.uncheck('#reuse')
    await page.waitForFunction(()=>document.querySelector('#mapStatus').textContent.includes('Direct evaluation'))
    await page.selectOption('#debug','3')
    await page.selectOption('#res','720')
    await page.waitForFunction(()=>document.querySelector('canvas').height===720)
    await page.keyboard.press('Escape')
    const file=async selector=>{
      const download=page.waitForEvent('download')
      await click(selector)
      const saved=await download
      assert.match(saved.suggestedFilename(),/^residen3d-planet-/)
      return fs.readFileSync(await saved.path())
    }
    const image=await file('#save')
    assert.equal(image.toString('ascii',1,4),'PNG')
    assert.equal(image.readUInt32BE(16),1280)
    assert.equal(image.readUInt32BE(20),720)
    await click('#tune')
    await click('#reset')
    assert.equal(await page.isChecked('#reuse'),true)
    assert.equal(await page.inputValue('#pixels'),'full')
    await page.keyboard.press('Escape')
    await click('#bench')
    await click('#run')
    await page.locator('#progress').waitFor()
    await click('#run')
    await page.waitForFunction(()=>document.querySelector('#state').textContent.includes('cancelled'))
    await click('#run')
    await page.locator('#download').waitFor({timeout:90000})
    const report=JSON.parse(await file('#download'))
    assert.equal(report.kind,'resident3d-sdf-survey/1')
    assert.equal(report.page,'Residen3d')
    assert.equal(report.frames,360)
    assert.equal(report.stations.length,6)
    assert.equal(report.settings.width,1920)
    assert.equal(report.settings.reuse,true)
    assert.equal(report.settings.pixels,'full')
    assert.equal(report.checkerFrames,0)
    assert.equal(report.mapBuilds,0)
    assert.equal(report.settings.height,1080)
    assert.equal(report.samples.length,360)
    assert.equal(report.cpu.count,360)
    if(report.gpu.available)assert.ok(report.gpu.coverage>.95)
    assert.equal(report.gpu.count,report.samples.filter(r=>Number.isFinite(r[2])).length)
    console.log('Survey GPU ms',report.gpu)
    await page.keyboard.press('Escape')
    if(process.env.PLANET_COMPARE==='1'){
      // Preserve the run order so GPU warmup and clock changes are visible.
      const runs=[report]
      for(const fast of [false,false,true]){
        await click('#tune')
        await page.locator('#fast').setChecked(fast)
        await page.keyboard.press('Escape')
        await click('#bench')
        await click('#run')
        await page.locator('#download').waitFor({timeout:90000})
        const other=JSON.parse(await file('#download'))
        assert.deepEqual(other.settings,{...report.settings,fast})
        assert.deepEqual(other.samples.map(row=>row[0]),report.samples.map(row=>row[0]))
        console.log('Skip fine terrain',fast,other.gpu)
        runs.push(other)
        await page.keyboard.press('Escape')
      }
      const comparison=await page.evaluate(async reportReuse=>{
        const {createRenderer}=await import('./gpu.mjs')
        const {tour,SHOTS}=await import('./camera.mjs')
        const canvas=document.createElement('canvas')
        canvas.width=1920;canvas.height=1080
        const r=await createRenderer(canvas)
        const ctx=new OffscreenCanvas(1920,1080).getContext('2d',{willReadFrequently:true})
        const rows=[]
        try{
          for(const {name,time} of SHOTS){
            async function pixels(fast){
              r.draw({camera:tour(time),time,frame:0,fast,reuse:reportReuse,quality:2,seed:17,rocks:true,detail:9,debug:0,shadows:true,snow:510})
              const img=await createImageBitmap(await r.capture())
              ctx.drawImage(img,0,0)
              img.close()
              return ctx.getImageData(0,0,1920,1080).data
            }
            const a=await pixels(true),b=await pixels(false)
            let sum=0,above16=0
            for(let i=0;i<a.length;i+=4){
              const red=Math.abs(a[i]-b[i]),green=Math.abs(a[i+1]-b[i+1]),blue=Math.abs(a[i+2]-b[i+2])
              sum+=red+green+blue
              if(Math.max(red,green,blue)>16)above16++
            }
            rows.push({name,time,meanAbsoluteChannelError:sum/(a.length*.75),pixelsOver16:above16})
          }
        }finally{r.dispose()}
        return rows
      },report.settings.reuse)
      console.log('Matching shots',comparison)
      if(process.argv[2]){
        const data={kind:'resident3d-sdf-comparison/1',comparison,runs}
        fs.writeFileSync(process.argv[2],JSON.stringify(data)+'\n',{flag:'wx'})
      }
    }
    await page.setViewportSize({width:360,height:760})
    await click('#shots button:first-child')
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#hud button')].every(b=>{
      const r=b.getBoundingClientRect()
      return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
    })))
    assert.deepEqual(errors,[])
    if(process.argv[2]&&process.env.PLANET_COMPARE!=='1')
      fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n',{flag:'wx'})
    console.log('Planet smoke passed')
  }finally{await browser.close()}
}
smoke().catch(e=>{console.error(e);process.exitCode=1})
