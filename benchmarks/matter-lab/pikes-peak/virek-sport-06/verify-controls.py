"""Verify the shipped DOM and extracted handlers from both standalones.
External terrain, browser event handlers and full physics boot are not started.
"""
from pathlib import Path
from html.parser import HTMLParser
import re,subprocess,tempfile,sys,json

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids={}
        self.stack=[]
        self.labels=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        # The label directly contains the select, in the Course dialog.
        if 'id' in attrs:
            assert attrs['id'] not in self.ids
            self.ids[attrs['id']] = (tag,attrs)
        if tag=='label':self.labels.append('')
        if attrs.get('id')=='courseCar':
            assert self.labels and 'Car setup' in self.labels[-1], self.labels
        if tag not in ('input','br','img','meta','link','source','hr','area','base','col','embed','param','track','wbr','use','path','circle','rect','line','polyline'):
            self.stack.append(tag)
    def handle_data(self,data):
        if self.labels:self.labels[-1]+=data
    def handle_endtag(self,tag):
        if tag=='label' and self.labels:self.labels.pop()

for filename in sys.argv[1:]:
    html=Path(filename).read_text()
    # Only parse the actual Course dialog: earlier unrelated markup contains
    # SVG ids intentionally reused in separate preview instances.
    i=html.index('<section id="explore"')
    m=Markup();m.feed(html[i:html.index('</section>',i)+len('</section>')])
    assert m.ids['explore'][0]=='section' and m.ids['explore'][1]['role']=='dialog'
    assert m.ids['courseCar'][0]=='select'
    assert m.ids['courseMode'][0]=='select' and m.ids['startFree'][0]=='button'
    assert html.count('id="courseCar"')==1
    assert '<option value="-1">Default</option>' in html[i:html.index('</section>',i)]

    def segment(a,b):
        x=html.index(a)
        return html[x:html.index(b,x+len(a))]

    fixture='''
const assert=require('node:assert/strict');
const elements=new Map(),storage=new Map();
class Option{constructor(text,value){this.textContent=text;this.value=value}}
const $=id=>{
 if(!elements.has(id))elements.set(id,{hidden:id==='gfx33'||id==='rrMenu',firstElementChild:{},setAttribute(k,v){this[k]=v},options:id==='courseCar'?[new Option('Default','-1')]:[],selectedIndex:0,add(o){this.options.push(o)}});
 return elements.get(id)
};
const label=(id,text)=>$(id).textContent=text;
const savedTone=k=>storage.get(k),saveTone=(k,v)=>storage.set(k,v);
let menuPause=false,home=false,freeDrive=true,paused=true,selecting=false,net=null,clean=false,gravel=false;
let terrain=0,cover=0;
const Car={fittedShell:c=>c.wheels.map(w=>w.x)};
const car={engine:3,box:1,tyreChoice:-1,suspensionChoice:-1,vinyl:null,rigid:{},wheels:[{x:-.791},{x:.791},{x:-.791},{x:.791}],damage:.35,
 settle(){this.settles=(this.settles||0)+1},refit(){this.refits=(this.refits||0)+1}};
const tone={};
function settleRoad(){car.settle(gravel)}
function syncFit(){car.synced=true}
function chooseEngine(i){car.engine=i}
const nextTone=()=>{car.engine++},cycleWeather=()=>{cover++},surface=()=>{terrain++};
const driveKeys=['KeyW','KeyA','KeyS','KeyD'],trim37={hidden:true},controlsOff=()=>{};
const local={held:-1,heldKit:-1,until:-10,done:false};
const r={active:true,time:3,local,view:false,probe:null,get menu(){return !$(\x27rrMenu\x27).hidden}};
'''
    fixture+=segment(' const spec=[[',' const colors=')+segment(' function equip(',' function switchTo(')
    fixture+=segment(' function action(k){',' Object.assign(r,{padInput')
    fixture+='const rr=Object.assign(r,{packs,equip,key,padInput,action,getPause:()=>menuPause});let race=r;\n'
    fixture+=segment(" const quickCarStore="," const items=['quick'")
    fixture+='''
let shift=0,auto=true,redraw=false,deadZone=.15,pilot=false,examining=false,lastMeter=0;
let targetS=50,targetDir=1,here=false,resetCalls=[],launches=0,pausedCalls=0,cancels=0,locates=0;
const flip=()=>{},lensMode=()=>{},strike=()=>{},recover=()=>{},demo=()=>{},toggleHUD=()=>{},audio=()=>{},tele=()=>{};
const cam={drone:false,light:0},messages=[];function msg(t){messages.push(t)}
function flight(v){cam.drone=v}
function leaveCourse(){selecting=false}
function driveHere(){return here}
function reset(s,repaired,dir){resetCalls.push([s,repaired,dir]);paused=false}
function pause(v){paused=v;pausedCalls++}
function startDrive(){launches++}
function changeLayer(m,b){cover=m;gravel=b}
function cancelCourse(){leaveCourse();cancels++}
function locate(s){targetS=s;locates++}
const pad={last:[],gas:0,brake:0,x:0,hb:0,rear:false};
let gp=null;
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>gp?[gp]:[]}});
const lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
'''
    fixture+=segment(' function launchFree(){'," $('free').onclick")
    fixture+=segment(' function readPad(){',' const driveKeys=')
    fixture+=segment(' const functions={KeyY:', ' function wake(){')
    fixture+="""
function press(code,opts={}){
 const e={code,preventDefault(){this.prevented=true},...opts};
 if(rr.key(e))return e;
 if(quickTuneKey(e))return e;
 if(!e.repeat&&Object.hasOwn(functions,code))functions[code]();
 return e
}
function gamepad(...buttons){
 gp={mapping:'standard',axes:[0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i),value:0}))};
 readPad()
}
function setup(i){
 const e=$('courseCar');e.selectedIndex=i+1;e.onchange()
}
function fitted(i){
 assert.equal(car.rrKit,i<0?undefined:i);
 assert.equal(car.wheels[0].x,i===3?-.85:-.791);
 assert.equal(car.damage,.35);
 if(i>=0)assert.deepEqual([car.tyreChoice,car.suspensionChoice,car.engine,car.box],spec[i])
}
// Verify unchanged actual Roulette keyboard and controller dispatch.
for(const isOnline of [false,true]){
 net=isOnline?{}:null;
 local.held=local.heldKit=-1;local.use=local.useKit=false;
 for(const code of ['KeyQ','KeyE','KeyB','KeyK','ControlLeft','ControlRight'])assert.equal(press(code).prevented,true);
 assert.deepEqual([car.engine,cover,terrain,local.use,local.useKit],[3,0,0,false,false]);
 local.held=4;local.heldKit=0;
 press('KeyQ',{repeat:true});press('KeyE',{repeat:true});
 assert.equal(local.use||local.useKit,false);
 press('KeyQ');assert.equal(local.use,true);assert.equal(local.useKit,false);
 press('KeyE');assert.equal(local.useKit,true);
 local.use=local.useKit=false;press('KeyB');press('KeyK');assert.equal(local.use&&local.useKit,true);
 local.use=local.useKit=false;menuPause=true;press('KeyQ');press('KeyE');assert.equal(local.use||local.useKit,false);
 menuPause=false;local.until=4;press('KeyQ');press('KeyE');assert.equal(local.use||local.useKit,false);local.until=-10;
 r.view=true;press('KeyQ');press('KeyE');assert.equal(local.use||local.useKit,false);r.view=false;
 // Even if selecting is stale, the real pad prioritizes Roulette.
 selecting=true;gamepad(5);gamepad(4);gamepad();assert.equal(quickCar,-1);assert.equal(local.use||local.useKit,false)
}
race={active:false};r.active=false;net=null;selecting=false;
assert.deepEqual($('courseCar').options.map(o=>[o.value,o.textContent]),[['-1','Default'],...packs.map((n,i)=>[String(i),n])]);
press('KeyQ');press('KeyE');press('ControlLeft');assert.deepEqual([car.engine,cover,terrain],[4,1,1]);
auto=false;press('KeyQ');assert.equal(shift,-1);press('KeyE');assert.equal(shift,1);auto=true;
// Home and Course share saved choice, but pending choice is not fitted.
assert.equal($('quickCar').firstElementChild.textContent,'Default');
$('quickCar').onclick();assert.equal($('courseCar').selectedIndex,1);
assert.equal(car.rrKit,undefined);assert.equal($('quickCarSetup').textContent,'Quick Drive car: Default');
assert.equal(storage.get(quickCarStore),'0');
selecting=true;
setup(2);assert.equal(quickCar,2);assert.equal($('quickCar').firstElementChild.textContent,packs[2]);
assert.equal(car.rrKit,undefined);
setup(99);assert.equal(quickCar,2);assert.equal($('courseCar').selectedIndex,3); // invalid selection never sticks
// Course gamepad edges cycle previous/next (no repeat and no application before Drive).
gamepad(5);assert.equal(quickCar,3);gamepad(5);assert.equal(quickCar,3);gamepad();
gamepad(4);assert.equal(quickCar,2);gamepad();assert.equal(car.rrKit,undefined);
// Free drive launch from the Course modal applies every selected kit.
for(const [i,name] of packs.entries()){
 selecting=true;paused=true;$('courseMode').selectedIndex=0;setup(i);
 const before=launches;launchFree();assert.equal(launches,before+1);assert.equal(freeDrive,true);
 assert.equal(selecting,false);fitted(i);assert.deepEqual(resetCalls.at(-1),[targetS,false,targetDir]);
 assert.equal($('courseCar').selectedIndex,i+1);assert.equal($('quickCarSetup').textContent,'Quick Drive car: '+name)
}
// Free drive at current station keeps current damage, applies selected kit.
selecting=true;paused=true;here=true;setup(3);$('courseMode').selectedIndex=0;
let resets=resetCalls.length;launchFree();assert.equal(resetCalls.length,resets);fitted(3);assert.equal(pausedCalls,1);
// Cycle a different pending selection; cancel doesn't alter active kit; live
// paused setup uses actual fit as the cycle base, not canceled pending selection.
selecting=true;paused=true;setup(0);cancelCourse();fitted(3);
assert.equal($('quickCarSetup').textContent,'Quick Drive car: '+packs[3]);
$('quickCarSetup').onclick();fitted(4);assert.equal(quickCar,4);assert.equal($('courseCar').selectedIndex,5);
// Timed launch fits selected roster with actual reset; paused setup / stale
// select events cannot modify a timed stage. A fresh stage can select another.
selecting=true;paused=true;here=true;$('courseMode').selectedIndex=1;setup(1);
resets=resetCalls.length;gamepad(0);gamepad();assert.equal(freeDrive,false);
assert.equal(resetCalls.length,resets+1);fitted(1);paused=true;
$('quickCarSetup').onclick();assert.equal(quickCar,1);fitted(1);
setup(5);assert.equal(quickCar,1);assert.equal($('courseCar').selectedIndex,2);fitted(1);
selecting=true;setup(5);cancelCourse();fitted(1);
resets=resetCalls.length;launchStage(200,1);assert.equal(resetCalls.length,resets+1);fitted(5);
assert.equal(freeDrive,false);
// Course/paused buttons cannot apply a roster while in named multiplayer.
race.active=true;selecting=true;paused=true;freeDrive=true;setup(3);
assert.equal(quickCar,5);resets=resetCalls.length;launchFree();assert.equal(resetCalls.length,resets);
$('quickCarSetup').onclick();assert.equal(quickCar,5);fitted(5);race.active=false;
selecting=true;setup(-1);$('courseMode').selectedIndex=1;launchFree();
assert.equal(car.rrKit,undefined);assert.deepEqual([car.tyreChoice,car.suspensionChoice,car.engine,car.box],[-1,-1,4,1]);
assert.equal(quickBase,null);assert.equal(quickCar,-1);assert.equal(storage.get(quickCarStore),'-1');
// Real quick tune binding: no steering/surface/engine shortcut bleed.
freeDrive=true;paused=false;selecting=false;home=false;race.active=false;r.active=false;
for(let i=0;i<6;i++){assert.equal(press('KeyK').prevented,true);fitted(i)}
press('KeyK');fitted(-1);
press('KeyK',{shiftKey:true});fitted(5);
press('KeyK',{repeat:true});fitted(5);
const heldTune=quickCar;
freeDrive=false;press('KeyK');assert.equal(quickCar,heldTune);
freeDrive=true;paused=true;press('KeyK');assert.equal(quickCar,heldTune);
paused=false;race.active=true;press('KeyK');assert.equal(quickCar,heldTune);
race.active=false;r.active=true;local.heldKit=-1;local.useKit=false;press('KeyK');assert.equal(quickCar,heldTune);assert.equal(local.useKit,false);
r.active=false;assert(messages.length>=8);
console.log(JSON.stringify({labels:$('courseCar').options.map(x=>x.textContent),homeCycle:true,courseFreeAllSix:true,courseTimedStart:true,stageReset:true,midTimedRosterBlocked:true,freeDriveCancelAndLive:true,coursePadEdges:true,namedRaceGuard:true,rouletteInputIsolation:true,restoredDefault:true,directKAllSix:true,reverseK:true,timedKBlocked:true,pausedKBlocked:true,networkKBlocked:true,rouletteKRequiresPickup:true}));
"""
    with tempfile.TemporaryDirectory() as work:
        p=Path(work)/'fixture.cjs';p.write_text(fixture)
        print(Path(filename).name,subprocess.check_output(['node',str(p)],text=True).strip(),flush=True)
        for i,match in enumerate(re.finditer(r'<script(?P<attrs>[^>]*)>(?P<body>[\s\S]*?)</script>',html)):
            if 'type=' in match['attrs'] and not re.search(r'type=["\'](?:module|text/javascript)',match['attrs']):
                continue
            js=Path(work)/f'script{i}.mjs';js.write_text(match['body'])
            subprocess.run(['node','--check',str(js)],check=True)
