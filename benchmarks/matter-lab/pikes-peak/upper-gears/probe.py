import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
f=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':800,'height':540}); errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f.as_uri()+'?free&weather=Dry&s=400&lite&workers=0&surfaceProbe',wait_until='domcontentloaded')
 p.wait_for_function('!!globalThis.peakSurface01 && document.getElementById("loader").hidden',timeout=90000)
 print(p.evaluate('''() => ({
  kits:Car.kits.map(k=>[k.name,k.radius]),
  ms:Car.engines.map(e=>[e.name,e.limit,e.peakKw]),
  boxes:Car.boxes.map(b=>b.ceiling),
  slope:Array.from({length:14},(_,i)=>[i*100,road(i*100).grade,road(i*100).curvature]),
  preset:(typeof rrCast)})'''),flush=True)
 print(json.dumps(p.evaluate(Path(__file__).with_name('roll.js').read_text())),flush=True)
 assert not errors,errors
 b.close()
