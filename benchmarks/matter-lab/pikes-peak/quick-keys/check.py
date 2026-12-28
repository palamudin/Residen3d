"""Exercise the two exact standalone artifacts via their real DOM entry points."""
import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright

def state(p):
    return p.evaluate("""() => [document.querySelector('#weatherMode').selectedIndex,
      document.querySelector('#surface').getAttribute('aria-pressed')==='true']""")

with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for index,arg in enumerate(sys.argv[1:]):
  ctx=b.new_context(viewport={'width':970,'height':630},offline=True)
  p=ctx.new_page();errors=[];p.on('pageerror',lambda err:errors.append(str(err)))
  p.goto(Path(arg).resolve().as_uri()+('?roulette&lite&workers=0' if not index else '?lite&workers=0'),wait_until='domcontentloaded')
  p.wait_for_function('document.querySelector("#loader").hidden',timeout=90000)
  p.locator('#rrRace').click()
  p.locator('#rrLive').wait_for(state='visible',timeout=90000)
  assert state(p)==[0,False]
  p.keyboard.press('q');assert state(p)==[1,False]
  p.keyboard.press('ControlLeft');assert state(p)==[1,True]
  p.keyboard.press('q');assert state(p)==[2,True]
  p.keyboard.press('ControlRight');assert state(p)==[2,False]
  p.keyboard.press('e')
  p.wait_for_function("document.querySelector('#rrMatch').textContent.includes('4.4 V8 Turbo')")
  p.keyboard.down('e');p.keyboard.down('e');p.keyboard.up('e')
  p.wait_for_function("document.querySelector('#rrMatch').textContent.includes('6.2 V8 Supercharged')")
  assert state(p)==[2,False]
  assert p.locator('#rrPower').get_attribute('aria-keyshortcuts')=='B'
  assert p.locator('#rrKit34').get_attribute('aria-keyshortcuts')=='K'
  p.keyboard.press('Escape');p.locator('#rrPause').wait_for(state='visible')
  p.keyboard.press('q');p.keyboard.press('ControlLeft');p.keyboard.press('e');assert state(p)==[2,False]
  p.keyboard.press('Escape');p.locator('#rrLive').wait_for(state='visible')
  p.wait_for_function("document.querySelector('#rrMatch').textContent.includes('6.2 V8 Supercharged')")
  p.keyboard.press('q');assert state(p)==[3,False]
  assert not errors,errors
  print(Path(arg).name,'Q, both Controls, E, held-key and pause gating verified.',flush=True)
  ctx.close()
 b.close()
