import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'
import {ridgeWorldDomain} from '../showcase/ridge-region.mjs'
import {TITLE_ACTIONS,titleKey,titleShot,titleStage} from './title-scene.mjs'

const deferred=()=>{
  let resolve,reject
  const promise=new Promise((r,j)=>{resolve=r;reject=j})
  return {promise,resolve,reject}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function mock(options={}){
  const log=[],paints=new Map()
  const make=name=>({view:{name},backend:{interactiveSupported:true,reset(){log.push(['reset',name])},dispose(){log.push(['dispose',name])}}})
  let n=0
  const title=titleStage({
    build:async(name,signal)=>{log.push(['build',name]);await options.build?.(name,signal);return make(name)},
    open:async({view},signal)=>{log.push(['open',view.name]);await options.open?.(view.name,signal)},
    draw:async({view},elapsed,permit)=>{log.push(['draw',view.name,elapsed]);await options.draw?.(view.name,elapsed,permit);
      log.push(['present',view.name,permit()])},
    onStatus:status=>log.push(['status',status]),
    request:fn=>{paints.set(++n,fn);return n},
    cancel:i=>paints.delete(i)
  })
  return {title,log,paints,fire(now){const [id,fn]=[...paints][0];paints.delete(id);fn(now)}}
}
test('title holds absent scenery even without RAF then reuses the exact ready backend',async()=>{
  const opened=deferred(),res=mock({open:()=>opened.promise}),{title,log,paints}=res
  const ready=title.ensure('coast','coast')
  assert.equal(title.ensure('coast','coast'),ready)
  await flush()
  assert.deepEqual(log,[['status','warming'],['build','coast'],['open','coast']])
  assert.equal(paints.size,0)
  opened.resolve();const resource=await ready
  assert.deepEqual(log.at(-1),['status','ready'])
  assert.equal(paints.size,0,'hidden or reduced motion has no animation loop')
  const game=new AbortController(),owned=await title.take('coast',game.signal)
  assert.equal(owned.backend,resource.backend)
  assert.equal(owned.view,resource.view)
  assert.equal(log.filter(r=>r[0]==='build').length,1)
  assert.deepEqual(log.at(-1),['reset','coast'])
  await owned.release();await owned.release()
  assert.equal(log.filter(r=>r[0]==='dispose').length,1)
})

test('early Start uses one device and skips a redundant title view; cancellation retires cleanly',async()=>{
  const initial=deferred(),{title,log}=mock({build:()=>initial.promise})
  const titleReady=title.ensure('ridge','ridge')
  const game=new AbortController(),claim=title.take('ridge',game.signal)
  initial.resolve()
  assert.equal((await titleReady).view.name,'ridge')
  const stage=await claim
  assert.equal(log.filter(r=>r[0]==='open').length,0)
  assert.equal(log.filter(r=>r[0]==='build').length,1)
  game.abort()
  await stage.release()
  assert.deepEqual(log.slice(-2),[['reset','ridge'],['dispose','ridge']])
})

test('switching world or entering the benchmark retires current title resources before allocating again',async()=>{
  const initial=deferred(),state=mock({build:n=>n==='ridge'?initial.promise:null}),{title,log}=state
  const from=title.ensure('ridge','ridge')
  await flush()
  const to=title.ensure('rocky','rocky')
  await flush()
  assert.deepEqual(log.filter(r=>r[0]==='build'),[['build','ridge']])
  initial.resolve()
  await assert.rejects(from,{name:'AbortError'})
  await to
  assert.ok(log.findIndex(r=>r[0]==='dispose'&&r[1]==='ridge')<log.findIndex(r=>r[0]==='build'&&r[1]==='rocky'))
  await title.release()
  assert.deepEqual(log.at(-1),['dispose','rocky'])
  assert.equal(await title.take('rocky',new AbortController().signal),null)
})

test('a superseded in-flight title frame cannot reveal over gameplay or race a second consumer',async()=>{
  const frame=deferred(),r=mock({draw:()=>frame.promise}),{title,log,paints}=r
  title.setAnimation(true);await title.ensure('coast','coast');r.fire(10);await flush()
  assert.deepEqual(log.at(-1),['draw','coast',0])
  const acquired=title.take('coast',new AbortController().signal)
  assert.equal(paints.size,0)
  await flush()
  assert.ok(!log.some(l=>l[0]==='reset'))
  frame.resolve()
  const stage=await acquired
  assert.deepEqual(log.slice(-2),[['present','coast',false],['reset','coast']])
  assert.equal(paints.size,0)
  await stage.release()
})

test('title motion is capped, does not accrue hidden time and only uses non-simulation scenery',async()=>{
  const r=mock(),{title,log,paints}=r
  title.setAnimation(true);await title.ensure('ridge','ridge');r.fire(0);await flush()
  r.fire(33);await flush()
  assert.equal(log.filter(r=>r[0]==='draw').length,1)
  r.fire(100);await flush()
  assert.deepEqual(log.filter(r=>r[0]==='draw').map(q=>q[2]),[0,.1])
  title.setAnimation(false)
  assert.equal(paints.size,0)
  title.setAnimation(true)
  r.fire(4e7);await flush()
  assert.deepEqual(log.filter(r=>r[0]==='draw').map(q=>q[2]),[0,.1,.1])
  await title.release()
  assert.equal(paints.size,0)
  const captures=[]
  const check=(domain,heightAt)=>{
    const still=titleShot({domain,heightAt}),a=still(0),b=still(7)
    assert.deepEqual(a.pose.slice(0,3),b.pose.slice(0,3))
    assert.notDeepEqual(a.pose.slice(3,7),b.pose.slice(3,7))
    assert.equal(a.clock,domain.environment.skyStart)
    assert.equal(b.clock,a.clock+7)
    assert.equal(a.worldTick,0);assert.equal(b.worldTick,0)
    const [x,y,z]=a.pose
    assert.ok(x>=domain.x[0]&&x<=domain.x[1]&&y<=domain.y[1]&&z>=domain.z[0]&&z<=domain.z[1])
    assert.ok(y-heightAt(x,z)>=175)
    captures.push(a.pose)
  }
  check(ridgeWorldDomain(0,true,true),()=>100)
  for(const profile of ['original','watershed','rocky']){
    const terrain=createRegion(undefined,profile)
    check(flightDomain(terrain,1,true,true,'ridge'),terrain.heightAt)
    check(flightDomain(terrain,1,true,true,'thermal'),terrain.heightAt)
  }
  assert.equal(captures.length,7)
})

test('failed preparation restores fallback, can be retried explicitly and does not consume a live lease',async()=>{
  const {title,log}=mock({open(){throw Error('cannot open title')}})
  await assert.rejects(title.ensure('ridge','ridge'),/cannot open title/)
  assert.equal(await title.take('ridge',new AbortController().signal),null)
  assert.deepEqual(log.slice(-2),[['status','unavailable'],['dispose','ridge']])
})

test('native UI actions preserve keyboard and full-viewport fallback contracts',()=>{
  const ev=(key,fields={})=>({key,...fields})
  assert.deepEqual(titleKey(ev('ArrowDown'),'free'),{select:'thermals'})
  assert.deepEqual(titleKey(ev('ArrowLeft'),'free'),{select:'settings'})
  assert.deepEqual(titleKey(ev('End'),'free'),{select:'settings'})
  assert.deepEqual(titleKey(ev('Enter'),'coast'),{launch:'coast'})
  assert.equal(titleKey(ev('Enter',{target:{closest:()=>true}}),'free'),null)
  for(const key of ['Escape','Tab','F5','Shadow'])assert.equal(titleKey(ev(key),'free'),null)
  for(const flags of [{metaKey:true},{ctrlKey:true},{isComposing:true},{repeat:true}]){
    assert.equal(titleKey(ev('s',flags),'thermals'),null)
  }
  const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
  const html=file('wingsuit.html'),css=file('cloudsurf.css')
  const logo=readFileSync(new URL('../art/cloudsurf-lockup.svg',import.meta.url))
  assert.equal(createHash('sha256').update(logo).digest('hex'),'678eed83b74af85f607ed2f164e31a18dc204db0675a16e57a6c7c5677688d2d')
  assert.doesNotMatch(String(logo),/<script|foreignObject|javascript:|href=|url\(|\son\w+=/i)
  assert.deepEqual([...html.matchAll(/<button class="sky-choice" data-title="([^"]+)"/g)].map(r=>r[1]),TITLE_ACTIONS)
  assert.doesNotMatch(html+css,/\.png["')]|@font-face|https?:\/\/fonts/i)
  for(const id of ['pitch-welcome','pitch-mode','resume','hud-tech','save','pane-credits','pane-benchmark','world','back-title']){
    assert.match(html,new RegExp('id="'+id+'"'))
  }
  assert.match(css,/100dvh/)
  assert.match(css,/max-width:680px.*orientation:portrait/)
  assert.match(css,/hover:none.*pointer:coarse/)
  assert.match(css,/title-ready=false.*visibility:hidden/)
  assert.match(css,/loading.*::backdrop.*backdrop-filter:none/)
  assert.doesNotMatch(html+css,/mode-card|FLIGHT DESK|--desk-edge/)
  assert.match(css,/\.flight-menu\[open\]\{[\s\S]*?inset:auto var\(--sky-menu-right\) var\(--sky-menu-bottom\)[\s\S]*?background:none;border:0;box-shadow:none/)
  assert.match(file('index.html'),/location.replace\('\.\/wingsuit\.html'\+location.search\+location.hash\)/)
  assert.match(file('ridge-bench.html'),/ARCHIVED MATCHED RIDGE BENCH/)
  assert.match(file('vite.config.js'),/landing:path\('\.\/index\.html'\),bench:path\('\.\/ridge-bench\.html'\)/)
})


test('Ridge startup defers coast terrain and the thermal preset shares its renderer lease',()=>{
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8')
  assert.match(main,/let originalRegion=null,watershedRegion=null,rockyRegion=null/)
  assert.match(main,/region:coast\?region\(\):null/)
  assert.match(main,/if\(name==='coast'&&!expanded\(\)\)\$\('world'\).value='rocky'/)
  assert.match(main,/coast\?site:'ridge-assets'/)
  assert.match(main,/!replay&&!options.coast&&options.site==='thermal'\?ridgeThermalStart/)
  const bench=main.slice(main.indexOf('async function benchRidge'),main.indexOf('async function start(kind)'))
  assert.doesNotMatch(bench,/ridgeThermalStart|title.take|site:terrainSite/)
})

test('title is free of build badges and loading messages; flight launch still has its progress status',async()=>{
  const {readFile}=await import('node:fs/promises')
  const html=await readFile(new URL('../wingsuit.html',import.meta.url),'utf8')
  const main=await readFile(new URL('./main.js',import.meta.url),'utf8')
  assert.doesNotMatch(html,/title-build|title-status|WIP\s*[·•-]\s*v0/)
  assert.doesNotMatch(main,/title-status/)
  assert.match(html,/id="status"/)
  assert.match(main,/Preparing launch assets/)
  assert.match(main,/screen==='loading'.*status\(message\)/)
})


test('the live Rocky URL forwards the smooth streaming opt-in to the native backend',async()=>{
  const {readFile}=await import('node:fs/promises')
  const main=await readFile(new URL('./main.js',import.meta.url),'utf8')
  assert.match(main,/smoothStream=value\.get\('smoothstream'\)==='1'/)
  assert.match(main,/expandedBackend\(view,\{\.\.\.common,[\s\S]*?heat:true,smoothStream/)
})
