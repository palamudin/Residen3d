"""Check the exact standalones in offline Chromium Lite (physics/UI, not graphics)."""
import argparse, os
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('base',type=Path);p.add_argument('main',type=Path);p.add_argument('roulette',type=Path)
args=p.parse_args()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 def open_page(path,query):
    c=b.new_context(viewport={'width':970,'height':630},offline=True)
    page=c.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto(path.resolve().as_uri()+query,wait_until='domcontentloaded')
    page.wait_for_function('document.querySelector("#loader").hidden',timeout=90000)
    return c,page,errs
 state=[]
 for f in [args.base,args.main]:
  ctx,page,errors=open_page(f,'?free&weather=Dry&s=540&lite&workers=0&surfaceProbe&box=rally')
  bench=page.evaluate('''() => {
    const out={boxes:[],turn:[]};
    for(let e=0;e<Car.engines.length;e++)for(let b=0;b<Car.boxes.length;b++){
      const c=new Car();c.engine=e;c.box=b;
      const box=c.driveBox;
      out.boxes.push({e,b,speeds:box.ceiling.map(x=>x*c.redlineScale*3.6),
                        ratio:box.shaftRatio,braking:box.overrunGain,reverse:box.reverseGain,shift:box.shift,
                        up:box.up,down:box.down});
      for(const g of [5,6])if(b===3){
        c.gear=g;c.kit={radius:.366};c.longSpeed=c.speed=.77*box.ceiling[g]*c.redlineScale*.366/.338;
        c.rpm=c.motorSpec.limit*.77;
        c.gears(1/120,{auto:false,throttle:1});
        if(Math.abs(c.rpm/c.motorSpec.limit-.77)>1e-10||c.limiter||!c.top)throw Error("upper gear RPM mismatch")
      }
    }
    for(const gear of [3,4]){
      const car=new Car();car.reset(540);car.engine=3;car.box=3;car.gear=gear;car.speed=31;car.settle(false);
      for(let tick=0;tick<360;tick++){
        car.step(1/120,{auto:false,throttle:tick<150?.66:.25,steer:tick<160?.1:-.16,handbrake:tick>=160&&tick<190},road,false);
        out.turn.push([car.s,car.x,car.speed,car.steer,car.yaw,car.rpm,car.driveN,car.engineN,car.damage,car.wheels.map(w=>w.spin)])
      }
    }
    out.ui=Array.from(document.querySelector('#boxSpeeds').children,x=>Number(x.lastChild.textContent));
    return out;
  }''')
  assert not errors,errors
  state.append(bench);ctx.close()
 old,new=state
 assert old['turn']==new['turn']
 for lhs,rhs in zip(old['boxes'],new['boxes']):
    if lhs['b']!=3 or lhs['e']==0:
        assert lhs==rhs
        continue
    for key in ('speeds','ratio','braking'):
        assert lhs[key][:5]==rhs[key][:5]
    for key in ('reverse','shift','up','down'):
        assert lhs[key]==rhs[key]
    assert 0<rhs['speeds'][4]<rhs['speeds'][5]<rhs['speeds'][6]
    assert rhs['speeds'][6]>lhs['speeds'][6]
 assert new['ui'][-2:]==[184,232],new['ui']
 print('28 engine/box combinations; stock City/Sport/Race, base I4 and Rally 1–4 exact; 720 road-corner ticks identical; matched upper-gear RPM and displayed ratios.')
 ctx,page,errors=open_page(args.roulette,'?lite&workers=0')
 page.locator('#rrRace').wait_for(state='visible',timeout=90000)
 page.locator('#rrRace').click()
 page.locator('#rrLive').wait_for(state='visible',timeout=90000)
 assert not errors, errors
 print('Crash Roulette exact standalone: Race opens the live grid.')
 ctx.close()
 b.close()
