"""Patch Sport 02-derived standalones: scoped Roulette inputs and Quick Drive car roster."""
from pathlib import Path
import sys

def patch(s):
    def swap(before, after):
        nonlocal s
        assert s.count(before) == 1, (before[:130], s.count(before))
        s = s.replace(before, after)
    swap('   <button id="quick"><span>Quick Drive</span></button>', '''   <div class="quickCarRow"><button id="quick"><span>Quick Drive</span></button>
    <button id="quickCar" type="button" title="Cycle Quick Drive cars" aria-label="Quick Drive car: Default. Activate to cycle."><span>Default</span></button>
   </div>''')
    swap('#launchList #rrEntry span{color:#ff754a}', '''.quickCarRow{display:flex;align-items:center;gap:clamp(4px,1vw,18px);flex-wrap:wrap}
#launchList #quickCar{font:600 clamp(11px,1.1vw,20px)/1.12 Bar,sans-serif;letter-spacing:.05em;min-height:28px;padding:.34em .43em;color:#ffc397;white-space:nowrap}
#launchList #quickCar:before{display:none}
#launchList #quickCar:focus-visible{outline:1px solid #ffc397;outline-offset:2px}
#launchList #quickCar span:after{display:none}
#launchList #quickCar span:before{content:"↻ ";color:#ff754a}
@media(max-width:760px){.quickCarRow{gap:0;flex-direction:column;align-items:flex-start}}
#launchList #rrEntry span{color:#ff754a}''')
    swap('     <div id="handling"><h2 class="kicker">Steering assist', '''     <div id="handling"><p id="quickCarSetupRow" hidden><button type="button" id="quickCarSetup" title="Cycle and fit the next Quick Drive car">Quick Drive car: Default</button></p><h2 class="kicker">Steering assist''')
    swap('id="rrKeys04">Q cycles surface conditions. E cycles engines. Ctrl switches gravel/tarmac. B deploys a road pickup. K fits a car kit.', 'id="rrKeys04">Q / B deploys a stored road pickup. E / K fits a stored car kit.')
    swap('aria-keyshortcuts="E"></button><span id="rrNext">','aria-keyshortcuts="E K"></button><span id="rrNext">')
    swap("  $('rrPower').setAttribute('aria-keyshortcuts',net?'Q B':'B');\n  $('rrKit34').setAttribute('aria-keyshortcuts',net?'E K':'K');\n",'')
    swap('''  label('rrKeys04',net?'Q / B deploys a road pickup. E / K fits a car kit.':
   'Q cycles surface conditions. E cycles engines. Ctrl switches gravel/tarmac. B deploys a road pickup. K fits a car kit.');\n''','')
    lo=s.index(' function quickKey04(k){')
    hi=s.index(' function action(k){',lo)
    s=s[:lo]+s[hi:]
    swap('''  }else if(quickKey04(k)){return
  }else if(k==='KeyQ'||k==='KeyB'){
   if(r.local.held>=0)r.local.use=true
  }else if(k==='KeyE'||k==='KeyK'){
   if(r.local.heldKit>=0)r.local.useKit=true''','''  }else if(k==='KeyQ'||k==='KeyB'){
   if(!r.probe?.planned&&r.time>=r.local.until&&r.local.held>=0)r.local.use=true
  }else if(k==='KeyE'||k==='KeyK'){
   if(!r.probe?.planned&&r.time>=r.local.until&&r.local.heldKit>=0)r.local.useKit=true''')
    swap(' function switchTo(n,remote22=false,offlineRoad04=null){',' function switchTo(n,remote22=false){')
    swap('const [m,b]=offlineRoad04??roadSet[n],key04', 'const [m,b]=roadSet[n],key04')
    swap("  label('rrMatch',(!net&&d.c.engine!==spec[d.kit][2]?d.c.motorSpec.name:packs[d.kit])+'   /   '+fitNames[fit]+' grip');", "  label('rrMatch',packs[d.kit]+'   /   '+fitNames[fit]+' grip');")
    swap('  switchTo,equip,reset:rescue,', '  switchTo,equip,packs,reset:rescue,')
    swap('saved={tyreChoice:car.tyreChoice,suspensionChoice:car.suspensionChoice,engine:car.engine,box:car.box,','saved={tyreChoice:car.tyreChoice,suspensionChoice:car.suspensionChoice,engine:car.engine,box:car.box,kit:car.rrKit,')
    swap('  delete car.rrKit;delete car.vinyl;car.tyreChoice=saved.tyreChoice;', '  setQuickKitIdentity(saved.kit);delete car.vinyl;car.tyreChoice=saved.tyreChoice;')
    swap('  reset(0,false,1);titleScreen()','  reset(0,false,1);syncQuickFit();titleScreen()')
    swap('x:i%2?.791:-.791,z:i<2?1.365:-1.365,','x:(i%2?1:-1)*(this.rrKit===3?.85:.791),z:i<2?1.365:-1.365,')
    swap("change(el.selectedIndex);saveTone(store,ids[el.selectedIndex])","change(el.selectedIndex);if(car.rrKit==null)saveTone(store,ids[el.selectedIndex])")
    swap("   try{localStorage.setItem(fitStore,JSON.stringify(fitKeys.map(n=>car[n+'Choice'])))}catch{}", "   if(car.rrKit==null)try{localStorage.setItem(fitStore,JSON.stringify(fitKeys.map(n=>car[n+'Choice'])))}catch{}")
    swap(" const items=['quick','course','npMenu','rrEntry','settings','bench','meters'];", ''' const quickCarStore='peak-quick-car-1';
 const quickCarValue=savedTone(quickCarStore);
 let quickCar=quickCarValue==null?-1:Number(quickCarValue),quickBase=null;
 if(!Number.isInteger(quickCar)||quickCar< -1||quickCar>=rr.packs.length)quickCar=-1;
 function showQuickCar(){
  const name=rr.packs[quickCar]??'Default',b=$('quickCar');
  b.firstElementChild.textContent=name;
  b.setAttribute('aria-label','Quick Drive car: '+name+'. Activate to cycle.');
  label('quickCarSetup','Quick Drive car: '+name)
 }
 function syncQuickFit(){
  tone.selectedIndex=car.engine;chooseEngine(car.engine);syncFit()
 }
 function setQuickKitIdentity(k){
  if(k==null)delete car.rrKit;else car.rrKit=k;
  for(const w of car.wheels)w.x=Math.sign(w.x)*(k===3?.85:.791);
  if(car.rigid)car.rigid.hull=Car.fittedShell(car)
 }
 function applyQuickCar(k=quickCar){
  if(race.active)return false;
  if(k<0){
   if(!quickBase)return false;
   setQuickKitIdentity(undefined);car.vinyl=null;
   Object.assign(car,quickBase);quickBase=null;
   settleRoad();car.refit()
  }else{
   if(car.rrKit===k)return false;
   quickBase??={tyreChoice:car.tyreChoice,suspensionChoice:car.suspensionChoice,engine:car.engine,box:car.box};
   rr.equip({c:car,bot:-1},k,false);settleRoad()
  }
  syncQuickFit();return true
 }
 function cycleQuickCar(live){
  if(race.active)return;
  quickCar=(quickCar+2)%(rr.packs.length+1)-1;
  saveTone(quickCarStore,String(quickCar));showQuickCar();
  if(live)applyQuickCar()
 }
 $('quickCar').onclick=()=>cycleQuickCar(false);
 $('quickCarSetup').onclick=()=>{if(freeDrive&&paused&&!home)cycleQuickCar(true)};
 showQuickCar();
 const items=['quick','course','npMenu','rrEntry','settings','bench','meters'];''')
    swap('''   freeDrive=true;demo(false,true);
   if(started||finished||car.wrecked){reset(0,false,1)}else pause(false);''','''   freeDrive=true;demo(false,true);applyQuickCar();
   if(started||finished||car.wrecked){reset(0,false,1)}else pause(false);''')
    swap("  leaveCourse();freeDrive=$('courseMode').selectedIndex!==1;", "  leaveCourse();freeDrive=$('courseMode').selectedIndex!==1;applyQuickCar(freeDrive?quickCar:-1);")
    swap("  freeDrive=false;reset(s,false,dir)", "  freeDrive=false;applyQuickCar(-1);reset(s,false,dir)")
    # Quick cars are local; the named-drive pose protocol has no kit field.
    swap('  freeDrive=true;changeLayer(0,false);','  applyQuickCar(-1);freeDrive=true;changeLayer(0,false);')
    swap('   prior={base:gravel};finishComparison();matched=false;tiles.enter(memory);',
         '   prior={base:gravel};applyQuickCar(-1);finishComparison();matched=false;tiles.enter(memory);')
    swap(' function pauseActions(){', ''' function pauseActions(){
  $('quickCarSetupRow').hidden=!freeDrive||home||race.active;''')
    return s

if __name__=='__main__':
    src, dst = map(Path, sys.argv[1:])
    dst.write_text(patch(src.read_text()))
