"""Verify local finish authority, power-ups, AI and cooldown in the shipped JS.

python Tests/end35.py Crash-Roulette.html
Run the real simulation in Chromium with a manually stepped clock, without raster.
"""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright

HOOK = r"""
 window.end34=(()=>{
  const advance=(n=1,cmd={auto:true,throttle:0,steer:0,brake:0})=>{
    for(let i=0;i<n;i++)rr.step(cmd)
  };
  const place=(d,s,x=0,v=12)=>{
    testPlace34(d,s,x);d.c.speed=d.c.longSpeed=d.c.rigid.v[2]=v;
  };
  const pickup=(d,index)=>{
    const item=rr.items[index];place(d,item.s-.32,item.x,7);
    advance();
    if(item.active)throw new Error('Pickup missed '+index);
    return item.value
  };
  const finish=(d)=>{
    place(d,rr.finish-.06);
    advance();
    if(!d.done||!d.result)throw new Error('Missed beam '+d.id);
  };
  const clearFinish=(d)=>place(d,rr.finish+12+d.id*10,0,0);
  const finishBots=()=>{
    for(const bot of rr.drivers.slice(1)){
      if(!bot.done)finish(bot);
      clearFinish(bot);
    }
  };
  const push={auto:true,throttle:1,steer:1,brake:0};
  let spy;
  return {
    start(){advance(361);return rr.drivers.length},
    stop(){rr.stop()},
    bots(){
      const bot=rr.drivers[2],original=bot.kit;
      const value=pickup(bot,12), bank=bot.heldKit,atContact=bot.kit;
      let frames=0;
      while(bot.kit===original && frames<420){advance();frames++}
      return {original,value,bank,atContact,after:bot.kit,held:bot.heldKit,frames}
    },
    local(){
      const d=rr.local;
      const kit=pickup(d,0),road=pickup(d,1);
      finish(d);
      const c=d.c,step=c.step;
      spy={calls:0,gas:0,steer:0,throttle:0,initialSpeed:c.speed};
      c.step=function(h,cmd,...rest){
        spy.calls++;spy.gas=Math.max(spy.gas,Math.abs(cmd.throttle||0));
        spy.steer=Math.max(spy.steer,Math.abs(cmd.steer||0),Math.abs(cmd.wheelAngle||0));
        const result=step.call(this,h,cmd,...rest);
        spy.throttle=Math.max(spy.throttle,Math.abs(c.throttle));
        return result;
      };
      return {kit,road,done:d.done,view:rr.view,result:d.result,count:rr.drivers.filter(d=>d.done).length}
    },
    after(){
      const d=rr.local,c=d.c;
      const queued=d.use||d.useKit||d.recover;
      advance(18,push);
      const state={...spy,queued,warn:rr.warning,road:rr.surface,kit:d.kit,done:d.done,
        speed:c.speed,s:c.s,finish:rr.finish,held:d.held,heldKit:d.heldKit};
      delete c.step;
      return state
    },
    impact(){
      const d=rr.local,other=rr.drivers[1],before=d.c.speed,t=rr.time;
      place(other,d.c.s-5.25,d.c.x,29);
      for(let i=0;i<30&&d.hitTime<t;i++)advance();
      return {before,after:d.c.speed,contact:d.hitTime>=t && d.grudge===other.id && other.grudge===d.id,
        done:d.done,result:d.result,hit:d.c.hitKind}
    },
    runner(){
      const bot=rr.drivers[1];finish(bot);clearFinish(bot);
      const value=pickup(rr.local,1);
      return {value,bank:rr.local.held,view:rr.view,otherDone:bot.done}
    },
    deploy(){
      advance();return {warning:rr.warning,road:rr.surface,mine:rr.author===rr.local.id,done:rr.local.done}
    },
    lastFinish(){
      finishBots();finish(rr.local);
      return {done:rr.drivers.every(d=>d.done),warn:rr.warning,road:rr.surface,remaining:rr.again-rr.time}
    },
    retireAuthor(){
      finish(rr.local);
      const state={warn:rr.warning,lock:rr.lockUntil,stillLive:!rr.again};
      advance(190);
      return {...state,road:rr.surface}
    },
    expire(){
      advance(183);
      const active=rr.surface;
      // Leave one runner active, with no possible rival power-ups.
      // Run past the old eight-second expiry, then through the cooldown.
      finishBots();advance(972);
      const before=rr.surface;
      finish(rr.local);
      return {active,before,road:rr.surface,remaining:rr.again-rr.time}
    },
    cooldown(){
      const round=rr.round,initial=rr.surface,kits=rr.drivers.map(d=>d.kit);
      let changes=0,warnings=0,kitChanges=0,frames=0;
      for(;frames<719;frames++){
        advance(1,push);
        if(rr.surface!==initial)changes++;
        if(rr.warning>=0)warnings++;
        if(rr.drivers.some((d,i)=>d.kit!==kits[i]))kitChanges++;
      }
      const sameRound=rr.round===round;
      advance(2);
      return {frames,changes,warnings,kitChanges,sameRound,reset:rr.round===round+1&&rr.surface===0&&rr.warning<0&&
        rr.drivers.every(d=>!d.done&&d.held<0&&d.heldKit<0&&!d.use&&!d.useKit)}
    }
  };
 })();
"""

def run(pw, file):
    html=Path(file).read_text(encoding='utf-8')
    for before, after in [
        (" const assets={};",HOOK+" const assets={};"),
        (" function place(d,s,x){"," window.testPlace34=place; function place(d,s,x){"),
        ("  frame(performance.now());\n  if(rrLaunch.page","  if(rrLaunch.page"),
    ]:
        assert html.count(before)==1,before
        html=html.replace(before,after)
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),headless=True,args=["--disable-dev-shm-usage"])
    errors=[]
    page=browser.new_page()
    page.on("pageerror",lambda exc: errors.append(str(exc)))
    page.route("**/*",lambda route:route.fulfill(content_type="text/html; charset=utf-8",body=html)
               if route.request.url.startswith("http://127.0.0.1/") else route.abort())
    page.goto("http://127.0.0.1/race.html?lite&workers=0",wait_until="domcontentloaded")
    page.locator("#rrMenu").wait_for(state="visible",timeout=180000)
    def call(fn):
        result=page.evaluate(f"end34.{fn}()")
        print(fn,result,flush=True)
        assert not errors,errors
        return result
    failures=[]
    def check(test,name):
        if not test: failures.append(name)
    def start():
        page.locator("#rrRace").click()
        assert call("start")==7
    try:
        start()
        b=call("bots")
        check(b['bank']==b['value']==0 and b['atContact']==b['original']!=0,'bot banks on contact')
        check(b['after']==0 and b['held']==-1 and b['frames']==55,'bot uses banked tarmac kit')
        call("stop")
        start()
        a=call("local")
        check(a['done'] and a['view'] and a['count']==1 and a['kit']==5 and a['road']==1,'cross and switch view')
        for key in ['q','e','r','b']:page.keyboard.press(key)
        z=call("after")
        check(z['calls']==18 and z['gas']==z['throttle']==0 and z['steer']<1e-6,'driver has no control')
        check(z['held']==z['heldKit']==-1,'finished car loses both slots')
        check(not z['queued'] and z['warn']<0 and z['road']==z['kit']==0,'no post-finish activation')
        check(z['done'] and z['s']>z['finish']+1 and z['speed']>2,'finished driver keeps momentum')
        i=call("impact")
        check(i['done'] and i['contact'] and i['result']==a['result'] and i['after']>i['before']+1,'post-finish collision transfers momentum')
        call("stop")
        for end in ['lastFinish','retireAuthor','expire']:
            start()
            b=call("runner")
            check(b['otherDone'] and b['bank']==b['value']==1 and not b['view'],'runner can collect after another finishes')
            page.keyboard.press('q')
            b=call("deploy")
            check(b['warning']==-1 and b['road']==1 and b['mine'] and not b['done'],'runner can deploy Q')
            b=call(end)
            if end=='retireAuthor':
                check(b['stillLive'] and b['warn']==-1 and b['lock']==0 and b['road']==1,'retiring driver cannot undo deployed road')
                call("stop")
                continue
            check(abs(b['remaining']-6)<1e-6,'six-second cooldown')
            if end=='lastFinish':
                check(b['done'] and b['warn']<0 and b['road']==1,'last finish preserves deployed road')
            else:
                check(b['active']==b['before']==b['road']==1,'active gravel held')
            for key in ['q','e','r','b']:page.keyboard.press(key)
            b=call("cooldown")
            check(b['changes']==b['warnings']==b['kitChanges']==0 and b['sameRound'] and b['reset'],end+' cooldown and fresh grid')
            call("stop")
        assert not failures,failures
        print("PASS Finish controls, bot banking, contacts, running driver, instant activation and persistent road.")
    finally:
        browser.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw,sys.argv[1])
