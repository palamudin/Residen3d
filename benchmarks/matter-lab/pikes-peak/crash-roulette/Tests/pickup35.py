"""Chromium check of actual inventory events and synthesized audio on the master bus."""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright

HOOK=r"""
 window.testSfx35=()=>{
  const ctx=motor.ctx, cues=motor.cues35, played=[],wired=new Set(),local=rr.local;
  const create=ctx.createBufferSource.bind(ctx);
  ctx.createBufferSource=()=>{
   const node=create(),start=node.start.bind(node),connect=node.connect.bind(node);
   node.connect=out=>{if(out===motor.master)wired.add(node);return connect(out)};
   node.start=(...args)=>{
    const id=cues.indexOf(node.buffer);
    if(id>=0)played.push([id,wired.has(node)]);
    start(...args)
   };
   return node
  };
  const step=()=>rr.step({auto:true,throttle:0,brake:0,steer:0});
  for(let i=0;i<361;i++)step();
  const take=(i,d=local)=>{
   const o=rr.items[i];testPlace35(d,o.s-.32,o.x);
   d.c.speed=d.c.longSpeed=d.c.rigid.v[2]=7;
   step();return !o.active
  };
  const events=[take(0),take(1),take(2),take(3),take(4,rr.drivers[2]),take(5,rr.drivers[2])];
  const banked=played.slice();testPlace35(local,rr.start+42,0);
  rr.action("KeyE");rr.action("KeyQ");step();
  const spent=[local.heldKit,local.held];
  rr.action("KeyM");events.push(take(6),take(7));rr.action("KeyM");
  rr.action("Escape");rr.pickup35(true);rr.pickup35(false);rr.action("Escape");
  const [a,b]=cues.map(x=>x.getChannelData(0));
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  return {events,banked,played,spent,
   clips:[a,b].map(v=>[v.length,Math.max(...v.map(Math.abs)),Math.sqrt(dot(v,v)/v.length)]),
   similarity:dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b))}
 }
"""

def run(pw, path):
    html=Path(path).read_text(encoding="utf8")
    for before,after in [
        (" const assets={};",HOOK+" const assets={};"),
        (" function place(d,s,x){"," window.testPlace35=place; function place(d,s,x){"),
        ("  frame(performance.now());\n  if(rrLaunch.page","  if(rrLaunch.page"),
    ]:
        assert html.count(before)==1,before
        html=html.replace(before,after)
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),headless=True,args=["--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":1200,"height":710})
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.route("**/*",lambda r:r.fulfill(content_type="text/html; charset=utf-8",body=html)
               if r.request.url.startswith("http://127.0.0.1/") else r.abort())
    page.goto("http://127.0.0.1/race.html?lite&workers=0",wait_until="domcontentloaded")
    page.locator("#rrMenu").wait_for(state="visible",timeout=180000)
    page.locator("#rrRace").click()
    page.wait_for_timeout(500)
    got=page.evaluate("testSfx35()")
    print(got,flush=True)
    assert not errors,errors
    assert got['events']==[True,True,False,False,True,True,True,True]
    assert got['banked']==got['played']==[[1,True],[0,True]]
    assert got['spent']==[-1,-1]
    assert abs(got['similarity'])<.1
    for samples,peak,rms in got['clips']:
        assert samples==6000 and 0<peak<1 and .08<rms<.25
    print('PASS two different local pickup sounds. No duplicate, bot, activation, muted or paused cues.')
    browser.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw,sys.argv[1])
