// Check the pause diagram against a trusted standalone build. The markup
// test exercises the shipped formatter and all 6 contact states in isolation.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const h=fs.readFileSync(process.argv[2],'utf8');
const formatter=h.slice(h.indexOf('function telemetryMarkup('),h.indexOf('// Grade the frozen,'));
const map=new Function('fitment','coating',formatter+';return telemetryMarkup')(
 ()=>({lat:1,name:'Sport'}),{name:()=>'Tarmac',mode:0});
const wheel=()=>({load:3000,steer:0,grip:1,pressure:225,travel:.002,rut:0,kappa:.08,grit:.02});
const car={wheels:Array.from({length:4},wheel),s:688,speed:22,rpm:3740,gear:3,direction:1,slip:0,slide:0,ay:0,roll:0,tumbleRoll:0,frontSlip:0,rearSlip:0,slipPeak:.115,frontGrip:1,rearGrip:1,ride:0};
function frame(){
 const before=JSON.stringify(car);
 const page=map(car,{fov:56},()=>({p:[0,2862,0],grade:.01}),{trees:12800,calls:195},true,{width:1280,height:720},false,true,()=>.02);
 assert.equal(JSON.stringify(car),before);
 assert.doesNotMatch(page,/NaN|Infinity|undefined/);
 assert.equal((page.match(/data-contact="/g)||[]).length,4);
 assert.equal((page.match(/--pct:/g)||[]).length,12);
 return page
}
const [fl,fr,rl,rr]=car.wheels;
assert.match(frame(),/4\/4 loaded/);
fl.contact={active:false,type:'air',x:0,z:0,grip:0,lanes:[0,0,0]};
assert.match(frame(),/4\/4 loaded/);
fl.contact={type:'edge',gap:0,lanes:[1,.5,0],x:-.8,z:1.2,grip:.6};
fr.load=0;fr.contact={type:'air',gap:.053,lanes:[0,0,0],x:.66,z:1.35,grip:0};
rl.contact={type:'rim',gap:0,lanes:[0,0,0],grip:.1};
rr.lost=true;
let page=frame();
for(const type of ['edge','air','rim','lost'])assert(page.includes('data-contact="'+type+'"'));
assert(page.includes('2/4 loaded'));
assert(page.includes('53 mm'));
assert(page.includes('translate(-32.00 42.00)'));
assert.match(page,/Outer 100%.*Centre 50%.*Inner 0%/);
assert.match(page,/Contact <small>%<\/small><\/th><td>60<\/td><td>0<\/td><td>10<\/td><td>—<\/td>/);
assert(page.includes('Detached'));
rr.lost=false;rr.contact={type:'sidewall',gap:0,lanes:[0,.1,1],grip:.2};
fr.contact.gap=1.82;
page=frame();
assert(page.includes('3/4 loaded'));assert(page.includes('1.82 m'));
assert(page.includes('data-contact="sidewall"'));
assert.match(page,/Inner 0%.*Centre 10%.*Outer 100%/);
console.log('PASS. Contact map, left/right tread orientation, partial grip, gap, unloaded and lost corners, sidewall and rim, no simulation writes.');
