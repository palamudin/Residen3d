from hashlib import sha256
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

main, direct = [Path(f).resolve() for f in sys.argv[1:]]
by_mode = [('home',main,'d935e31e43f3e4879c2fac508b828882f78e1bf978a600d1a55b04d383cbf8dd'),
           ('roulette',direct,'b533c516d6e036e9eeffbe29f2e5b879c6bacc3caa46b2ab4f528515e7c91d9b')]
for mode,file,digest in by_mode: assert sha256(file.read_bytes()).hexdigest()==digest,(mode,file)
assert main.read_bytes().replace(b"const rrLanding='home';",b"const rrLanding='roulette';",1)==direct.read_bytes()

with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for mode,file,digest in by_mode:
        context=b.new_context(viewport={'width':1050,'height':700},offline=True)
        p=context.new_page()
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.goto(file.as_uri()+'?lite&workers=0',wait_until='domcontentloaded')
        if mode=='home':
            p.locator('#rrEntry').wait_for(state='visible',timeout=110000)
            assert p.locator('#rrMenu').is_hidden()
            p.locator('#rrEntry').click()
        p.locator('#rrRace').wait_for(state='visible',timeout=110000)
        p.locator('#rrRoom').fill('')
        p.locator('#startCam41').select_option('2')
        p.locator('#rrTurn43').select_option('150')
        p.locator('#rrRace').click()
        p.locator('#rrMenu').wait_for(state='hidden',timeout=15000)
        p.locator('#launch').wait_for(state='hidden',timeout=15000)
        assert not errors,errors
        print(mode, 'local race started with Bumper and Quick selected; no uncaught page errors',flush=True)
        p.keyboard.press('Escape')
        p.locator('#rrQuit').wait_for(state='visible',timeout=12000)
        p.locator('#rrQuit').click()
        p.locator('#quick').wait_for(state='visible',timeout=12000)
        assert not errors,errors
        print(mode,'quit returned to Pikes Home',flush=True)
        context.close()
    b.close()
