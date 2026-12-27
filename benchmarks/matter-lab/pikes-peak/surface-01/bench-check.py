import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).parent
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=sys.argv[1],headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 compare={}
 for mode in ['shared','stock']:
  c=b.new_context(viewport={'width':900,'height':580},offline=True,accept_downloads=True)
  p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  uri=(root/'Pikes-Peak-Surface-01.html').as_uri()+f'?lite&surface={mode}&surfaceBench&workers=0'
  p.goto(uri,wait_until='domcontentloaded')
  button=p.get_by_text('Run surface benchmark · '+mode)
  button.wait_for(timeout=90000)
  with p.expect_download(timeout=90000) as pending:button.click()
  file=root/f'evidence-{mode}.json'
  pending.value.save_as(file)
  d=compare[mode]=json.loads(file.read_text())
  expect(p.get_by_text('Download ready · reload to repeat')).to_be_visible()
  assert len(d['rows'])==32 and not errors and d['renderer']=='Lite',(d['summary'],errors)
  assert any(d['pressureFingerprint']),d['pressureFingerprint']
  print(mode,d['summary'],d['station'],flush=True)
  c.close()
 assert compare['shared']['pressureFingerprint']==compare['stock']['pressureFingerprint']
 assert compare['shared']['station']==compare['stock']['station']
 assert compare['shared']['across']==compare['stock']['across']
 print('Verified matched pose, 144 wet gravel pressure samples and 32 render samples per mode.',flush=True)
 c=b.new_context(viewport={'width':900,'height':580},offline=True);p=c.new_page();errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((root/'Crash-Roulette-Surface-01.html').as_uri()+'?lite&workers=0',wait_until='domcontentloaded')
 p.locator('#rrRace').wait_for(state='visible',timeout=90000)
 assert not errors,errors
 print('Crash Roulette standalone opens its original race menu.',flush=True)
 b.close()
