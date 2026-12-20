// Optional end-to-end check against a running Cloudsurf FFT server.
// Use real keyboard events and exported recordings. Never read the pilot directly.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {parseArgs} from 'node:util'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const {chromium}=createRequire(import.meta.url)('playwright')
const {values:{port,out}}=parseArgs({options:{
  port:{type:'string',default:'8765'},out:{type:'string'}
}})
assert.ok(/^\d+$/.test(port)&&Number(port)>0&&Number(port)<=65535,'Invalid loopback port')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[],rocks=[],sediment=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{
    const name=new URL(r.url()).pathname.split('/').at(-1)
    if(/^matter-rocks(?:-.*)?\.bin$/.test(name)&&r.ok())rocks.push(name)
    if(/^matter-sand(?:-.*)?\.bin$/.test(name)&&r.ok())sediment.push(name)
    if(/^strata(-relief)?\.webp$/.test(name))errors.push('Loaded original rock texture '+name)
  })
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}))
  const save=async name=>{
    await page.locator('#save:enabled').waitFor({timeout:60000})
    const pending=page.waitForEvent('download')
    await page.locator('#save').click()
    const download=await pending
    const bytes=await readFile(await download.path())
    if(out)await writeFile(join(out,name+'.json'),bytes)
    const data=JSON.parse(bytes)
    assert.equal(data.kind,'resident-wingsuit-review/1')
    assert.equal(data.adapter.isFallbackAdapter,false)
    assert.equal(data.graphics.matter,'adaptive')
    assert.equal(data.graphics.sand,'matter-sand/1')
    assert.equal(data.ocean.name,'clearwater-fft/1')
    assert.equal(data.playbackThroughTick,data.recording.ticks)
    return {bytes,data}
  }
  try{
    // The separate 90-second UI benchmark exercises full woodland and meadow.
    const url='http://127.0.0.1:'+port+'/wingsuit.html?menu=flight&profile=120&showcase=1&terrain=rocky&matter=1&flora=0'
    await page.goto(url)
    const steer=page.locator('#mouse-sensitivity'),look=page.locator('#view-sensitivity')
    assert.equal(await steer.inputValue(),'1')
    assert.equal(await look.inputValue(),'2')
    await steer.press('ArrowLeft')
    await look.press('ArrowRight')
    await page.reload()
    await page.waitForSelector('#pointer-settings:not([hidden])')
    assert.equal(await steer.inputValue(),'0.95')
    assert.equal(await look.inputValue(),'2.05')
    if(out)await page.screenshot({path:join(out,'settings.png')})
    await page.locator('#free').click()
    await page.locator('#flight-meta').filter({hasText:'km/h'}).waitFor({timeout:90000})
    await page.keyboard.press('h')
    await page.locator('#telemetry').waitFor()
    await page.mouse.move(840,500)
    await page.mouse.down({button:'right'})
    await page.mouse.move(1080,540,{steps:24})
    await page.mouse.up({button:'right'})
    await page.mouse.click(1080,540)
    await page.waitForFunction(()=>!!document.pointerLockElement)
    await page.mouse.move(980,530,{steps:14})
    await page.mouse.down({button:'right'})
    await page.mouse.move(860,510,{steps:20})
    await page.mouse.up({button:'right'})
    await page.keyboard.down('ShiftLeft')
    await page.waitForFunction(()=>document.querySelector('#jetpack-meter').value<100)
    await page.keyboard.up('ShiftLeft')
    await page.evaluate(()=>document.exitPointerLock())
    await page.locator('#resume').waitFor()
    if(out)await page.screenshot({path:join(out,'paused.png')})
    assert.equal(await look.inputValue(),'2.05')
    await page.locator('#sensitivity-reset').click()
    assert.equal(await look.inputValue(),'2')
    assert.equal(await steer.inputValue(),'1')
    await page.locator('#resume').click()
    await page.locator('#flight-hud').waitFor()
    await page.locator('#hud-menu').click()
    await page.locator('#stop').click()
    const live=await save('matter-live')
    assert.ok(live.data.recording.segments.some(row=>row[3]===1),'No boost in recorded input')
    const events=live.data.performance.frames.filter(f=>f.pointer?.samples>0)
    assert.ok(events.length>0,'No profile samples with pointer input')
    assert.ok(live.data.recording.segments.some(row=>row[9]&&Math.abs(row[7])>.2),'Missing live view motion')
    assert.ok(live.data.recording.segments.some(row=>!row[9]&&Math.abs(row[5])>.04),'Missing steering after RMB release')
    await page.locator('#load').setInputFiles({name:'live.json',mimeType:'application/json',buffer:live.bytes})
    await page.locator('#replay:enabled').click()
    const replay=await save('matter-replay')
    assert.equal(replay.data.scope,'Input replay diagnostics')
    assert.deepEqual(replay.data.recording,live.data.recording)
    assert.deepEqual(replay.data.final,live.data.final,'The input replay changed the final pilot state')
    for(const {data} of [live,replay]){
      assert.ok(data.graphics.performance120&&data.graphics.turnCache)
      assert.equal(data.opening.preflight.directions,6)
      assert.equal(data.opening.preflight.stable,2)
      assert.ok(data.opening.preflight.readyMs>=data.opening.preflight.renderMs)
      assert.equal(typeof data.opening.preflight.reusedTitle,'boolean')
      assert.equal(data.opening.resident.pages,1600)
      assert.equal(data.opening.stream.pending,0)
      assert.ok(data.distanceStream.cpu.submissions>0)
      assert.equal(data.distanceStream.terrain.delayed,0)
    }
    assert.ok(rocks.length>0,'Matter rock data was never loaded')
    assert.ok(sediment.length>0,'Matter sand data was never loaded')
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({passed:true,material:'adaptive',boost:true,pauseResume:true,
      replayMatched:true,stream:events[0].pointer.stream,samples:events.at(-1).pointer.samples,ticks:live.data.playbackThroughTick,chrome:browser.version()}))
  }catch(e){
    console.error(await page.locator('#status').textContent({timeout:2000}).catch(()=>''),errors)
    throw e
  }
}finally{await browser.close()}
