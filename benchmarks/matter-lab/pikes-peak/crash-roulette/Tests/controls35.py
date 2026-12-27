"""Browser regression for Crash Roulette. Step actual local races in deterministic 120 Hz ticks."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HOOK = """
 window.driveTest34 = {
  advance(n=0){
   const d=rr.local;
   for(let i=0;i<n;i++)rr.step({auto:true,steer:0,throttle:0,brake:0});
   rr.paint();
   return {tick:rr.tick,bank:d.heldKit,load:d.held,kit:d.kit,warn:rr.warning,
     road:rr.surface,here:d.surface22,wave:(rr.wave22?.start??-1)*120,prev:(rr.wave22?.prev?.start??-1)*120,
     tyres:d.c.wheels.map(w=>w.waveKey22),
     far:rr.drivers[6].surface22,peeling:d.c.vinyl?.at===rr.time,top:high33(),use:d.use,useKit:d.useKit,
     roadButton:!$('rrPower').disabled,carButton:!$('rrKit34').disabled};
  },
  pickup(i){
   const o=rr.items[i], d=rr.local;
   testPlace34(d,o.s-.32,o.x);
   d.c.speed=d.c.longSpeed=d.c.rigid.v[2]=7;
   let a;
   for(let n=0;n<8;n++){
    a=this.advance(1);if(!o.active)break;
   }
   const c=d.c;
   return {...a,s:c.s,x:c.x,from:d.before,crash:c.crashing,wrecked:c.wrecked,off:c.off,ground:c.grounded,active:o.active,value:o.value};
  },
  poses(){
   let poses=[],a=road(rr.start).p,b=road(rr.start+58).p;
   const norm = Math.hypot(b[0]-a[0],b[2]-a[2]);
   for(let i=0;i<75;i++){
    const s=rr.start+(rr.finish-rr.start)*i/74;
    const c={s,x:Math.cos(i)*1.5,yaw:Math.sin(i)*3,off:false,lift:0};
    let shot=overhead33(c,.016);
    const r=shot.right, to=road(s+4).p, p=road(s).p;
    poses.push({r,down:-shot.aim[1],eye:shot.eye,
     side:(r[0]*(b[0]-a[0])+r[2]*(b[2]-a[2]))/norm,
     tangent:Math.atan2(to[2]-p[2],to[0]-p[0])})
   }
   return poses
  }
 }
"""

def run(pw, file):
    html=Path(file).read_text()
    for before,after in [
        (" const assets={};",HOOK+" const assets={};"),
        (" function place(d,s,x){"," window.testPlace34=place; function place(d,s,x){"),
        ("  frame(performance.now());\n  if(rrLaunch.page","  if(rrLaunch.page"),
    ]:
        assert html.count(before)==1,before
        html=html.replace(before,after)
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),headless=True,args=["--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":1200,"height":710})
    errors=[]
    page.on("pageerror",lambda exc: errors.append(str(exc)))
    page.route("**/*",lambda route:route.fulfill(content_type="text/html; charset=utf-8",body=html)
               if route.request.url.startswith("http://127.0.0.1/") else route.abort())
    page.goto("http://127.0.0.1/race.html?lite&workers=0",wait_until="domcontentloaded")
    page.locator("#rrMenu").wait_for(state="visible",timeout=180000)
    def check(expr="advance()",**expected):
        state=page.evaluate("driveTest34."+expr)
        print(expr,state,flush=True)
        assert not errors, errors
        for k,v in expected.items(): assert state.get(k)==v,(k,v,state)
        return state
    def start():
        page.locator("#rrRace").click()
        check("advance(361)",top=True,tick=1,bank=-1,kit=0,load=-1,warn=-1,road=0,roadButton=False,carButton=False)
    def leave():
        page.keyboard.press("Escape")
        page.locator("#rrQuit").click()
    try:
        start()
        for k in "qe":
            page.keyboard.press(k)
            check(use=False,useKit=False,kit=0,warn=-1)
        poses=page.evaluate("driveTest34.poses()")
        assert all(p['r']==poses[0]['r'] and p['down']>.98 and p['side']>.94 for p in poses),poses[:2]
        assert len(set(tuple(p['eye']) for p in poses))==75
        assert max(p['tangent'] for p in poses)-min(p['tangent'] for p in poses)>.8
        for k,top in [('t',False),('t',True),('c',False),('t',True)]:
            page.keyboard.press(k)
            check(top=top)
        assert page.evaluate("driveTest34.poses()[0].r")==poses[0]['r']
        check("pickup(0)",bank=5,load=-1,active=False,kit=0,carButton=True)
        check("pickup(1)",bank=5,load=1,active=False,kit=0,roadButton=True,carButton=True)
        check("pickup(2)",active=True,bank=5,kit=0)
        check("advance(10)",bank=5,load=1,kit=0)
        page.keyboard.press("q")
        check("advance(1)",bank=5,load=-1,kit=0,warn=-1,road=1,here=1,far=0,carButton=True,roadButton=False)
        page.keyboard.press("e")
        check("advance(1)",bank=-1,load=-1,kit=5,warn=-1,road=1,here=1,far=0,carButton=False,peeling=True)
        first=check(tyres=[1]*4)["wave"]
        assert abs(first-check()["tick"]+1)<1e-6
        # A second road must be live next tick, even while the first is travelling.
        second=check("pickup(5)",active=False,roadButton=True,value=5)
        page.keyboard.press("q")
        b=check("advance(1)",load=-1,road=second['value'],here=second['value'],prev=first,warn=-1,far=0)
        assert abs(b['wave']-b['tick'])<1e-6
        check(tyres=[12]*4)
        check("advance(265)",far=1)
        check("advance(75)",far=second['value'])
        leave()
        start()
        check("pickup(1)",load=1)
        page.keyboard.press("b")
        check("advance(1)",load=-1,warn=-1,road=1,here=1)
        leave()
        start()
        check("pickup(1)",load=1)
        check("pickup(0)",bank=5,kit=0)
        page.keyboard.press("q")
        page.keyboard.press("e")
        check("advance(1)",bank=-1,load=-1,road=1,here=1,kit=5,peeling=True,warn=-1)
        leave()
        start()
        check("pickup(1)",load=1)
        check("pickup(0)",bank=5,kit=0)
        page.locator("#rrKit34").click(timeout=3500)
        check("advance(1)",bank=-1,kit=5,load=1)
        page.locator("#rrPower").click(timeout=3500)
        check("advance(1)",load=-1,warn=-1,road=1,here=1)
        leave()
        assert not errors,errors
        print("PASS 75 fixed side poses, T/C, empty and full slots, Q/E/B, instant Q/E and consecutive travelling fronts, HUD controls, restart")
    finally:
        browser.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw,sys.argv[1])
