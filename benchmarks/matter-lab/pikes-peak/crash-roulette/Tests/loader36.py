"""Smoke-test the standalone startup UI with Playwright Chromium.

python Tests/loader36.py Crash-Roulette.html [screenshot-dir]
Set CHROMIUM to use a local browser. Only run against a trusted build.
The loader is held at its first progress update, then allowed to finish
normally using Lite startup. The continuous scene loop is skipped.
"""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

SIZES = [(1440, 900), (390, 844), (844, 390), (1920, 1080), (1280, 360), (600, 600)]
FACES = """async () => {
 const bgs=Array.from(document.querySelectorAll('#loadShot i'),
    el=>getComputedStyle(el).backgroundImage);
 if(bgs.length!==4 || new Set(bgs).size!==4)throw Error("Expected four different plates");
 return Promise.all(bgs.map(async bg=>{
   const m=bg.match(/url\\(["']?(data:image\\/[^"')]+)/);
   if(!m)throw Error("Missing embedded plate");
   const img=new Image();img.src=m[1];await img.decode();
   return [img.naturalWidth,img.naturalHeight];
 }));
}"""


def check_loader(page, w, h):
    handle = page.locator('#loadDrag')
    stage = page.locator('#loader')
    handle.wait_for(state='visible')
    assert page.locator('#status').inner_text().strip()
    assert page.locator('#loadPct').inner_text()=='12%'
    bounds=page.locator('.loadState').bounding_box()
    assert bounds['y']>.78*h and bounds['y']+bounds['height']<=h, bounds
    assert page.locator('#progress').bounding_box()['width'] > 0
    for i in range(4):
        tag = page.locator(f'#load{i}')
        tag.wait_for(state='visible', timeout=3000)
        rect = tag.bounding_box()
        assert 0 <= rect['x'] and rect['x'] + rect['width'] <= w+1, rect
        assert 0 <= rect['y'] and rect['y'] + rect['height'] <= h+1, rect
    def check(x, y):
        rect = handle.bounding_box()
        assert abs(rect['x']+rect['width']/2-w*x) <= 2, rect
        assert abs(rect['y']+rect['height']/2-h*y) <= 2, rect
        pos = stage.evaluate("""e=>['--x','--y'].map(key=>parseFloat(getComputedStyle(e).getPropertyValue(key)))""")
        assert abs(pos[0]-100*x)<.4 and abs(pos[1]-100*y)<.4, pos
        cuts = page.locator('#loadShot i').evaluate_all('els=>els.map(e=>getComputedStyle(e).clipPath)')
        assert len(set(cuts))==4 and all('inset(' in c for c in cuts),cuts
        return cuts
    original = check(.5,.5)
    page.mouse.move(w/2,h/2)
    page.mouse.down()
    page.mouse.move(.69*w,.25*h,steps=5)
    page.mouse.up()
    moved = check(.69,.25)
    assert all(a != b for a,b in zip(moved,original))
    handle.focus()
    for key in ('ArrowLeft', 'Shift+ArrowDown'):
        page.keyboard.press(key)
    check(.68,.35)
    page.keyboard.press('Enter')
    check(.5,.5)
    print(f'{w}x{h} loader and two-axis pointer/keyboard checks passed',flush=True)


def main(source, out):
    text = Path(source).read_text(encoding='utf-8')
    gate = '  await Promise.all(Object.entries(packed).map('
    draw = '  frame(performance.now());\n  if(rrLaunch.page'
    assert text.count(gate)==text.count(draw)==1, 'Review startup instrumentation'
    text = text.replace(gate,'  await new Promise(done=>window.resumeBoot36=done);\n'+gate)
    text = text.replace(draw, '  if(rrLaunch.page')
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-dev-shm-usage'])
        page=browser.new_page()
        errors=[]
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.route('**/*',lambda r:r.fulfill(status=200,body=text,content_type='text/html; charset=utf-8')
                   if r.request.resource_type=='document' else r.abort())
        page.goto('http://127.0.0.1/roulette.html?lite&workers=0',wait_until='domcontentloaded')
        page.wait_for_function("()=>typeof window.resumeBoot36==='function'")
        page.evaluate('document.fonts.ready')
        plates=page.evaluate(FACES)
        print('Decoded embedded plates',plates,flush=True)
        assert plates==[[2048,1152]]*4,plates
        def viewport(state, w,h):
            page.set_viewport_size({'width':w,'height':h})
            page.mouse.move(0,0)
            page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
            page.screenshot(path=out/f'{state}-{w}x{h}.png',animations='disabled')
            assert not errors,errors
        for w,h in SIZES:
            viewport('loader',w,h)
            check_loader(page,w,h)
        page.evaluate('resumeBoot36()')
        page.locator('#rrMenu').wait_for(state='visible',timeout=180000)
        page.locator('#loader').wait_for(state='hidden',timeout=5000)
        assert page.locator('#loadPct').text_content()=='100%'
        for w,h in SIZES:
            page.locator('#rrMenu').evaluate('e=>{e.scrollTop=0;e.scrollLeft=0}')
            viewport('menu',w,h)
            for key in ('rrRace','rrWatch','rrBack','rrRoom'):
                assert page.locator('#'+key).is_visible(),key
            page.locator('#rrKits').click(timeout=5000)
            assert page.locator('#rrChart').is_visible()
            page.locator('#rrPeople').click(timeout=5000)
            assert page.locator('#rrRoster').is_visible()
            assert not errors,errors
            print(f'{w}x{h} menu and guide tabs passed',flush=True)
        browser.close()


if __name__=='__main__':
    main(sys.argv[1],Path(sys.argv[2] if len(sys.argv)>2 else 'qa36'))
