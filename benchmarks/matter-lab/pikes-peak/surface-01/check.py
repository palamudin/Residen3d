import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
style=sys.argv[1]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=sys.argv[2],headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--enable-features=Vulkan','--use-angle=swiftshader','--disable-vulkan-surface','--disable-gpu-watchdog'] if style=='gpu' else ['--no-sandbox','--disable-dev-shm-usage'])
 for mode in ['shared','stock']:
  c=b.new_context(viewport={'width':900,'height':580},offline=True)
  p=c.new_page()
  err=[];p.on('pageerror',lambda e:err.append(str(e)))
  p.on('console',lambda m:print('CONSOLE',m.text[:350],flush=True) if m.type in ('error','warning') else None)
  q=f'?{style}&surface={mode}&surfaceProbe&workers=0'
  p.goto(Path('Pikes-Peak-Surface-01.html').resolve().as_uri()+q,wait_until='domcontentloaded')
  try:p.wait_for_function('!!globalThis.peakSurface01',timeout=90000)
  except:
   print('BOOT FAILED',p.locator('#status').text_content(),err,flush=True);raise
  print('loaded',mode,p.evaluate('peakSurface01.renderer'),p.evaluate('peakSurface01.state'),flush=True)
  # Probe stops auto motion without showing an overlay
  p.wait_for_timeout(400)
  tape=p.evaluate('peakSurface01.tape(480)')
  p.wait_for_timeout(3000)
  p.locator('#scene').screenshot(path=f'{style}-{mode}.jpg',timeout=90000)
  data=p.evaluate('''() => { const {s,x}=peakSurface01.state; return {state:peakSurface01.state, tests:Array.from({length:8},()=>peakSurface01.timing()), samples:Array.from({length:29},(_,j)=>peakSurface01.compare(s-2,x+(j-14)*.065,17))}}''')
  data['tape']=tape;data['errors']=err;data['renderer']=p.evaluate('peakSurface01.renderer')
  Path(f'{style}-{mode}.json').write_text(json.dumps(data,indent=2))
  print(mode, tape,[x['ms'] for x in data['tests']],err,flush=True)
  c.close()
 b.close()
