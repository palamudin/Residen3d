"""Re-shoot the four loading stills from a trusted, assembled standalone.
Run python Work/capture36.py Crash-Roulette.html new-stills
Use CHROMIUM to select a specific Chromium. Requires Playwright and WebGPU.
The release build embeds the checked-in AVIFs and never runs this tool.
"""
import base64
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def capture(html, out):
    work = Path(__file__).resolve().parent
    options = json.loads((work / 'camera36.json').read_text())
    camera = (work / 'camera36.js').read_text()
    source = html.read_text(encoding='utf-8')
    swap = "context=screen.getContext('webgpu');context.configure({device,format,alphaMode:'opaque'});"
    start = '  frame(performance.now());\n  if(rrLaunch.page'
    assert source.count(start) == source.count(swap) == 1
    source = source.replace(swap, 'context=null;').replace(start, camera+'\n  if(rrLaunch.page')
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--enable-unsafe-webgpu','--disable-dev-shm-usage','--disable-gpu-watchdog'])
        page = browser.new_page(viewport={'width':840,'height':480})
        page.on('console', lambda m: print(m.text[:500],flush=True))
        page.on('pageerror', lambda e: print(e,flush=True))
        page.route('http://127.0.0.1/**', lambda r: r.fulfill(body=source,content_type='text/html; charset=utf-8'))
        page.goto('http://127.0.0.1/shot?gpu&preset=apex&workers=0&shadow=4096&sky=1&lighting=2&road=3&bed=1&resident=1&clear',wait_until='domcontentloaded')
        page.wait_for_function('()=>window.ready36',timeout=360000)
        for name,wx,gravel in [('deep',5,False),('mud',4,True),('oldRoad',0,True),('poster',1,False)]:
            frame = page.evaluate('shoot36',dict(options,wx=wx,g=gravel))
            (out / (name+'.png')).write_bytes(base64.b64decode(frame))
            print(name,flush=True)
        browser.close()


if __name__ == '__main__':
    capture(Path(sys.argv[1]),Path(sys.argv[2]))
