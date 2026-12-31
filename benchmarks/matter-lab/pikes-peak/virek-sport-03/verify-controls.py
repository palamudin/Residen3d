"""Run the shipped keyboard entry point, selection handlers, and fit logic in Node.
The game UI and boot are stubbed; this is not a browser/network playthrough."""
from pathlib import Path
import json,re,subprocess,sys,tempfile
for filename in sys.argv[1:]:
    html=Path(filename).read_text()
    def segment(a,b):
        x=html.index(a);return html[x:html.index(b,x+len(a))]
    fixture='''
const assert=require('node:assert/strict');
const elements=new Map(),storage=new Map();
const $=id=>{if(!elements.has(id))elements.set(id,{hidden:id==='gfx33'||id==='rrMenu',firstElementChild:{},setAttribute(k,v){this[k]=v},options:[]});return elements.get(id)};
const label=(id,text)=>$(id).textContent=text;
const savedTone=k=>storage.get(k),saveTone=(k,v)=>storage.set(k,v);
let menuPause=false,home=false,freeDrive=true,paused=true,net=null,clean=false,gravel=false;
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
    fixture += segment(' const spec=[[',' const colors=')+segment(' function equip(',' function switchTo(')
    fixture += segment(' function action(k){',' function padInput(pressed){')
    fixture += 'const rr=Object.assign(r,{packs,equip,key});let race=r;\n'
    fixture += segment(" const quickCarStore="," const items=['quick'")
    # Exact key function dispatch table in the non-Roulette path.
    fixture += 'let shift=0,auto=true; const flip=()=>{},lensMode=()=>{},strike=()=>{},recover=()=>{},demo=()=>{},toggleHUD=()=>{},audio=()=>{},tele=()=>{};\n'
    fixture += segment(' const functions={KeyY:', ' function wake(){')
    fixture += """
function press(code,opts={}){
 const e={code,preventDefault(){this.prevented=true},...opts};
 if(rr.key(e))return e;
 if(!e.repeat&&Object.hasOwn(functions,code))functions[code]();
 return e
}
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
}
race={active:false};r.active=false;net=null;
press('KeyQ');press('KeyE');press('ControlLeft');
assert.deepEqual([car.engine,cover,terrain],[4,1,1]);
auto=false;press('KeyQ');assert.equal(shift,-1);press('KeyE');assert.equal(shift,1);
assert.equal($(\x27quickCar\x27).firstElementChild.textContent,'Default');
assert.equal(car.rrKit,undefined);
const fits=[];
for(const [i,name] of packs.entries()){
 $(\x27quickCar\x27).onclick();
 assert.equal($(\x27quickCar\x27).firstElementChild.textContent,name);
 assert.equal(car.rrKit,i===0?undefined:i-1);
 assert.equal(applyQuickCar(),true);
 assert.deepEqual([car.tyreChoice,car.suspensionChoice,car.engine,car.box],spec[i]);
 assert.equal(car.rrKit,i);assert.equal(tone.selectedIndex,car.engine);assert.equal(car.wheels[0].x,i===3?-.85:-.791);
 assert.equal(car.damage,.35);
 assert.equal(applyQuickCar(),false);assert.equal(storage.get(quickCarStore),String(i));
 fits.push({name,kit:i,fit:spec[i]});
}
$(\x27quickCarSetup\x27).onclick();
assert.equal($(\x27quickCar\x27).firstElementChild.textContent,'Default');
assert.deepEqual([car.rrKit,car.tyreChoice,car.suspensionChoice,car.engine,car.box],[undefined,-1,-1,4,1]);
assert.equal(car.wheels[0].x,-.791);
assert.equal(tone.selectedIndex,4);assert.equal(quickBase,null);
console.log(JSON.stringify({offline:'pickup-only',online:'pickup-only dispatch',quick:'Q/E/Ctrl retained',fits,wrapAndRestore:true}));
"""
    with tempfile.TemporaryDirectory() as work:
        txt=Path(work)/'fixture.cjs';txt.write_text(fixture)
        print(Path(filename).name, subprocess.check_output(['node',txt],text=True).strip(),flush=True)
        for i,match in enumerate(re.finditer(r'<script(?P<attrs>[^>]*)>(?P<body>[\s\S]*?)</script>',html)):
            if 'type=' in match['attrs'] and not re.search(r'type=["\'](?:module|text/javascript)',match['attrs']):
                continue
            js=Path(work)/f'script{i}.mjs';js.write_text(match['body'])
            subprocess.run(['node','--check',js],check=True)
