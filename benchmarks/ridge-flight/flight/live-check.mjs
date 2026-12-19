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
  const errors=[],rocks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{
    const name=new URL(r.url()).pathname.split('/').at(-1)
    if(/^matter-rocks(?:-.*)?\.bin$/.test(name)&&r.ok())rocks.push(name)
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
    assert.equal(data.ocean.name,'clearwater-fft/1')
    assert.equal(data.playbackThroughTick,data.recording.ticks)
    return {bytes,data}
  }
  try{
    // The separate 90-second UI benchmark exercises full woodland and meadow.
    const url='http://127.0.0.1:'+port+'/wingsuit.html?menu=flight&showcase=1&terrain=rocky&matter=1&flora=0'
    await page.goto(url)
    await page.locator('#free').click()
    await page.locator('#flight-meta').filter({hasText:'km/h'}).waitFor({timeout:90000})
    await page.keyboard.down('ShiftLeft')
    await page.waitForFunction(()=>document.querySelector('#jetpack-meter').value<100)
    await page.keyboard.up('ShiftLeft')
    await page.locator('#hud-menu').click()
    await page.locator('#resume').click()
    await page.locator('#flight-hud').waitFor()
    await page.locator('#hud-menu').click()
    await page.locator('#stop').click()
    const live=await save('matter-live')
    assert.ok(live.data.recording.segments.some(row=>row[3]===1),'No boost in recorded input')
    await page.locator('#load').setInputFiles({name:'live.json',mimeType:'application/json',buffer:live.bytes})
    await page.locator('#replay:enabled').click()
    const replay=await save('matter-replay')
    assert.equal(replay.data.scope,'Input replay diagnostics')
    assert.deepEqual(replay.data.recording,live.data.recording)
    assert.deepEqual(replay.data.final,live.data.final,'The input replay changed the final pilot state')
    assert.ok(rocks.length>0,'Matter rock data was never loaded')
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({passed:true,material:'adaptive',boost:true,pauseResume:true,
      replayMatched:true,ticks:live.data.playbackThroughTick,chrome:browser.version()}))
  }catch(e){
    console.error(await page.locator('#status').textContent({timeout:2000}).catch(()=>''),errors)
    throw e
  }
}finally{await browser.close()}
