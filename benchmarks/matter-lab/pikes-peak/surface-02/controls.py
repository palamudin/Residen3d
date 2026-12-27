from pathlib import Path
from playwright.sync_api import sync_playwright
import math
root=Path(__file__).parent
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for file in [root/'Pikes-Peak-Surface-02.html',root/'Crash-Roulette-Surface-02.html']:
  c=b.new_context(viewport={'width':640,'height':420},offline=True);p=c.new_page();errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(file.as_uri()+'?lite&surfaceProbe&workers=0&free&weather=Mud&gravel&s=400',wait_until='domcontentloaded')
  p.wait_for_function('!!globalThis.peakSurface01',timeout=90000)
  for gravel in [True,False]:
   for direction in [-1,1]:
    rows=p.evaluate('([g,d])=>peakSurface01.checkControls(true,g,d)',[gravel,direction])
    assert all(r['steer']*r['assist']>=-1e-12 for r in rows),rows
    assert all(r['brake']==0 for r in rows)
    assert any(abs(r['assist'])>1e-5 for r in rows[10:]),rows
    assert all(r['parking']==(5<=i<10) for i,r in enumerate(rows))
    for i in range(5,10):
     assert rows[i]['spin'][2:]==[0,0] and min(abs(w) for w in rows[i]['spin'][:2])>20,rows[i]
    assert min(abs(w) for w in rows[10]['spin'][2:])>0.1,rows[10]
  assert not errors,errors
  print(file.name,': rear-only lock, both input signs, steering reversals, unlock and zero service brake passed',flush=True)
  c.close()
 b.close()
