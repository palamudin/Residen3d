"""Deterministic local inspection of a trusted standalone Mlaska build.
Usage: python3 qa/view.py path/to/scene.html --tag v30 --shots cove:2.9 breaker:4.45 shallows:7.10
The worker and shader pipeline are unchanged. The real frame callback is held until the chosen clock tick.
"""
import argparse, json, time, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
CAMS={
  'cove':[[35,32,-75],[-3,0,-20],.92],
  'bay':[[65,58,-118],[-7,0,-35],.87],
  'shallows':[[-4,9.4,-13],[-4,0,-6.3],.91],
  'beach':[[6.9,1.13,.88],[-6,.22,-5.3],.93],
  'near':[[2.7,2.2,1.7],[-2,.04,-2.7],.91],
  'top':[[-10,10.5,-9.2],[-10,0,-9.24],.99],
  'foam':[[.44,.83,2.25],[0,.096,.77],.85],
  'breaker':[[1.56,.78,3.20],[0,.235,2.11],.73],
  'backwash':[[.65,1.22,3.03],[0,.182,2.22],.74],
  'rock':[[-36.4,1.5,-62.65],[-38.52,.18,-59.8],.76],
  'surface':[[7.42,.38,-37.8],[6.91,.08,-39.49],.53]
}
INIT=r"""
(()=>{
 const raf=requestAnimationFrame.bind(window);
 window.requestAnimationFrame=cb=>{if(cb.name!='draw')return raf(cb);window.held=cb;return 901};
 Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
 window.deviceErrors=[];
 const request=GPUAdapter.prototype.requestDevice;
 GPUAdapter.prototype.requestDevice=async function(...args){
   const clock=window.makeFrameClock;
   if(clock)window.makeFrameClock=(...a)=>(window.testClock=clock(...a));
   const d=window.testDevice=await request.apply(this,args);
   d.addEventListener('uncapturederror',e=>deviceErrors.push(e.error.message));
   d.lost.then(e=>deviceErrors.push(e.message));
   console.log('GPU',this.info.vendor,this.info.architecture);
   return d;
 };
 const begin=GPUCommandEncoder.prototype.beginRenderPass;
 const hiddenViews=/^(Camp|Bay reflection|Mirror footprint .+|STING · moving shore|Finish|occlusion|glare|Accumulate subpixels)$/;
 const noop=new Proxy({},{get:()=>()=>{}});
 let prep=false,passes={};
 GPUCommandEncoder.prototype.beginRenderPass=function(desc){
   const k=desc.label||'untitled';
   if(prep&&hiddenViews.test(k))return noop;
   passes[k]=(passes[k]||0)+1;
   return begin.call(this,desc);
 };
 window.renderAt=async ([target,pre])=>{
   const c=window.testClock;
   if(!c||target<c.tick)throw Error('Missing clock or requested earlier time');
   let waits=0;
   while(c.tick<target||!c.ready){
     if(c.tick<target&&c.solved>c.tick)c.selectTick(Math.min(target,c.solved));
     else await new Promise(r=>setTimeout(r,5));
     if(++waits>24000||deviceErrors.length)throw Error('Waiting for tick '+target+' failed at '+c.tick+' '+deviceErrors);
   }
   const draw=window.held;window.held=null;
   prep=pre;passes={};
   draw(1000);
   await window.testDevice.queue.onSubmittedWorkDone();
   if(!pre) await new Promise(r=>raf(()=>raf(r)));
   if(c.tick!==target||(!pre&&!passes.Finish)||deviceErrors.length)throw Error(JSON.stringify({tick:c.tick,passes,deviceErrors}));
   return {tick:c.tick,passes,pebbles:c.lower.count,active:c.lower.active,dimensions:[bay.width,bay.height],status:document.querySelector('#solver').innerText};
 };
})();
"""
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('html',type=Path)
 p.add_argument('--tag',default='original')
 p.add_argument('--shots',nargs='+',default=['cove:2.9','breaker:4.45','shallows:7.1'])
 p.add_argument('--size',type=int,nargs=2,default=[576,324])
 p.add_argument('--layers',nargs='*',type=int,default=[],help='Additional foam layer IDs to draw at each held frame')
 p.add_argument('--mask',action='store_true')
 p.add_argument('--warm',type=int,default=1,help='Number of hidden 50 ms frames per shot')
 p.add_argument('--query',default='pebbles=1')
 p.add_argument('--set',nargs='*',default=[],help='set a DOM control, e.g. --set climate=0 hour=15')
 p.add_argument('--click',nargs='*',default=[],help='click controls after setting values, e.g. --set tideRate=0 --click toLow')
 p.add_argument('--chromium',type=Path,default=HERE/'chromium')
 p.add_argument('--out',type=Path,default=HERE/'views')
 p.add_argument('--inlet-at-boot',type=float,default=None,help='Test-only constant wave setting installed before the worker clock starts')
 a=p.parse_args()
 a.out.mkdir(exist_ok=True,parents=True)
 sha=hashlib.sha256(a.html.read_bytes()).hexdigest()
 start=time.monotonic()
 def log(*args):print(round(time.monotonic()-start,2),*args,flush=True)
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=str(a.chromium.resolve()),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--enable-dawn-features=allow_unsafe_apis','--disable-dev-shm-usage','--no-sandbox','--disable-background-networking'])
  try:
   page=b.new_page(viewport=dict(width=a.size[0],height=a.size[1]),device_scale_factor=1)
   errors=[]
   page.on('console',lambda m:log(m.type,m.text[:360]))
   page.on('pageerror',lambda m:(log('pageerror',str(m)[:540]),errors.append(str(m))))
   page.on('crash',lambda x:log('PAGE CRASHED'))
   page.route('http**://**/*',lambda route:route.abort())
   page.add_init_script(INIT)
   if a.inlet_at_boot is not None:
    if not .25<=a.inlet_at_boot<=1.55:raise ValueError('inlet outside allowed range')
    page.add_init_script("""
      (()=>{ const send=Worker.prototype.postMessage;
        Worker.prototype.postMessage=function(data,...rest){
          if(data&&typeof data.wave==='number')data={...data,wave:FORCING};
          return send.call(this,data,...rest);
        };
      })();
    """.replace('FORCING',json.dumps(a.inlet_at_boot)))
   page.goto(a.html.resolve().as_uri()+'?'+a.query,wait_until='domcontentloaded',timeout=90000)
   msg=None
   for _ in range(240):
    s=page.evaluate("()=>[document.querySelector('#message')?.textContent,document.querySelector('#wheel')?.hidden,!!window.held]")
    if s[0]!=msg:log('Loading',s);msg=s[0]
    if s[1] or errors:raise RuntimeError((s,errors))
    if s[2]:break
    page.wait_for_timeout(500)
   else:raise TimeoutError('No draw callback')
   page.keyboard.press('h')
   page.evaluate("()=>{const e=document.getElementById('msaa');if(e.checked)e.click()}")
   for opt in a.set:
    field,value=opt.split('=',1)
    log('set',field,page.evaluate("""([id,v])=>{const e=document.getElementById(id);if(!e)throw Error(id);e.value=v;
     e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));return e.value}""",[field,value]))
   for field in a.click:
    page.evaluate("id=>document.getElementById(id).click()",field)
   last=0
   for shot in a.shots:
    name,t=shot.split(':');tick=round(float(t)*200)
    log(name,tick)
    page.evaluate('v=>{shots[1][1]=v[0];shots[1][2]=v[1];shots[1][3]=v[2]}',CAMS[name])
    page.keyboard.press('2')
    for i in range(max(last+10,tick-10*a.warm),tick,10):
     log('prepare',i)
     page.evaluate('x=>renderAt(x)',[i,True])
    log('render',tick)
    record=page.evaluate('x=>renderAt(x)',[tick,False])
    if errors:raise RuntimeError(errors)
    if not all(record["passes"].get(k) for k in ("Camp","STING · moving shore","Finish")):
     raise RuntimeError(("Incomplete frame",record["passes"]))
    record.update(click=a.click,sea=page.evaluate("""()=>({
     gauge:document.getElementById('seaGauge')?.textContent,
     inlet:window.testClock.lower.inlet,
     packet:window.testClock.lower.tide?Array.from(window.testClock.lower.tide):null,
     values:Object.fromEntries(['climate','hour','seaMonth','seaTint','tideRate','tideSize','murk'].map(id=>[id,document.getElementById(id)?.value]))
    })"""))
    record.update(view=name,camera=CAMS[name],sha256=sha,query=a.query,controls=a.set,warm=a.warm,inletAtBoot=a.inlet_at_boot)
    file=a.out/f'{a.tag}-{name}-{t}'
    log('finish',record)
    page.screenshot(path=str(file)+'.png',timeout=90000)
    Path(str(file)+'.json').write_text(json.dumps(record,indent=2))
    log('saved',file)
    if a.layers:
     page.evaluate("()=>{const c=document.getElementById('foamMask'); if(c.checked!=="+str(a.mask).lower()+")c.click()}")
     for layer in a.layers:
      info=page.evaluate("""v=>{
       const sel=document.getElementById('foamView');sel.value=String(v)
       sel.dispatchEvent(new Event('change',{bubbles:true}))
       const tag=document.getElementById('foamTag')
       if(sel.value!==String(v))throw Error('missing option')
       return [sel.value,tag.textContent,document.getElementById('foamDesc').textContent]}""",layer)
      frame=page.evaluate('x=>renderAt(x)',[tick,False])
      assert frame['tick']==tick and frame['passes']['Finish'] and not errors
      page.screenshot(path=str(file)+'-layer'+str(layer)+'.png',timeout=90000)
      log('layer',info[0],info[1],tick)
     page.evaluate("""()=>{const e=document.getElementById('foamView');e.value='0';e.dispatchEvent(new Event('change')) 
     const c=document.getElementById('foamMask');if(c.checked)c.click()}""")
    last=tick
  finally:b.close()
if __name__=='__main__':main()
