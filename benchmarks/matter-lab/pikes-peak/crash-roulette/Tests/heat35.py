"""Run seven live arcade bots in Chromium, skipping presentation."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path(sys.argv[1]).read_text()
s=s.replace('  frame(performance.now());\n  if(rrLaunch.page','  if(rrLaunch.page').replace(' const assets={};',''' window.grid35=()=>{
   const drivers=rr.drivers;
   let cars=0,roads=0,banked=0,events=0,prev=-1;
   for(let i=0;i<15400;i++){
     const old=drivers.map(d=>[d.held,d.heldKit,d.kit,d.done]);
     const w=rr.wave22;
     rr.step({auto:true,steer:0,throttle:0,brake:0});
     if(rr.wave22&&w!==rr.wave22){
       const [road,,,done]=old[rr.author-1];
       if(done||road!==rr.surface)throw new Error("Unbanked surface");
       roads++
     }
     for(let j=0;j<drivers.length;j++){
      const d=drivers[j],[road,kit,car,done]=old[j];
      if(kit<0&&d.heldKit>=0||road<0&&d.held>=0)banked++;
      if(d.kit!==car){
       if(done||kit!==d.kit)throw new Error("Unbanked kit");
       cars++
      }
      if(!Number.isFinite(d.c.s+d.c.speed+d.c.yaw))throw new Error("Unstable driver");
      if(d.done&&(d.heldKit>=0||d.held>=0||d.c.throttle))throw new Error("Post-finish input");
     }
     if(rr.event?.kind==='hit'&&rr.event.time!==prev){prev=rr.event.time;events++}
     if(rr.again)break;
   }
   return {time:rr.time,again:rr.again,drivers:drivers.map(d=>[d.id,+d.result.toFixed(2),Math.round(d.c.s)]),cars,roads,banked,events}
  };const assets={};''')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=['--disable-dev-shm-usage'])
 p=b.new_page()
 p.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=s) if r.request.resource_type=='document' else r.abort())
 p.goto('http://127.0.0.1/demo.html?lite&workers=0')
 p.locator('#rrWatch').click(timeout=180000)
 out=p.evaluate('grid35()')
 print(out)
 assert out['again'] and out['banked'] and out['roads'] and out['cars']
 print('PASS seven-driver live heat, pickups and finish')
 b.close()
