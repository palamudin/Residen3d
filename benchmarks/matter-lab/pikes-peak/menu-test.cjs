const fs=require('fs'),assert=require('assert/strict'),vm=require('vm');
const src=x=>fs.readFileSync(__dirname+'/source/'+x,'utf8');
const html=src('shell.html'),css=src('hud.css'),ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
const nodes=new Map(),events={},noop=()=>{};
const classes=()=>{const s=new Set;s.remove=k=>s.delete(k);s.toggle=(k,f)=>f?s.add(k):s.delete(k);return s};
let drawMap=0;
const map=new Proxy({clearRect:()=>drawMap++},{get:(o,k)=>o[k]||noop});
const stub=()=>({textContent:'',setAttribute:noop,appendChild(el){el.parentNode=this},style:{},options:[],add(p){this.options.push(p)},classList:classes(),querySelector:()=>({setAttribute:noop}),getContext:()=>map,focus:noop,blur:noop,previousElementSibling:{},firstElementChild:{style:{}},setPointerCapture:noop});
for(const id of ids){let o=stub();o.hidden=new RegExp('id="'+id+'"[^>]*hidden').test(html);o.value=html.match(new RegExp('id="'+id+'"[^>]*value="([^"]+)"'))?.[1];nodes.set(id,o)}
const get=id=>{assert(nodes.has(id),'Missing node '+id);return nodes.get(id)};
const touches=['KeyA','KeyD','Space','KeyS','KeyW'].map(key=>({...stub(),dataset:{key}}));
const presets=['Grip','Balance','Drift'].map(tune=>({...stub(),dataset:{tune}}))
let fn,document={body:stub(),getElementById:get,querySelectorAll:s=>s==='[data-tune]'?presets:touches,addEventListener:noop};
let trial=false;
const mem={load:async()=>{},flush:noop,tick:noop,
 beginComparison(){assert(!trial);trial=true},
 endComparison(){const active=trial;trial=false;return active}};
let shown,pick; const globals={makeCourseMap:(el,cb)=>{pick=cb;return noop},gritBuffer:new Uint8Array(2048*1024),atob,btoa,requestAnimationFrame:f=>fn=f,console,performance,navigator:{},setTimeout,clearTimeout,URLSearchParams,Option:function(a,b){this.value=b},window:{addEventListener:(n,f)=>events[n]=f},document,location:{search:'?lite&gravel&s=242'},devicePixelRatio:1,innerWidth:1200,innerHeight:830,localStorage:{setItem:noop,getItem:noop},createMemory:()=>mem,MotorAudio:class{start(){} update(){}},packed:{},liteURL:'',makeLite:async()=>({render:(v,w,h,cameraCar,lens)=>{shown={...lens};return {calls:81,trees:475}},dust:{air:[],bits:[],tick:noop,clear:noop}})};
const code=['route','dem','table','world','frame','structure','physics','pilot','roadend','pacing','renderer','telemetry'].map(x=>src(x+'.js')).join('\n')+';\n'+src('game.js').replace(' const assets={};',' globalThis.test={car,cam,pace,get mode(){return [freeDrive,selecting,paused,gravel,finished]},get direction(){return targetDir},get pilot(){return pilot}};const assets={};');
const key=code=>events.keydown({code,preventDefault:noop});
async function launch(q){
 Object.assign(globals,{location:{search:q}});
 const context={...globals};await vm.runInNewContext(code.replace('let gritMap;','let gritMap=gritBuffer;'),context); globals.test=context.test;
}
const saved={},stubDevice={features:new Set(['timestamp-query']),limits:{maxTextureDimension2D:8192},lost:new Promise(()=>{}),queue:{onSubmittedWorkDone:async()=>{}},pushErrorScope:noop,popErrorScope:async()=>null,addEventListener:noop};
map.configure=noop;map.getCurrentTexture=()=>({createView:noop});
globals.localStorage={getItem(k){return saved[k]??null},setItem(k,v){saved[k]=v}};
globals.navigator.gpu={getPreferredCanvasFormat:()=>'',requestAdapter:async()=>({features:new Set(),requestDevice:async()=>stubDevice})};
const rendererCode=code.replace('async function makeRenderer(','async function unusedRenderer(')
 .replace('stepDrone(cam.drone,delta,','captureDrone(stepDrone,cam.drone,delta,');
assert.notEqual(code,rendererCode);
// Capture the input packet and forward it to the real camera.
let flightInput;
globals.captureDrone=(step,dr,dt,input)=>{flightInput={...input};step(dr,dt,input)};
globals.makeRenderer=async()=>({
 render:(v,w,h,car,lens,gravel,time,dt,row)=>{
   if(row){row.queueMs=6.5;row.vehicleShadow=.02;row.inFlight=0;row.query='ok';row.gpu={span:5,scene:2,volume:0,march:1,post:.2,sky:0,mirror:0,shadows:.6,deform:0,road:0}}
   shown={...lens};
   return {calls:89,fov:lens.fov||60,trees:601,pineParts:14353,nearTrees:33,shadowUpdate:0,shadowArea:0,
    ...(lens.graphics?.resident?{grassDraws:2,grassTilesBuilt:1,grassTilesHit:11,grassRootsBuilt:78,grassReused:true}:{})}
 },
 dust:{air:[],bits:[],tick:noop,clear:noop}
});
async function run(q){
 const world={...globals,shader:"",location:{search:q}};
 await vm.runInNewContext(rendererCode.replace('let gritMap;','let gritMap=gritBuffer;'),world);
 return world.test
}
(async()=>{
 const eq=assert.equal;
 let state=await run('?s=720');
 eq(state.cam.preset,'High');eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,1);
 eq(state.cam.graphics.resident,1);
 const change=(id,v)=>{get(id).value=String(v);get(id).onchange()};
 change('grassUpdate',0);eq(state.cam.graphics.resident,0);
 change('grassUpdate',1);eq(state.cam.preset,'High');eq(state.cam.graphics.resident,1);
 eq(get('gpuOptions').hidden,false);
 for(const preset of ['07','Low','High','Apex','Ultra']){
  get('preset'+preset).onclick();eq(state.cam.preset,preset);
  eq(state.cam.graphics.resident,1);
  eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,+['High','Ultra','Apex'].includes(preset));
  for(const k of ['material','indirect','forest','weather','multibounce','aa','meadow','reflections'])eq(state.cam.graphics[k],k==='meadow'?({Low:0,'07':1,High:2,Ultra:2,Apex:3})[preset]:+(preset==='Apex'));
 }
 eq(state.cam.graphics.grade,1);eq(state.cam.graphics.sss,1);
 change('colourGrade',0);change('leafLight',0);
 eq(state.cam.graphics.grade,0);eq(state.cam.graphics.sss,0);
 eq(state.cam.preset,'Custom');
 change('richDetail',0);change('shadowCache',0);eq(state.cam.preset,'Custom');
 eq(get('shadowSize').value,'8192');
 const conf=JSON.parse(saved['peak-graphics-16']);eq(conf.rich,0);eq(conf.cache,0);eq(conf.resident,1);
 state=await run('?s=610');eq(state.cam.preset,'Custom');eq(state.cam.graphics.rich,0);eq(state.cam.graphics.cache,0);
 eq(state.cam.graphics.resident,1);
 eq(state.cam.graphics.grade,0);eq(state.cam.graphics.sss,0);
 state=await run('?s=610&preset=Apex&scale=150');
 eq(state.cam.preset,'Apex');eq(state.cam.scale,150);eq(state.cam.graphics.weather,1);eq(state.cam.graphics.meadow,3);
 change('groundDensity',1);eq(state.cam.preset,'Custom');eq(state.cam.graphics.meadow,1);
 state=await run('?s=610&preset=High&grade=0&sss=1');
 eq(state.cam.graphics.grade,0);eq(state.cam.graphics.sss,1);
 state=await run('?s=610&preset=Ultra&rich=0&cache=1&scale=125');eq(state.cam.preset,'Custom');eq(state.cam.graphics.rich,0);eq(state.cam.graphics.cache,1);eq(state.cam.scale,125);
 state=await run('?s=610&preset=Ultra&cache=9&rich=4&demo&resident=1');eq(state.cam.preset,'Ultra');eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,1);
 let t=performance.now();for(let i=0;i<130;i++)fn(t+=8.4);
 eq(shown.graphics.cache,1);eq(shown.graphics.rich,1);eq(shown.graphics.resident,1);
 key('KeyT');
 console.log(get('renderNumbers').textContent);
 console.log(get('passSummary').textContent);
 console.log(get('telemetry').textContent.split('\n').slice(-3));
 assert.match(get('renderNumbers').textContent,/6.50 ms/);
 assert.match(get('renderNumbers').textContent,/100.0% reused/);
 assert.match(get('renderNumbers').textContent,/Grass draw list reused/);
 assert.match(get('renderNumbers').textContent,/11 hits · 78 new roots/);
 assert.match(get('telemetry').textContent,/14,353 pine parts/);
 eq(get('timings').hidden,false);
 const panes=['drivePage','setupPage','graphicsPage','timings','telemetryPage'];
 const tabs=['tabDrive','tabSetup','tabGraphics','tele','tabTelemetry'];
 for(let i=0;i<5;i++){
  get(tabs[i]).onclick();
  for(let j=0;j<5;j++)eq(get(panes[j]).hidden,i!==j);
  eq(get(tabs[i]).tabIndex,0);
 }
 assert.match(get('telemetryVisual').innerHTML,/Wheel loads/);
 assert.equal((get('telemetryVisual').innerHTML.match(/tmCorner/g)||[]).length,4);
 get('tabTelemetry').onkeydown({key:'ArrowRight',preventDefault:noop});eq(get('drivePage').hidden,false);
 key('KeyT');eq(get('timings').hidden,false);key('KeyT');eq(get('drivePage').hidden,false);
 get('tele').onclick();
 change('shadowCache',0);eq(state.pace.report().count,0);eq(get('renderNumbers').textContent,'');
 saved['peak-graphics-08']=JSON.stringify({shadow:1024,trees:0,light:0,sky:0,mirror:0,road:0,post:0,fog:0,air:1,scale:100});
 delete saved['peak-graphics-16'];
 saved['peak-graphics-15']=JSON.stringify({light:3,meadow:2});
 state=await run('?s=245');eq(state.cam.graphics.meadow,2);eq(state.cam.graphics.resident,1);
 state=await run('?s=245&preset=Apex&resident=0');eq(state.cam.graphics.resident,0);
 state=await run('?s=245&preset=Low');eq(state.cam.graphics.resident,0);
 delete saved['peak-graphics-15'];
 saved['peak-graphics-11']=JSON.stringify({light:3,meadow:0});
 state=await run('?s=245');eq(state.cam.graphics.meadow,2);
 saved['peak-graphics-11']=JSON.stringify({light:3,meadow:2});
 state=await run('?s=245');eq(state.cam.graphics.meadow,3);
 delete saved['peak-graphics-11'];
 state=await run('');eq(state.cam.preset,'Low');eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,0);eq(get('gpuOptions').hidden,false);
 eq(get('launch').hidden,false);eq(state.mode[2],true);
 const act=id=>get(id).onclick();
 act('settings');eq(get('setupPage').hidden,false);act('tabGraphics');eq(get('graphics').parentNode,get('graphicsPage'));
 act('homeBack');act('course');eq(get('explore').hidden,false);act('fromTop');eq(state.direction,-1);
 key('Escape');eq(get('launch').hidden,false);eq(state.car.s,0);
 act('quick');eq(state.mode.join(','),'true,false,false,false,false');eq(state.pilot,false);
 key('Escape');act('mainMenu');act('course');get('courseMode').selectedIndex=1;
 act('fromTop');get('courseLight').selectedIndex=1;get('freeRoad').selectedIndex=1;act('startFree');
 eq(state.mode.join(','),'false,false,false,true,false');eq(state.cam.light,1);eq(state.car.direction,-1);
 key('Escape');act('mainMenu');act('bench');eq(get('graphics').parentNode,get('benchGraphics'));
 get('benchCamera').selectedIndex=8;get('benchStartAt').selectedIndex=0;
 for(let parity=0;parity<2;parity++){
  get('benchPlan').selectedIndex=parity;act('sampleRun');
  eq(state.car.s,688);eq(state.pilot,true);eq(state.cam.mode,7);
  const begin=t+100;for(let i=0;i<=2700;i++)fn(begin+1000*i/120);
  t=begin+22500;
  const r=state.pace.report();
  eq(r.done,true);eq(r.mixed,true);eq(r.count,2400);
  eq(state.pilot,false);eq(state.mode[2],true);eq(get('timings').hidden,false);
  eq(get('legResults').hidden,false);assert(state.car.s>930);
  for(const [i,row] of r.list.entries()){
   eq(row.phase,1+Math.floor(i/600));eq(row.surface,((row.phase+parity)%2)?'Tarmac':'Gravel')
  }
 }
 act('sampleRun');fn(t+=8.34);key('KeyW');eq(state.pilot,false);eq(state.pace.running,false);
 console.log('Title, course cancel, free drive, timed descent, shared graphics, handoff and both 2400-frame mixed runs passed');
 const compare='?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=';
 for(const size of [100,150,200])for(const [mode,prefix] of ['Apex','Resident'].entries()){
  const link=html.match(new RegExp('id="link'+prefix+size+'" href="([^"]+)"'))[1].replaceAll('&amp;','&');
  eq(link,compare+'Apex&scale='+size+'&resident='+mode)
 }
 state=await run(compare+'Ultra&scale=100&meadow=3');
 eq(state.cam.preset,'Ultra + grass');eq(trial,true);
 t=performance.now();
 for(let i=1;i<=2701;i++)fn(t+1000*i/120);
 eq(trial,false);eq(state.pace.report().done,true);
 assert.match(get('scoreField100').textContent,/GPU P95 5.00 ms/);
 state=await run(compare+'Apex&scale=150');
 eq(trial,true);key('Escape');eq(trial,false);
 state=await run('?s=688&cam=7&fov=68&free');
 eq(get('droneButton').hidden,false);
 const release=code=>events.keyup({code}),step=(delta=16)=>fn(t+=delta);
 t=performance.now();
 key('KeyW');step();step();release('KeyW');
 const carAt=state.car.s,speed=state.car.speed;
 key('KeyN');eq(state.cam.drone.fov,60);eq(get('hud').hidden,true);eq(get('touch').hidden,true);eq(get('droneGuide').hidden,false);
 const takeoff=state.cam.drone.eye.slice();
 for(const k of ['KeyW','KeyA','KeyE','ArrowRight','ArrowDown','ShiftLeft','KeyX'])key(k);
 const screen=get('scene');
 step();
 assert.deepEqual(flightInput,{forward:1,right:-1,up:1,yaw:1,pitch:-1,fast:true,dx:0,dy:0,back:true});
 eq(state.cam.drone.back,true);assert(state.cam.drone.eye[1]>takeoff[1]);
 eq(shown.mode,7);eq(!!shown.rear,false);eq(shown.drone,state.cam.drone);
 release('KeyX');
 const pointer=(x,y)=>({pointerId:1,clientX:x,clientY:y});
 screen.onpointerdown(pointer(18,32));screen.onpointermove(pointer(23,29));screen.onpointermove(pointer(33,21));
 screen.onpointerup();step();
 eq(flightInput.dx,15);eq(flightInput.dy,-11);eq(flightInput.back,false);
 step();eq(flightInput.dx,0);eq(flightInput.dy,0);
 key('BracketLeft');eq(state.cam.drone.fov,59);
 const wheel=deltaY=>{let captured=false;screen.onwheel({deltaY,preventDefault:()=>captured=true});eq(captured,true)};
 wheel(-5000);eq(state.cam.drone.fov,24);wheel(5000);eq(state.cam.drone.fov,90);
 key('KeyL');eq(state.cam.drone.lock,true);
 for(let i=0;i<48;i++)step(100);
 eq(get('droneGuide').hidden,true);eq(get('droneReturn').hidden,true);key('KeyH');eq(get('droneGuide').hidden,false);key('KeyH');eq(get('droneGuide').hidden,true);
 eq(state.car.s,carAt);eq(state.car.speed,speed);
 assert(state.pace.report().list.length>0&&state.pace.report().list.every(r=>r.camera===9&&r.steps===0));
 key('Digit3');eq(get('droneGuide').hidden,false);
 key('Digit1');key('BracketLeft');eq(state.cam.drone.fov,89);key('Digit2');key('Digit3');
 eq(get('droneGuide').hidden,true);eq(state.cam.drone.fov,90);assert(state.cam.drone.shot);
 step();key('Digit3');eq(state.cam.drone.shot,null);
 key('Digit3');key('KeyS');step();eq(state.cam.drone.shot,null);release('KeyS');
 key('KeyN');eq(state.cam.drone,null);eq(get('hud').hidden,false);eq(get('touch').hidden,false);
 eq(state.cam.mode,7);eq(state.cam.fov,68);eq(state.pace.report().count,0);
 key('KeyF');eq(get('explore').hidden,false);key('Escape');
 key('Escape');act('tabSetup');act('droneButton');eq(state.mode[2],false);assert(state.cam.drone);
 key('KeyP');key('KeyW');step();step(100);assert(state.car.s>carAt);eq(state.pilot,true);
 key('Escape');eq(state.mode[2],true);eq(get('droneGuide').hidden,true);
 act('tele');act('sampleRun');eq(state.cam.drone,null);eq(state.pace.running,true);key('KeyN');eq(state.cam.drone,null);
 key('KeyW');eq(state.pace.running,false);
 state=await run('?s=688&demo&drone');assert(state.cam.drone);eq(state.pilot,true);
 state=await run('?lite&drone');eq(state.cam.preset,'Lite');eq(get('gpuOptions').hidden,true);
 eq(get('droneButton').hidden,true);key('KeyN');assert(!state.cam.drone);
 console.log('Drone movement, look, zoom, parked and demo flight, view restore and benchmark isolation passed');
 console.log('Presets, overrides, URL, persistence, timing reset, 08 migration, telemetry and Lite passed')
})().catch(e=>{console.error(e);process.exitCode=1})
