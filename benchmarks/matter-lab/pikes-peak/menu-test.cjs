const fs=require('fs'),assert=require('assert/strict'),vm=require('vm');
const src=x=>fs.readFileSync(__dirname+'/source/'+x,'utf8');
const html=src('shell.html'),css=src('hud.css'),ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
const nodes=new Map(),events={},noop=()=>{};
const classes=()=>{const s=new Set;s.remove=k=>s.delete(k);s.toggle=(k,f)=>f?s.add(k):s.delete(k);return s};
let drawMap=0;
const map=new Proxy({clearRect:()=>drawMap++},{get:(o,k)=>o[k]||noop});
const stub=()=>({textContent:'',setAttribute:noop,style:{},options:[],add(p){this.options.push(p)},classList:classes(),querySelector:()=>({setAttribute:noop}),getContext:()=>map,focus:noop,blur:noop,previousElementSibling:{},firstElementChild:{style:{}},setPointerCapture:noop});
for(const id of ids){let o=stub();o.hidden=new RegExp('id="'+id+'"[^>]*hidden').test(html);o.value=html.match(new RegExp('id="'+id+'"[^>]*value="([^"]+)"'))?.[1];nodes.set(id,o)}
const get=id=>{assert(nodes.has(id),'Missing node '+id);return nodes.get(id)};
const touches=['KeyA','KeyD','Space','KeyS','KeyW'].map(key=>({...stub(),dataset:{key}}));
const presets=['Grip','Balance','Drift'].map(tune=>({...stub(),dataset:{tune}}))
let fn,document={body:stub(),getElementById:get,querySelectorAll:s=>s==='[data-tune]'?presets:touches,addEventListener:noop};
const mem={load:async()=>{},flush:noop,tick:noop};
let shown,pick; const globals={makeCourseMap:(el,cb)=>{pick=cb;return noop},gritBuffer:new Uint8Array(2048*1024),atob,btoa,requestAnimationFrame:f=>fn=f,console,performance,navigator:{},setTimeout,clearTimeout,URLSearchParams,Option:function(a,b){this.value=b},window:{addEventListener:(n,f)=>events[n]=f},document,location:{search:'?lite&gravel&s=242'},devicePixelRatio:1,innerWidth:1200,innerHeight:830,localStorage:{setItem:noop,getItem:noop},createMemory:()=>mem,MotorAudio:class{start(){} update(){}},packed:{},liteURL:'',makeLite:async()=>({render:(v,w,h,cameraCar,lens)=>{shown={...lens};return {calls:81,trees:475}},dust:{air:[],bits:[],tick:noop,clear:noop}})};
const code=['route','dem','table','world','frame','structure','physics','pilot','roadend','pacing','renderer','telemetry'].map(x=>src(x+'.js')).join('\n')+';\n'+src('game.js').replace(' const assets={};',' globalThis.test={car,cam,pace,get mode(){return [freeDrive,selecting,paused,gravel,finished]},get direction(){return targetDir}};const assets={};');
const key=code=>events.keydown({code,preventDefault:noop});
async function launch(q){
 Object.assign(globals,{location:{search:q}});
 const context={...globals};await vm.runInNewContext(code.replace('let gritMap;','let gritMap=gritBuffer;'),context); globals.test=context.test;
}
const saved={},stubDevice={features:new Set(['timestamp-query']),limits:{maxTextureDimension2D:8192},lost:new Promise(()=>{}),queue:{onSubmittedWorkDone:async()=>{}},pushErrorScope:noop,popErrorScope:async()=>null,addEventListener:noop};
map.configure=noop;map.getCurrentTexture=()=>({createView:noop});
globals.localStorage={getItem(k){return saved[k]},setItem(k,v){saved[k]=v}};
globals.navigator.gpu={getPreferredCanvasFormat:()=>'',requestAdapter:async()=>({features:new Set(),requestDevice:async()=>stubDevice})};
const rendererCode=code.replace('async function makeRenderer(','async function unusedRenderer(');
assert.notEqual(code,rendererCode);
globals.makeRenderer=async()=>({
 render:(v,w,h,car,lens,gravel,time,dt,row)=>{
   if(row){row.queueMs=6.5;row.vehicleShadow=.02;row.inFlight=0;row.query='ok';row.gpu={span:5,scene:2,volume:0,march:1,post:.2,sky:0,mirror:0,shadows:.6,deform:0,road:0}}
   shown={...lens};
   return {calls:89,trees:601,pineParts:14353,nearTrees:33,shadowUpdate:0,shadowArea:0}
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
 eq(get('gpuOptions').hidden,false);
 for(const preset of ['07','Low','High','Ultra']){
  get('preset'+preset).onclick();eq(state.cam.preset,preset);
  eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,+['High','Ultra'].includes(preset));
 }
 const change=(id,v)=>{get(id).value=String(v);get(id).onchange()};
 change('richDetail',0);change('shadowCache',0);eq(state.cam.preset,'Custom');
 eq(get('shadowSize').value,'8192');
 const conf=JSON.parse(saved['peak-graphics-10']);eq(conf.rich,0);eq(conf.cache,0);
 state=await run('?s=610');eq(state.cam.preset,'Custom');eq(state.cam.graphics.rich,0);eq(state.cam.graphics.cache,0);
 state=await run('?s=610&preset=Ultra&rich=0&cache=1&scale=125');eq(state.cam.preset,'Custom');eq(state.cam.graphics.rich,0);eq(state.cam.graphics.cache,1);eq(state.cam.scale,125);
 state=await run('?s=610&preset=Ultra&cache=9&rich=4&demo');eq(state.cam.preset,'Ultra');eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,1);
 let t=performance.now();for(let i=0;i<130;i++)fn(t+=8.4);
 eq(shown.graphics.cache,1);eq(shown.graphics.rich,1);
 key('KeyT');
 console.log(get('renderNumbers').textContent);
 console.log(get('passSummary').textContent);
 console.log(get('telemetry').textContent.split('\n').slice(-3));
 assert.match(get('renderNumbers').textContent,/6.50 ms/);
 assert.match(get('renderNumbers').textContent,/100.0% reused/);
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
 delete saved['peak-graphics-10'];
 state=await run('');eq(state.cam.preset,'Low');eq(state.cam.graphics.cache,1);eq(state.cam.graphics.rich,0);eq(get('gpuOptions').hidden,false);
 state=await run('?lite');eq(state.cam.preset,'Lite');eq(get('gpuOptions').hidden,true);
 console.log('Presets, overrides, URL, persistence, timing reset, 08 migration, telemetry and Lite passed')
})().catch(e=>{console.error(e);process.exitCode=1})
