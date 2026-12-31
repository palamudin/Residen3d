"""Apply the single-source solo course roster selector to Sport 03 or descendants.

All edits are unique, contextual UI/dispatch anchors. Vehicle payload, fit laws,
materials, renderer, and Roulette pickup dispatch are left untouched.
"""
from pathlib import Path
import sys


def patch(s):
    def swap(before, after):
        nonlocal s
        assert s.count(before)==1, (before[:130], s.count(before))
        s=s.replace(before,after)

    swap('  <label>Starting point<select id="freePoint"></select></label>',
         '''  <label>Car setup <small>(LB / RB)</small><select id="courseCar" title="Choose a solo car setup. Gamepad: LB / RB."><option value="-1">Default</option></select></label>
  <label>Starting point<select id="freePoint"></select></label>''')
    swap(''' const quickCarStore='peak-quick-car-1';''',
         ''' const quickCarStore='peak-quick-car-1',courseCar=$('courseCar');
 for(const [i,name] of rr.packs.entries())courseCar.add(new Option(name,String(i)));''')
    swap('''  label('quickCarSetup','Quick Drive car: '+name)
 }''',
         '''  courseCar.selectedIndex=quickCar+1;
  // Pending selection is shared by home and Course; paused free drive labels
  // the setup currently on the car (Cancel Course need not change that fit).
  label('quickCarSetup','Quick Drive car: '+(rr.packs[car.rrKit]??'Default'))
 }''')
    swap('''  tone.selectedIndex=car.engine;chooseEngine(car.engine);syncFit()
 }''',
         '''  tone.selectedIndex=car.engine;chooseEngine(car.engine);syncFit();showQuickCar()
 }''')
    swap(''' function cycleQuickCar(live){
  if(race.active)return;
  quickCar=(quickCar+2)%(rr.packs.length+1)-1;
  saveTone(quickCarStore,String(quickCar));showQuickCar();
  if(live)applyQuickCar()
 }
 $('quickCar').onclick=()=>cycleQuickCar(false);
 $('quickCarSetup').onclick=()=>{if(freeDrive&&paused&&!home)cycleQuickCar(true)};
 showQuickCar();''',
         ''' function chooseQuickCar(k,live=false){
  if(race.active||!Number.isInteger(k)||k< -1||k>=rr.packs.length)return false;
  if(live&&(!freeDrive||!paused||home||selecting))return false;
  quickCar=k;saveTone(quickCarStore,String(quickCar));
  if(live)applyQuickCar();
  showQuickCar();return true
 }
 function cycleQuickCar(live,step=1){
  const n=rr.packs.length+1,current=live?(car.rrKit??-1):quickCar;
  return chooseQuickCar((current+1+step+n)%n-1,live)
 }
 $('quickCar').onclick=()=>cycleQuickCar(false);
 $('quickCarSetup').onclick=()=>cycleQuickCar(true);
 courseCar.onchange=()=>{
  if(!selecting||race.active||!chooseQuickCar(courseCar.selectedIndex-1))showQuickCar()
 };
 showQuickCar();''')
    swap('''  label('courseNote',$('courseMode').selectedIndex===1?'Drive to the finish in the selected direction. Starting a timed stage resets the car.':
   driveHere()&&started?'Continue here with your current car and damage, or choose a new starting point.':'Drive both ways without a finish screen. The car stops and turns back at either end.');''',
         '''  label('courseNote',$('courseMode').selectedIndex===1?'Starting a timed stage resets the car and applies the selected roster setup. To change that roster, start a new stage.':
   driveHere()&&started?'Continue here with your current damage and selected car setup, or choose a new starting point.':'Drive both ways without a finish screen. The selected car setup applies when you start.');''')
    swap("  $('courseMode').selectedIndex=0;$('courseLight').selectedIndex=cam.light;",
         "  $('courseMode').selectedIndex=0;$('courseLight').selectedIndex=cam.light;showQuickCar();")
    swap("  if(!selecting)return;\n  if(cam.drone)flight(false);\n  leaveCourse();freeDrive=$('courseMode').selectedIndex!==1;applyQuickCar(freeDrive?quickCar:-1);",
         "  if(!selecting||race.active)return;\n  if(cam.drone)flight(false);\n  leaveCourse();freeDrive=$('courseMode').selectedIndex!==1;applyQuickCar();")
    swap("  freeDrive=false;applyQuickCar(-1);reset(s,false,dir)",
         "  freeDrive=false;applyQuickCar();reset(s,false,dir)")
    swap("  if(selecting){\n   if(pressed(9)||pressed(0))launchFree();\n   else if(pressed(1))cancelCourse();\n   else if(pressed(14)||pressed(15)){",
         "  if(selecting){\n   if(pressed(9)||pressed(0))launchFree();\n   else if(pressed(1))cancelCourse();\n   else if(pressed(4)||pressed(5))cycleQuickCar(false,pressed(5)?1:-1);\n   else if(pressed(14)||pressed(15)){")
    return s


if __name__=='__main__':
    source,dest=map(Path,sys.argv[1:3])
    dest.write_text(patch(source.read_text()))
