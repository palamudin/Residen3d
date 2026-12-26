from pathlib import Path as P
from playwright.sync_api import sync_playwright
import sys
root=P(__file__).resolve().parent
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path=(sys.argv[2] if len(sys.argv)>2 else root/'chromium'),args=['--disable-dev-shm-usage'])
 html=P(sys.argv[1]).read_text().split('<script>')[0]
 page=b.new_page()
 page.set_content(html)
 for w,h in ((1440,900),(768,1024),(390,825),(320,600),(844,390)):
  page.set_viewport_size(dict(width=w,height=h))
  result=page.evaluate('''()=>{
    const p=document.querySelector('#controls')
    p.hidden=false
    const sizing=['#foamInspect','#foamView','#wave','#bayWater'].map(sel=>{
      const e=document.querySelector(sel)
      return [sel,e.clientWidth,e.scrollWidth,e.getBoundingClientRect().right<=innerWidth+1]
    })
    return [p.clientWidth,p.scrollWidth,sizing]
  }''')
  print(w,h,result)
  assert result[0]+1>=result[1] and all(v>0 and v+1>=s and ok for _,v,s,ok in result[2])
 b.close()
