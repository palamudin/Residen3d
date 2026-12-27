"""Run against a trusted standalone. Requires Playwright and Chromium."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

src=Path(sys.argv[1]).read_text()
# Use deterministic simulation and HUD steps while exercising actual input.
hook="""window.seatProbe=()=>{
   const c=rr.local.c;
   const view=rig(c,cam,gravel,rr.time);
   rr.show(performance.now(),0);rr.paint();
   return {mode:cam.mode,high:high33(),vals:[...jog37,cam.fov],eye:view.eye,aim:view.aim,pause:rr.getPause()}
 };
 window.runSeatGrid=()=>{for(let i=0;i<361;i++)rr.step({auto:true,steer:0,throttle:0,brake:0})};"""
a='  frame(performance.now());\n  if(rrLaunch.page'
assert src.count(a)==1
src=src.replace(a,hook+'\n  if(rrLaunch.page')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=['--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1200,'height':690})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=src) if r.request.url.startswith('http://127.0.0.1/') else r.abort())
    loc=page.locator
    def state():
        v=page.evaluate('seatProbe()')
        assert not errors, errors
        return v
    def key(k):
        page.keyboard.press(k)
        return state()
    def begin():
        page.goto('http://127.0.0.1/race.html?lite&workers=0',wait_until='domcontentloaded')
        loc('#rrRace').click(timeout=120000)
        page.evaluate('runSeatGrid()')
        assert state()['high']
    begin()
    panel=loc('#trim37')
    original=key('j')
    assert panel.is_visible() and original['mode']==7 and not original['high']
    assert original['vals']==[0,0,0,0],original
    if len(sys.argv)>2:
        page.screenshot(path=sys.argv[2])
    from math import dist
    p=original['eye']
    for i,k in enumerate(['Forward','Right','Up','Wide']):
        panel.get_by_role('button',name=k,exact=True).click()
        now=state()
        assert now['vals'][i]==(55 if i==3 else 1),now
        assert abs(dist(p,now['eye'])-(0 if i==3 else .01))<1.e-8
        p=now['eye']
    assert now['vals']==[1,1,1,55]
    slider=loc('#trim37 input').first
    slider.hover()
    page.mouse.wheel(0,-90)
    page.wait_for_function('seatProbe().vals[0]===2')
    slider.focus()
    key('ArrowRight')
    assert state()['vals']==[3,1,1,55]
    assert not key('Escape')['pause'] and not panel.is_visible()
    key('z')
    page.wait_for_function('()=>{seatProbe();return document.querySelector("#jog37").hidden}')
    assert state()['mode']!=7
    assert key('z')['mode']==7
    page.wait_for_function('()=>{seatProbe();return !document.querySelector("#jog37").hidden}')
    loc('#tab37').click()
    assert panel.is_visible()
    assert not key('j')['pause']
    assert key('Escape')['pause']
    key('Escape')
    begin()
    assert key('j')['vals']==[3,1,1,55]
    for W,H in ((390,780),(720,360),(1366,768)):
        page.set_viewport_size({'width':W,'height':H})
        r=panel.bounding_box()
        assert r['x']>=0 and r['y']>=0 and r['x']+r['width']<=W and r['y']+r['height']<=H
        assert panel.evaluate('p=>p.scrollWidth<=p.clientWidth')
    loc('#reset37').click()
    assert state()==original,(original,state())
    loc('#close37').click()
    assert not panel.is_visible()
    print('PASS seat cm, lens independence, keyboard, scroll, view switch, pause, reload, bounds and reset')
    b.close()
