from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
main,direct=[Path(p).resolve().as_uri()+'?lite&workers=0' for p in sys.argv[1:]]
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for uri,from_main in [(main,True),(direct,False)]:
        c=b.new_context(viewport={'width':1180,'height':760},offline=True)
        p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(uri,wait_until='domcontentloaded')
        if from_main:
            p.locator('#quick').wait_for(state='visible',timeout=110000)
            p.locator('#quick').click()
            p.keyboard.press('Escape');p.locator('#tabSetup').click()
            p.locator('#keyRamp40').wait_for(state='visible')
            assert p.locator('#keyRamp40').input_value()=='90'
            assert p.locator('#keyRateValue').inner_text()=='90%'
            p.locator('#keyRamp40').press('ArrowLeft')
            assert p.locator('#keyRateValue').inner_text()=='89%'
            p.reload(wait_until='domcontentloaded')
            p.locator('#rrEntry').wait_for(state='visible',timeout=110000)
            p.locator('#rrEntry').click()
        p.locator('#rrRace').wait_for(state='visible',timeout=110000)
        sl=p.locator('#rrTurn43')
        assert sl.input_value()==('89' if from_main else '90')
        sl.press('ArrowRight')
        expected='90' if from_main else '91'
        assert p.locator('#rrRateValue').inner_text()==expected+'%'
        assert p.locator('#keyRamp40').input_value()==expected
        assert p.evaluate("localStorage.getItem('peak-key-rate')")==expected
        p.locator('#rrRoom').fill('')
        p.locator('#startCam41').select_option('2')
        p.locator('#rrRace').click()
        p.locator('#rrMenu').wait_for(state='hidden')
        p.locator('#launch').wait_for(state='hidden')
        p.keyboard.press('Escape');p.locator('#rrQuit').click()
        p.locator('#rrEntry').click()
        assert sl.input_value()==expected
        assert not errors,errors
        print(('main' if from_main else 'direct')+': slider, output, storage, synchronized setup and local race passed',flush=True)
        c.close()
    b.close()
