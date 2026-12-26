"""Exercise a trusted local Arcade HTML with Playwright Chromium and real Web Audio.

python scene34.py Crash-Roulette.html
Set CHROMIUM for a local Chromium executable, or install Playwright's Chromium.
The default skips only the expensive raster call. Use --draw for the Lite renderer.
The RMS probes sample the pack bus (summed rival outputs in R33) and master
gain output before the final limiter. They do not measure audio-thread CPU time.
"""
import argparse
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout

HOOK = r"""
 const observed34 = new WeakMap();
 let packTap34;
 function rms34(source){
  if (!source) return 0;
  let tap = observed34.get(source);
  if (!tap) {
   const a=motor.ctx.createAnalyser();
   a.fftSize=2048;
   source.connect(a);
   tap={a, x:new Float32Array(a.fftSize)};
   observed34.set(source,tap);
  }
  tap.a.getFloatTimeDomainData(tap.x);
  let sum=0;
  for(const v of tap.x)sum+=v*v;
  return Math.sqrt(sum/tap.x.length)
 }
 window.sampleAudio34=()=>{
  const voices=Array.from(motor.rrVoices||[]);
  if(!motor.pack34&&voices.length){
   packTap34??=motor.ctx.createGain();
   for(const [,v] of voices)v.pan.connect(packTap34);
  }
  return {
   mix:motor.mix34,packGain:motor.pack34?.gain.value,
   backend:motor.backend,ctx:motor.ctx?.state||'none',muted,paused,
   watching:rr.active&&rr.view,top:high33(),active:rr.active,
   focus:rr.active?rr.focus?.netId:null,tick:rr.tick,scale:cam.scale,
   voices:voices.map(([id,v])=>[id,v.engine,+v.gain.gain.value.toFixed(4),+v.pan.pan.value.toFixed(3)]),
   masterGain:motor.master?.gain?.value,master:rms34(motor.master),pack:rms34(motor.pack34||packTap34)
  }
 }
"""

def run(pw, args):
    html=args.page.read_text(encoding="utf-8")
    marker=" const assets={};"
    assert html.count(marker)==1
    html=html.replace(marker,HOOK+marker)
    if not args.draw:
        render="try{stats=renderer.render(context?.getCurrentTexture()"
        assert html.count(render)==1
        html=html.replace(render,"try{if(false)stats=renderer.render(context?.getCurrentTexture()")
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), headless=True,
        args=["--autoplay-policy=user-gesture-required","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":960,"height":610})
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*",lambda r:r.fulfill(content_type="text/html; charset=utf-8",body=html)
               if r.request.url.startswith("http://127.0.0.1/") else r.abort())
    page.goto("http://127.0.0.1/race.html?lite&workers=0",wait_until="domcontentloaded")
    page.locator("#rrMenu").wait_for(state="visible",timeout=180000)

    def wait(expr):
        page.wait_for_function("()=>{const s=sampleAudio34();return "+expr+"}", timeout=16000)
    def check(label, playing=True, mix=None):
        page.wait_for_timeout(240)
        state=page.evaluate("""async () => {
          let pack=0,master=0,s;
          for(let i=0;i<5;i++){
            await new Promise(done=>setTimeout(done,26));
            s=sampleAudio34();
            pack+=s.pack**2;master+=s.master**2;
          }
          return {...s,pack:Math.sqrt(pack/5),master:Math.sqrt(master/5)}
        }""")
        print(label,json.dumps(state),flush=True)
        assert not errors,errors
        if mix is not None:
            assert state["mix"]==mix and state["ctx"]=="running" and not state["muted"]
            if mix: assert abs(state["packGain"]-[0,.53,1,1.39][mix])<.01
            if mix==0:
                assert not state["voices"] and state["master"]>1e-5 and state["pack"]<1e-4
                return state
        if playing:
            assert state["ctx"]=="running" and state["masterGain"]>0 and state["master"]>1e-5
            voices=state["voices"]
            assert len(voices)>=2 and state["pack"]>1e-5
            ids={v[0] for v in voices}
            assert ids<=set(range(1,8)) and len(ids)==len(voices) and state["focus"] not in ids
            assert sum(v[2]>0 for v in voices)>=2
            assert all(-1<=v[3]<=1 for v in voices)
        else:
            assert state["masterGain"]<1e-4 and state["master"]<1e-4
            if "mix" in state:
                assert not state["voices"] and state["pack"]<1e-4
        return state
    def start(watch):
        page.locator("#rrWatch" if watch else "#rrRace").click()
        try:
            page.wait_for_function("sampleAudio34().ctx==='running'",timeout=1600)
        except PlaywrightTimeout:
            # Direct playback can still require an explicit browser gesture.
            if page.evaluate("sampleAudio34().ctx")!="running":
                page.keyboard.press("m")
        wait("s.active && s.ctx==='running' && s.voices.length>=2 && s.pack>1e-5 && s.master>1e-5")
        data=check("watch" if watch else "race")
        assert data["watching"]==watch and data["top"]!=watch
        if not watch and data["tick"]<0:
            assert len(data["voices"])==6
            assert len({v[1] for v in data["voices"]})>=3
    def leave():
        page.keyboard.press("Escape")
        page.locator("#rrQuit").click()
        wait("!s.active && !s.voices.length")
        page.locator("#rrMenu").wait_for(state="visible")
        assert not page.locator("#launch").is_visible()
    try:
        start(False)
        has_mix=page.locator("#mix34").count()>0
        if has_mix:
            assert page.locator("#mix34").input_value()=="2"
            page.keyboard.press("n")
            check("solo engine",mix=0)
            page.keyboard.press("n")
            check("rejoined grid",mix=2)
        page.keyboard.down("ArrowUp")
        wait("s.tick>24")
        check("powered")
        page.keyboard.up("ArrowUp")
        page.keyboard.press("m")
        wait("s.muted")
        check("muted",False)
        page.keyboard.press("m")
        wait("!s.muted&&s.master>1e-5")
        check("unmuted")
        page.keyboard.press("Escape")
        wait("s.paused")
        check("paused",False)
        page.locator("#gfxPause33").click()
        page.locator("#quality").select_option("83")
        wait("s.scale===83")
        if has_mix:
            page.locator("#mix34").select_option("1")
            wait("s.mix===1")
        page.keyboard.press("Escape")
        page.locator("#rrResume").click()
        wait("!s.paused&&s.master>1e-5")
        check("resumed",mix=1 if has_mix else None)
        leave()
        if has_mix:
            page.locator("#rrBack").click()
            assert page.locator("#mix34").input_value()=="1"
            page.locator("#mix34").select_option("3")
            page.keyboard.press("Escape")
        start(True)
        if has_mix:
            check("watch loud",mix=3)
            page.keyboard.press("n")
            check("watch solo",mix=0)
            page.keyboard.press("n")
            check("watch restored",mix=3)
        page.keyboard.press("2")
        first=page.evaluate("sampleAudio34().focus")
        page.keyboard.press("]")
        wait(f"s.focus!=={first} && !s.voices.some(v=>v[0]===s.focus)")
        check("new subject")
        leave()
        assert not errors,errors
        print("PASS")
    finally:
        browser.close()

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("page",type=Path)
    ap.add_argument("--draw",action="store_true")
    with sync_playwright() as playwright:
        run(playwright,ap.parse_args())
