import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
a=[]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for edition in ['off','on']:
  c=b.new_context(viewport={'width':970,'height':630},offline=True);p=c.new_page();errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  query='?lite&workers=0&surfaceProbe'+('&noReadAhead' if edition=='off' else '')
  p.goto((root/'Pikes-Peak-Surface-03.html').as_uri()+query,wait_until='domcontentloaded')
  p.wait_for_function('!!globalThis.peakSurface01',timeout=90000)
  p.wait_for_function("document.getElementById('loader').hidden")
  tape=p.evaluate('peakSurface01.tape(480)')
  tape.pop('ms',None)
  samples=p.evaluate('''() => Array.from({length:120},(_,j)=>peakSurface01.compare(400+(j>>3),((j%8)-4)*.51,14))''')
  a.append((tape,samples))
  p.keyboard.press('z')
  p.wait_for_timeout(1400)
  p.locator('#scene').screenshot(path=str(root/f'cockpit-{edition}.jpg'))
  p.keyboard.press('z')
  for _ in range(6):p.keyboard.press('c')
  p.wait_for_timeout(1000)
  p.locator('#scene').screenshot(path=str(root/f'wheel-{edition}.jpg'))
  assert not errors,errors
  print(edition,tape,flush=True)
  c.close()
 assert a[0]==a[1]
 print('Read-ahead off/on: same drive and 120 contact probes; cockpit and wheel inputs exercised.',flush=True)
 p=b.new_page();p.goto((root/'Crash-Roulette-Surface-03.html').as_uri()+'?lite&workers=0',wait_until='domcontentloaded')
 p.locator('#rrRace').wait_for(state='visible',timeout=90000)
 print('Dedicated standalone opens the race menu.',flush=True)
 b.close()
