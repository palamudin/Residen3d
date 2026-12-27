from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
runs=[]
with sync_playwright() as w:
 browser=w.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for edition,file in [('01',Path(__import__('sys').argv[1]).resolve()),('02',root/'Pikes-Peak-Surface-02.html')]:
  c=browser.new_context(viewport={'width':970,'height':630},offline=True)
  p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(file.as_uri()+'?lite&surfaceProbe&workers=0',wait_until='domcontentloaded')
  p.wait_for_function('!!globalThis.peakSurface01',timeout=90000)
  p.wait_for_function("document.getElementById('loader').hidden")
  tape=p.evaluate('peakSurface01.tape(480)')
  sample=p.evaluate('''() => Array.from({length:300},(_,i)=>peakSurface01.compare(400+((i*31)%100)*.10,((i*67)%101-50)*.036,17))''')
  p.wait_for_timeout(900)
  p.locator('#scene').screenshot(path=str(root/('chase-'+edition+'.png')),timeout=25000)
  for _ in range(6):p.keyboard.press('c')
  p.wait_for_timeout(940)
  p.locator('#scene').screenshot(path=str(root/('close-'+edition+'.png')),timeout=25000)
  assert not errors,errors
  for item in sample:item.pop('margin',None)
  tape.pop('ms')
  runs.append({'tape':tape,'samples':sample})
  print(edition,tape,flush=True)
  c.close()
 print('Close/wheel and chase captures saved, same viewport (Lite).',flush=True)
 p=browser.new_page()
 p.goto((root/'Crash-Roulette-Surface-02.html').as_uri()+'?lite&workers=0',wait_until='domcontentloaded')
 p.locator('#rrRace').wait_for(state='visible',timeout=90000)
 print('Dedicated Crash Roulette menu verified.',flush=True)
 browser.close()
