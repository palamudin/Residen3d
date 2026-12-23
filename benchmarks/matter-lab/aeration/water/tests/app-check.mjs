// Smoke-test the local standalone Wide flume's actual inline scripts on Dawn.
// Run node tests/app-check.mjs [path/to/Wave-Flume.html]. Optional env
// DAWN_NODE points to webgpu's index.js. DAWN_BACKEND defaults to "null",
// which checks validation and commands but neither simulates nor rasterizes.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import vm from 'node:vm'
import {setImmediate as yieldPump} from 'node:timers/promises'

const input = process.argv[2] || fileURLToPath(new URL('../index.html',import.meta.url))
const src = readFileSync(input,'utf8')
const backend = process.env.DAWN_BACKEND || 'null'
const pixels=backend!=='null'&&process.env.FOAM_PIXELS==='1'
let swapchain
const {create,globals:g} = await import(process.env.DAWN_NODE || 'webgpu')
const gpu = create(['backend='+backend])
// The null backend supplies uninitialized readback bytes. Clear the mapped
// ranges and stub only the 144-byte tally for the mock DOM.
let currentTestMass=()=>0, fixtureParticles=null, fixtureRain=null
if(backend==='null'){
  const getRange=g.GPUBuffer.prototype.getMappedRange
  g.GPUBuffer.prototype.getMappedRange=function(...args){
    const buf=getRange.apply(this,args);new Uint8Array(buf).fill(0)
    if(buf.byteLength===144){const q=new Uint32Array(buf);q[0]=q[1]=currentTestMass()*4096}
    if(fixtureRain&&buf.byteLength===fixtureRain.length)new Uint8Array(buf).set(fixtureRain)
    if(fixtureParticles&&buf.byteLength===1105*96){
      new Uint8Array(buf).set(fixtureParticles)
      const states=new Uint32Array(buf,1105*80)
      for(let i=0;i<1105;i++)states[4*i+1]=1
    }
    return buf
  }
}
const result={file:basename(input),backend,scope:'Mock DOM, real Dawn shader & layout validation, command encoding and submission. No pixel or fluid claims.',modules:[],warnings:[],groups:0,frames:[],errors:[]}
if(pixels)result.scope='Mock DOM with real WebGPU simulation and pixel readback, Drop impact'
const counts={submits:0,draws:0,dispatches:0,passes:0}
const active = {render:new Set(), compute:new Set()}
const infoPromises=[]
let device=null
function observe(cls, fn, after){
  const old=cls.prototype[fn]
  assert.equal(typeof old,'function',fn)
  cls.prototype[fn]=function(...args){const out=old.apply(this,args); after(out,...args);return out}
}
observe(g.GPUAdapter,'requestDevice',promise=>{
  promise.then(d=>{
    device=d
    d.addEventListener('uncapturederror',e=>result.errors.push('GPU: '+e.error.message))
    d.pushErrorScope('validation')
  })
})
observe(g.GPUDevice,'createShaderModule',(module,d)=>{
  const label=d.label||'module-'+result.modules.length
  result.modules.push(label)
  infoPromises.push(module.getCompilationInfo().then(info=>{
    for (const m of info.messages) {
      const text=label+' '+m.lineNum+':'+m.linePos+' '+m.message
      if(m.type==='error')result.errors.push(text)
      if(m.type==='warning')result.warnings.push(text)
    }
  }))
})
observe(g.GPUDevice,'createBindGroup',()=>result.groups++)
observe(g.GPUQueue,'submit',()=>counts.submits++)
observe(g.GPUCommandEncoder,'beginRenderPass',()=>counts.passes++)
observe(g.GPUComputePassEncoder,'dispatchWorkgroups',()=>counts.dispatches++)
observe(g.GPURenderPassEncoder,'draw',()=>counts.draws++)
observe(g.GPUComputePassEncoder,'setPipeline',(_,p)=>active.compute.add(p.label))
observe(g.GPURenderPassEncoder,'setPipeline',(_,p)=>active.render.add(p.label))

class Listener {
  events=new Map()
  addEventListener(k,f){const a=this.events.get(k)||[];a.push(f);this.events.set(k,a)}
  removeEventListener(k,f){this.events.set(k,(this.events.get(k)||[]).filter(g=>g!==f))}
  dispatchEvent(e){
    Object.defineProperty(e,'target',{value:this,configurable:true})
    for (const f of [...this.events.get(e.type)||[],this['on'+e.type]]) if(f)f.call(this,e)
    return !e.defaultPrevented
  }
  listens(k){return !!this.events.get(k)?.length||typeof this['on'+k]==='function'}
}
const noop=()=>{}
function attrs(s){
  const a={}
  for(const m of s.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
    a[m[1]]=m[2]??m[3]??m[4]??''
  return a
}
const ctx2D=new Proxy({measureText:s=>({width:String(s).length*6}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
class Element extends Listener {
  constructor(tag,a={}){
    super()
    this.tagName=tag.toUpperCase();this.attrs=a;this.id=a.id||'';this.type=a.type||''
    this.checked='checked' in a;this.hidden='hidden' in a;this.disabled='disabled' in a
    this.min=a.min;this.max=a.max;this.value=a.value||'';this.style={setProperty:noop};this.dataset={}
    for(const k of Object.keys(a))if(k.startsWith('data-'))this.dataset[k.slice(5)]=a[k]
    this.classList={add:noop,remove:noop,toggle:noop};this.textContent='';this.options=[]
    this.clientWidth=this.id==='gl'?600:300;this.clientHeight=this.id==='gl'?320:140
    this.width=300;this.height=150
    this.parentElement={querySelector:s=>s==='output'?{textContent:''}:null,style:{}}
  }
  hasAttribute(k){return k in this.attrs}
  getAttribute(k){return this.attrs[k]??null}
  setAttribute(k,v){this.attrs[k]=String(v)}
  get value(){return this._value}
  set value(v){this._value=String(v)}
  click(){this.dispatchEvent(new Event('click'))}
  getContext(kind){
    if(kind==='2d')return ctx2D
    assert.equal(kind,'webgpu')
    if(!this.ctx){
      let cfg,tex
      this.ctx={configure:c=>{cfg=c},getCurrentTexture:()=>{
        assert(cfg,'Canvas was never configured')
        if(!tex||tex.width!==this.width||tex.height!==this.height) {
          tex?.destroy()
          tex=cfg.device.createTexture({label:'Offscreen mock swapchain',format:cfg.format,size:[this.width,this.height],usage:(cfg.usage??g.GPUTextureUsage.RENDER_ATTACHMENT)|g.GPUTextureUsage.COPY_SRC})
          swapchain=tex
        }
        return tex
      }}
    }
    return this.ctx
  }
}
const registry=new Map()
const markup=src.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<!--[\s\S]*?-->/g,'')
for(const m of markup.matchAll(/<([\w-]+)\b([^>]*)>/g)){
  const a=attrs(m[2])
  if(!a.id)continue
  const el=new Element(m[1],a)
  if(el.tagName==='SELECT'){
    const body=markup.slice(m.index+m[0].length).split(/<\/select\s*>/i,1)[0]
    for(const o of body.matchAll(/<option\b([^>]*)>([^<]*)/gi)){
      const p=attrs(o[1]);el.options.push({value:p.value??o[2].trim(),text:o[2].trim(),selected:'selected' in p})
    }
    el.value=(el.options.find(v=>v.selected)||el.options[0])?.value??''
  }
  assert(!registry.has(el.id),'Duplicate ID: '+el.id)
  registry.set(el.id,el)
}
const doc=Object.assign(new Listener(),{
  createElement:tag=>new Element(tag),getElementById:id=>registry.get(id)||null,hidden:false,
  querySelectorAll:s=>[...registry.values()].filter(el=>s.split(',').some(item=>{
    const k=item.trim().replaceAll('"','').replaceAll("'",'')
    if(k.startsWith('#'))return el.id===k.slice(1)
    const m=/^([\w-]*)(?:\[([\w-]+)(?:=([^\]]+))?\])?$/.exec(k)
    return m&&(!m[1]||el.tagName===m[1].toUpperCase())&&(!m[2]||el.hasAttribute(m[2])&&(m[3]==null||el.getAttribute(m[2])===m[3]))
  }))
})
doc.querySelector=k=>doc.querySelectorAll(k)[0]||null
class ImageData {constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4)}}
let rafId=0,clock=0
const raf=new Map(), win=new Listener()
let seed=218
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32)
const context=vm.createContext({
  ...g,navigator:{gpu,userAgent:'Node+Dawn'},Math:Object.assign(Object.create(Math),{random}),document:doc,
  location:new URL('http://localhost/wide.html'+(process.env.WIDE_QUERY||'')),URL,URLSearchParams,
  console:{...console,error:(...x)=>result.errors.push('console.error '+x.join(' '))},
  ImageData,Blob,TextEncoder,TextDecoder,performance:{now:()=>clock},structuredClone,crypto,
  Event,EventTarget,devicePixelRatio:1,innerWidth:1024,innerHeight:768,
  addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),
  requestAnimationFrame:f=>{raf.set(++rafId,f);return rafId},cancelAnimationFrame:id=>raf.delete(id),
  // No external persistence or data transport. Timers only support local initialization.
  setInterval:noop,clearInterval:noop,setTimeout:(f,n,...args)=>setTimeout(f,n,...args).unref(),clearTimeout
})
context.window=context;context.self=context
const err=()=>registry.get('err')?.textContent?.trim()
async function checkGPU(stage){
  await Promise.all(infoPromises)
  if(device){
    await device.queue.onSubmittedWorkDone()
    const error=await device.popErrorScope()
    device.pushErrorScope('validation')
    if(error)result.errors.push(stage+' '+error.message)
  }
  await yieldPump()
  if(err())result.errors.push(stage+' '+err())
  if(result.errors.length)throw Error('Failed '+stage)
}
async function frame(label){
  const before={...counts}
  active.render.clear();active.compute.clear()
  const jobs=[...raf.values()]
  assert(jobs.length,'No requestAnimationFrame callback')
  raf.clear();clock+=1000/60
  for(const f of jobs)await f(clock)
  await checkGPU(label)
  const delta=Object.fromEntries(Object.keys(before).map(k=>[k,counts[k]-before[k]]))
  const st=context.__flume?.st
  result.frames.push({case:label,...delta,compute:[...active.compute],render:[...active.render],particles:st?.n,time:st?.t})
  assert(delta.passes>0&&delta.draws>0&&delta.submits>0,'No render submission in '+label)
  assert(delta.dispatches>0,'No compute dispatch in '+label)
  if(st)assert(st.n>0&&Number.isFinite(st.t),'Invalid live state in '+label)
}
async function readPixels(name){
  const {width,height}=swapchain
  const stride=width*4
  assert.equal(stride%256,0)
  const staging=device.createBuffer({size:stride*height,usage:g.GPUBufferUsage.MAP_READ|g.GPUBufferUsage.COPY_DST})
  const encoder=device.createCommandEncoder()
  encoder.copyTextureToBuffer({texture:swapchain},{buffer:staging,bytesPerRow:stride},[width,height])
  device.queue.submit([encoder.finish()])
  await staging.mapAsync(g.GPUMapMode.READ)
  const image=new Uint8Array(staging.getMappedRange().slice(0))
  staging.destroy()
  if(process.env.FOAM_CAPTURE){
    const out=Buffer.alloc(width*height*3)
    const bgr=swapchain.format.startsWith('bgra')
    for(let i=0;i<width*height;i++){
      out[3*i]=image[4*i+(bgr?2:0)]
      out[3*i+1]=image[4*i+1]
      out[3*i+2]=image[4*i+(bgr?0:2)]
    }
    writeFileSync(process.env.FOAM_CAPTURE+'-'+name+'.ppm',Buffer.concat([Buffer.from('P6\n'+width+' '+height+'\n255\n'),out]))
  }
  return image
}
async function checkImpact(){
  const el=id=>registry.get(id)
  const {lab,st}=context.__flume
  const canvas=el('gl')
  canvas.clientWidth=64;canvas.clientHeight=32
  if(lab.name!=='drop'||lab.target!==75)el('mlImpactView').click()
  assert.equal(lab.target,75)
  assert.equal(lab.name,'drop')
  el('speed').value='2'
  for(let i=0;i<16&&st.play;i++)await frame('impact-'+i)
  assert.equal(lab.steps,75)
  assert(!st.play&&lab.refined)
  canvas.clientWidth=640;canvas.clientHeight=384
  await frame('on')
  const on=await readPixels('on')
  const saved=lab.last
  assert.equal(saved.waterUnits,31813)
  assert.equal(saved.invalid,0)
  assert(saved.air>0,'Expected local air at contact')
  assert(saved.gas.above>0 && saved.gas.under>0,'Expected a separate surface inventory')
  assert(Math.abs(saved.gas.residual)<1e-4*saved.gas.born,'Gas budget drift')
  el('mlFoamOn').checked=false
  await frame('off')
  const off=await readPixels('off')
  el('mlFoamOn').checked=true
  await frame('repeat')
  const repeat=await readPixels('repeat')
  assert.equal(lab.steps,75)
  assert.equal(lab.last.waterUnits,saved.waterUnits)
  let changed=0,lift=0,unstable=0
  for(let i=0;i<on.length;i+=4){
    let err=0
    for(let j=i;j<i+3;j++){
      err+=Math.abs(on[j]-off[j])
      lift+=on[j]-off[j]
      if(on[j]!==repeat[j])unstable++
    }
    if(err>18)changed++
  }
  result.impact={step:lab.steps,waterUnits:saved.waterUnits,air:saved.air,gas:saved.gas,invalid:saved.invalid,changedPixels:changed,totalPixels:on.length/4,meanLift:lift/(on.length*.75),unstable}
  assert(changed>on.length*.002,'No appreciable foam coverage')
  assert.equal(unstable,0,'Foam moved with simulation paused')
  if(process.env.FOAM_CAPTURE){
    for(const [mode,name] of [[5,'air'],[6,'surface'],[7,'mix']]){
      el('mode').value=mode
      await frame(name)
      await readPixels(name)
    }
    el('mode').value=3
  }
  // Pulse affects the water. Turning off entrainment now must hold cumulative
  // gas generation constant even if this disturbance changes the liquid.
  canvas.clientWidth=128;canvas.clientHeight=96
  el('coast').click()
  assert(st.play&&+el('airGain').value===0)
  for(let i=0;i<8&&st.play;i++)await frame('pulse-'+i)
  assert.equal(lab.steps,110)
  assert(!st.play)
  await frame('pulse-paused')
  assert(lab.steps>saved.step&&lab.last.step===lab.steps)
  assert.equal(lab.last.waterUnits,saved.waterUnits)
  assert.equal(lab.last.gas.born,saved.gas.born)
  assert(lab.last.gas.above>saved.gas.above && lab.last.gas.under<saved.gas.under)
  assert(Math.abs(lab.last.gas.residual)<1e-4*lab.last.gas.born)
  if(process.env.FOAM_CAPTURE){
    canvas.clientWidth=640;canvas.clientHeight=384
    await frame('afterflow')
    await readPixels('afterflow')
  }
  result.pulse={step:lab.steps,airSourceOff:true,gas:lab.last.gas,waterUnits:lab.last.waterUnits}
  let captured
  context.URL=class extends URL{ static createObjectURL(blob){captured=blob;return 'blob:mock'} }
  el('mlSave').click()
  for(let k=0;k<100&&!captured&&!err();k++)await new Promise(r=>setTimeout(r,10))
  assert(captured,err()||'Missing snapshot')
  const report=JSON.parse(await captured.text())
  assert.equal(report.step,lab.steps)
  assert.equal(report.water,report.initial)
  assert(report.airField.length>0)
  assert(Math.abs(report.airVolumesML.stock-lab.last.gas.stock)<.0001)
  result.snapshot={step:report.step,occupiedGasCells:report.airField.length,gas:report.airVolumesML}
  await checkGPU('complete')
}
async function run(){
  const scriptTags=[...src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  assert(scriptTags.length)
  for(const [,a,body] of scriptTags){
    if(/application\/json/.test(a))continue
    await vm.runInContext(body,context,{filename:input})
  }
  for(let i=0;i<250&&!raf.size&&!err();i++)await new Promise(r=>setTimeout(r,4))
  await checkGPU('startup')
  currentTestMass=()=>context.__flume.st.n
  assert(device&&context.__ready,'Startup incomplete')
  assert(result.modules.length>=9&&result.groups>=9,'Too few modules or bind groups')
  if(pixels)return checkImpact()
  await frame('initial')
  await frame('readback')
  const change=doc.getElementById('mlCase'), step=doc.getElementById('mlStep')
  if(change){
    assert(change.listens('change'),'mlCase change handler missing')
    if(step)assert(step.listens('click'),'mlStep click handler missing')
    for(const k of ['rain','shore','drop','neck','dam','still','wide']){
      assert(change.options.some(o=>o.value===k),'Missing mlCase '+k)
      change.value=k
      change.dispatchEvent(new Event('change'))
      await yieldPump()
      assert.equal(change.value,k)
      await frame(k)
      if(step){
        const old=context.__flume.st.t
        step.click()
        await frame(k+'-step')
        assert(Math.abs(context.__flume.st.t-old-(+registry.get('dt').value))<1e-8,'Step did not advance one tick for '+k)
        assert(!context.__flume.st.play)
        if(k==='wide')for(let mode of [0,1,2,4,5,6,7,3]){
          registry.get('mode').value=mode
          await frame('mode-'+mode)
        }
      }
    }
  }
  if(backend==='null'){
    const lab=context.__flume.lab
    for(const [id,scene,target] of [['mlImpactView','drop',75],['mlBreakerView','wide',1250]]){
      registry.get('mlFoamOn').checked=false
      registry.get(id).click()
      assert.equal(lab.target,target)
      assert.equal(lab.name,scene)
      assert.equal(registry.get('mode').value,'3')
      assert(registry.get('mlFoamOn').checked)
      await frame(id)
    }
    result.closeUps=[]
    for(const [id,target,camera] of [['channelView',50,[158,15.38,22,.002,1.572,18]],['shoreView',920,[132,14.68,30.7,.42,1.50,9]]]){
      registry.get(id).click()
      assert.equal(lab.target,target)
      assert.equal(lab.name,'wide')
      assert.equal(context.__flume.st.n,148176)
      registry.get('speed').value='2'
      for(let i=0;i<180&&context.__flume.st.play;i++)await frame(id+'-'+i)
      assert.equal(lab.steps,target)
      assert(!context.__flume.st.play&&lab.refined)
      const actual=['tx','ty','tz','pitch','yaw','dist'].map(k=>context.__flume.cam[k])
      assert.deepEqual(actual,camera)
      result.closeUps.push({id,target,actual})
    }
    result.pauseChecks=[]
    for(const [name,impact,target] of [['rain',.8,85],['rain',5.5,42],['shore',5.5,160]]){
      registry.get('impact').value=String(impact)
      change.value=name;change.dispatchEvent(new Event('change'))
      for(const flag of [false,true]){
        registry.get(flag?'compareOn':'compareOff').click()
        registry.get('speed').value='2'
        const stop=lab.target
        assert.equal(stop,target)
        for(let i=0;i<32&&context.__flume.st.play;i++)await frame(name+'-'+flag+'-'+i)
        assert.equal(lab.steps,stop)
        assert.equal(lab.refined,flag)
        assert(!context.__flume.st.play)
        result.pauseChecks.push({name,impact,flag,stop})
      }
    }
  }
  // Feed the independent numerical harness's captured post-transport
  // parcels to the UI analyzer. The null backend itself does no simulation.
  if(process.env.WATER_CHECKS && backend==='null'){
    const rawArray=name=>{
      const bytes=readFileSync(process.env.WATER_CHECKS+'/'+name+'.npy')
      assert.equal(bytes[6],1)
      return bytes.subarray(10+bytes.readUInt16LE(8))
    }
    change.value='rain';change.dispatchEvent(new Event('change'))
    registry.get('impact').value='5.5'
    registry.get('compareOn').click()
    registry.get('speed').value='2'
    for(let i=0;i<20&&context.__flume.st.play;i++)await frame('export-'+i)
    assert.equal(context.__flume.lab.steps,42)
    const film=rawArray('rain-export-film'),spray=rawArray('rain-export-spray')
    fixtureRain=Buffer.concat([rawArray('rain-export'),Buffer.alloc(16),film,spray,Buffer.alloc(64)])
    const event=JSON.parse(readFileSync(process.env.WATER_CHECKS+'/rain-export.json')).samples.at(-1).events
    const counts=[event.childrenBorn,event.sprayQuantaEmitted,event.dropletsLanded,event.dropletsRejoined,event.refusedRequests,event.depositorParcels,event.parcelsRecovered]
    counts.forEach((n,i)=>fixtureRain.writeUInt32LE(n,fixtureRain.length-48+4*i))
    let saved
    context.URL=class extends URL{static createObjectURL(blob){saved=blob;return 'blob:mock'}}
    registry.get('mlSave').click()
    for(let i=0;i<50&&!saved&&!err();i++)await new Promise(r=>setTimeout(r,5))
    assert(saved,err()||'Export failed')
    const report=JSON.parse(await saved.text())
    assert.equal(report.beads.length,62)
    assert.equal(report.shore.length,361)
    assert.equal(report.inventory.film*4096,3441)
    assert.equal(report.inventory.spray*4096,655)
    assert.equal(report.water,report.initial)
    assert.equal(report.counters.emitted,62)
    assert.equal(report.shore.reduce((s,r)=>s+r[2],0)+report.beads.reduce((s,r)=>s+r[3],0),4096)
    result.rainExport={inventory:report.inventory,spray:report.beads.length,film:report.shore.length}
    fixtureRain=null
    result.replayedPositions={}
    for(const [button,name,expected] of [['abOn','neck',5],['abOff','neck-zero',1]]){
      const bytes=readFileSync(process.env.WATER_CHECKS+'/'+name+'.npy')
      assert.equal(bytes[6],1)
      fixtureParticles=bytes.subarray(10+bytes.readUInt16LE(8))
      assert.equal(fixtureParticles.length,1105*80)
      registry.get(button).click()
      registry.get('speed').value='2'
      const lab=context.__flume.lab
      for(let i=0;i<30&&context.__flume.st.play;i++)await frame(button+'-'+i)
      await yieldPump()
      assert(!context.__flume.st.play&&lab.steps===170)
      const message=registry.get('abResult').textContent
      result.replayedPositions[name]=message
      assert(message.includes(expected+(expected===1?' group':' groups')+' at 2-cell reach'),message)
    }
  }
  await checkGPU('complete')
}
const guard=setTimeout(()=>{console.error('Dawn timeout',JSON.stringify(result));process.exit(1)},backend==='null'?90000:480000)
try{await run();result.ok=true}
catch(e){result.ok=false;result.errors.push(String(e.stack||e))}
finally{
  clearTimeout(guard)
  console.log(JSON.stringify(result,null,2))
  if(device){await device.popErrorScope();device.destroy()}
  process.exit(result.ok?0:1)
}
