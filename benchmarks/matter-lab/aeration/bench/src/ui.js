const $=s=>document.getElementById(s);
const icons={
 camera:'M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 copy:'M9 8h11v13H9z M5 16H3V3h11v2',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 rail:'M3 4h18v16H3z M15 4v16 M18 8v2',
 focus:'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 expand:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
 minus:'M5 12h14',plus:'M5 12h14 M12 5v14',x:'M5 5l14 14 M5 19 19 5',
 orbit:'M6 8C1 9-1 15 7 17c6 2 15 0 15-4 0-3-5-5-8-5 M6 8l-3-2 M6 8l-1 4 M16 5a7 10 0 1 1-9 0',
 air:'M12 15a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M21 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M11 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M19 18h-4 M17 16v4',
 burst:'M12 2v5 M12 17v5 M2 12h5 M17 12h5 M4.9 4.9l3.5 3.5 M15.6 15.6l3.5 3.5 M4.9 19.1l3.5-3.5 M15.6 8.4l3.5-3.5',
 reset:'M3 11a9 9 0 1 1 2.4 7 M3 4v7h7',
 shuffle:'M3 6h2c7 0 7 12 14 12h2 M18 15l3 3-3 3 M3 18h2q3 0 5-4 M14 9q2-3 5-3h2 M18 3l3 3-3 3',
 pause:'M9 5v14 M15 5v14',play:'M6 4v16l13-8z',step:'M6 5v14l10-7z M19 5v14'
};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='pause'?3.5:1.7)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
const presetNames=['Water','Carbonation','Soap film','Vortex'];
const presets=[
  [72,48,60,62,100,45,240,86],
  [85,66,17,20,85,21,226,103],
  [80,89,28,92,138,91,228,88],
  [78,49,97,65,86,28,245,88]
];
const q=new URLSearchParams(location.search);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const valid=(s,list,fallback)=>s!==null&&list.includes(+s)?+s:fallback;
let preset=valid(q.get('preset'),[0,1,2,3],0),seed=valid(q.get('seed'),[+q.get('seed')],218)>>>0;
let mode=valid(q.get('mode'),[0,1,2,3],preset===1?2:0);
const capacity=$('capacity');
capacity.value=String(valid(q.get('n'),[...capacity.options].map(o=>+o.value),1048576));
const props=['aeration','wetness','turbulence','life','scale','iridescence','key','exposure'];
const controls=[
 ['Aeration',0,100,'%'],['Wetness',0,100,'%'],['Turbulence',0,100,'%'],['Film lifetime',0,100,'%'],
 ['Cell size',55,145,'%'],['Iridescence',0,100,'%'],['Light angle',0,360,'°'],['Exposure',20,185,'%']
];
const canvas=$('view'),status=$('progress');
const data=new Float32Array(36),ints=new Uint32Array(data.buffer);
const pos=[0,0,0], brush=[0,0,.076,0];
let yaw=.19,tilt=.93,span=1.06,baseSpan=1.06,tool=0,drag=null;
let active=!q.has('paused'), tick=0, elapsed=0, manual=false,dirty=true,initial=true,capture=false;
let failure=false,device,studio,allocated=0,busy=0,last=0,serial=0,lastSample=0,resetNumber=0,latest={},fps=null;
let period=[],totalFrames=0,startCount=0,reportTime=0,delays=[],times=[],gpuName='WebGPU',hasTimer=false;
const graph=$('graph'),pen=graph.getContext('2d');
const fmt=v=>v.toLocaleString('en-US');
function change(){dirty=true;}
function updateSlider(i){
 const el=$(props[i]),[name,min,max,unit]=controls[i];
 el.style.setProperty('--fill',(el.value-min)*100/(max-min)+'%');
 $(props[i]+'Value').textContent=el.value+unit;
 change();
}
controls.forEach(([name,min,max,unit],i)=>{
 const id=props[i];
 $(i>3?'light':'fluid').insertAdjacentHTML('beforeend','<label class="slider"><span class="row">'+name+'<output id="'+id+'Value"></output></span><input aria-label="'+name+'" id="'+id+'" type="range" min="'+min+'" max="'+max+'"></label>');
 $(id).oninput=()=>updateSlider(i);
});
function highlight(group,key,value){
 $(group).querySelectorAll('button').forEach(el=>{
   const on=Number(el.dataset[key])===value;el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);
 });
}
function updateView(){
 span=clamp(span,.082,2.1);
 $('mag').textContent=(baseSpan/span).toFixed(1)+'×';
 change();
}
function home(){
 yaw=.19;tilt=mode===2?.07:.928;
 pos[0]=pos[2]=0;pos[1]=mode===2?-.43:0;
 baseSpan=span=mode===2?1.29:[1.06,.94,.64,1.35][preset];
 updateView();
}
function chooseTool(t){
 tool=t;
 canvas.style.cursor=t?'crosshair':'grab';
 $('tip').textContent=t?'Drag to '+(t===1?'inject air':'break the film')+' · Shift-scroll to size the brush':'Drag to orbit · Scroll to zoom · Right-drag to pan';
 $('brush').hidden=true;highlight('tools','tool',t);
}
function chooseView(m){
 const sub=m===2;
 const swap=sub!==(mode===2);
 mode=m;if(swap)home();
 if(sub)chooseTool(0);
 $('tools').querySelectorAll('button').forEach(b=>b.hidden=sub&&b.dataset.tool!=='0');
 highlight('views','mode',mode);
 $('caps').textContent='—';change();
}
function restart(){
 initial=dirty=true;elapsed=tick=last=0;resetNumber++;
 period=[];times=[];delays=[];latest={};reportTime=startCount=totalFrames=0;fps=null;
 for(const id of ['live','hits','caps','time','fps'])$(id).textContent='—';
 $('seed').querySelector('span').textContent='Seed '+seed;
}
function selectPreset(n,first=false){
 preset=n;highlight('presets','preset',preset);
 presets[preset].forEach((v,i)=>{$(props[i]).value=v;updateSlider(i);});
 chooseView(first?mode:preset===1?2:0);
 home();restart();
}
presetNames.forEach((name,i)=>{
 $('presets').insertAdjacentHTML('beforeend','<button data-preset="'+i+'"><img alt="" src="'+THUMBS[i]+'"><span>'+name+'</span></button>');
});
$('presets').onclick=e=>{const b=e.target.closest('[data-preset]');if(b)selectPreset(+b.dataset.preset);};
$('tools').onclick=e=>{const b=e.target.closest('[data-tool]');if(b)chooseTool(+b.dataset.tool);};
$('views').onclick=e=>{const b=e.target.closest('[data-mode]');if(b)chooseView(+b.dataset.mode);};
$('home').onclick=home;
$('plus').onclick=()=>{span/=1.24;updateView();};
$('minus').onclick=()=>{span*=1.24;updateView();};
$('seed').onclick=()=>{seed=(seed*1664525+1013904223)>>>0;seed=seed%99999+1;restart();};
$('restore').onclick=()=>{seed=218;selectPreset(preset);};
$('reset').onclick=restart;
capacity.onchange=restart;
['quality','resolution','speed'].forEach(id=>$(id).onchange=change);
function playback(on){
 active=on;last=startCount=totalFrames=0;
 $('play').innerHTML='<i>'+icon(on?'pause':'play')+'</i>'+(on?'Pause':'Play');
 if(!on)$('fps').textContent='Paused';
}
$('play').onclick=()=>playback(!active);
$('step').onclick=()=>{playback(false);manual=true;change();};
$('photo').onclick=()=>{capture=true;change();};
$('notes').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
$('controls').onclick=()=>{document.body.classList.toggle('compact');change();};
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen();}
 catch{document.body.classList.toggle('clean');}change();
};
new ResizeObserver(change).observe($('stage'));
let toastTimer;
function toast(text){
 clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=text;
 toastTimer=setTimeout(()=>$('toast').hidden=true,2550);
}
document.addEventListener('keydown',e=>{
 if($('info').open||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches('select,input')&&!['KeyH','Space'].includes(e.code))return;
 if(e.code==='Space'){playback(!active);e.preventDefault();}
 if(e.code==='Period')$('step').click();
 if(e.code==='KeyR')restart();
 if(e.code==='KeyH'||(e.code==='Escape'&&document.body.classList.contains('clean'))){document.body.classList.toggle('clean');change();}
});
function localPoint(x,y){
 const b=canvas.getBoundingClientRect(),tx=((x-b.left)/b.width-.5)*span,ty=(y-b.top-b.height*.5)/b.width*span/Math.sin(tilt);
 return [tx*Math.cos(yaw)+ty*Math.sin(yaw),-tx*Math.sin(yaw)+ty*Math.cos(yaw)];
}
function cursor(e){
 const rect=canvas.getBoundingClientRect(),pt=localPoint(e.clientX,e.clientY);
 brush[0]=pos[0]+pt[0];brush[1]=pos[2]+pt[1];
 const diameter=2*brush[2]*rect.width/span;
 const b=$('brush');b.hidden=!tool||(drag&&drag.pan);
 Object.assign(b.style,{left:e.clientX-rect.left+'px',top:e.clientY-rect.top+'px',width:diameter+'px',height:diameter*Math.sin(tilt)+'px'});
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{
 e.preventDefault();
 if(e.shiftKey&&tool)brush[2]=clamp(brush[2]*Math.exp(-e.deltaY*.0017),.015,.37);
 else{
   const [a,b]=localPoint(e.clientX,e.clientY);
   span*=Math.exp(e.deltaY*.0013);updateView();
   const [x,z]=localPoint(e.clientX,e.clientY);
   if(mode!==2){pos[0]=clamp(pos[0]+a-x,-.85,.85);pos[2]=clamp(pos[2]+b-z,-.85,.85);}
 }
 cursor(e);
};
canvas.onpointerdown=e=>{
 if(drag)return;
 canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button!==0};
 cursor(e);
 if(!drag.pan&&tool){brush[3]=tool;manual=true;change();}
};
canvas.onpointermove=e=>{
 if(drag&&e.pointerId===drag.id){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(drag.pan){
    if(mode===2){
      pos[1]=clamp(pos[1]+dy*span/canvas.clientWidth,-1,0);
      pos[0]=clamp(pos[0]-dx*span/canvas.clientWidth,-.82,.82);
    }else{
      const [a,b]=localPoint(drag.x,drag.y),[x,z]=localPoint(e.clientX,e.clientY);
      pos[0]=clamp(pos[0]+a-x,-.85,.85);pos[2]=clamp(pos[2]+b-z,-.85,.85);
    }
   }else if(!tool){
     yaw-=dx*.006;tilt=clamp(tilt+dy*.005,mode===2?-.35:.32,mode===2?.55:1.565);
   }else manual=true;
   drag.x=e.clientX;drag.y=e.clientY;change();
 }
 cursor(e);
};
function up(e){if(drag?.id===e.pointerId)drag=null;if(!manual)brush[3]=0;$('brush').hidden=true;}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=up;
canvas.onpointerleave=()=>{$('brush').hidden=true;};
selectPreset(preset,true);playback(active);
function statsText(){
 const avg=(arr)=>arr.length?(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(3)+' ms':'Unavailable';
 const sorted=delays.slice().sort((a,b)=>a-b),n=sorted.length;
 return [
  'Matter Lab Foam 0.13 · '+presetNames[preset]+' · '+['Surface','Film','Submerged','Density'][mode],
  gpuName+' · '+canvas.width+' × '+canvas.height+' · '+$('quality').selectedOptions[0].text,
  'Seed '+seed+' · tick '+tick+' · '+elapsed.toFixed(3)+' s simulated · '+$('speed').value+'×',
  'Live pockets '+fmt(latest.live||0)+' / '+fmt(allocated)+' · '+(allocated/65536)+' MiB particle state',
  'Last sample · arrivals '+fmt(latest.hits||0)+' · births '+fmt(latest.born||0)+' · burst '+fmt(latest.popped||0),
  'Instanced underwater '+fmt(latest.big||0)+' · projected caps '+fmt(latest.visible||0)+' · discarded tile entries '+fmt(latest.overflow||0),
  'Frame rate '+(fps?.toFixed(1)??'—')+' fps · p95 interval '+(n?sorted[Math.ceil(.95*n)-1].toFixed(2)+' ms':'—')+' · '+n+' samples',
  'GPU mean '+avg(times.map(x=>x.gpu))+' · solver '+avg(times.map(x=>x.solver))+' · final shading '+avg(times.map(x=>x.surface))+' · '+times.length+' samples',
  props.map(k=>k+'='+$(k).value).join(' · ')
 ].join('\n');
}
$('copy').onclick=async()=>{
 const text=statsText();
 try{await navigator.clipboard.writeText(text);toast('Stats copied');}
 catch{download(new Blob([text],{type:'text/plain'}),'Foam-stats.txt');}
};
function download(blob,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),20000);
}
function paintGraph(){
 const w=graph.clientWidth*2,h=graph.clientHeight*2;
 if(!w||!h)return;
 if(graph.width!==w||graph.height!==h){graph.width=w;graph.height=h;}
 pen.clearRect(0,0,w,h);
 pen.strokeStyle='#7d9285';pen.setLineDash([5,6]);pen.beginPath();pen.moveTo(0,h*2/3);pen.lineTo(w,h*2/3);pen.stroke();
 pen.setLineDash([]);pen.beginPath();pen.strokeStyle='#b9f078';pen.lineWidth=2;
 delays.slice(-200).reverse().forEach((v,i)=>pen.lineTo(w-i*w/200,h-Math.min(h-2,v*h/25)));pen.stroke();
}
function report(sample){
 latest=sample;
 $('live').textContent=fmt(sample.live);$('hits').textContent=fmt(sample.hits);
 $('caps').textContent=mode<2?fmt(sample.visible):'Off';
 if(sample.gpu!==null){
  times.push(sample);if(times.length>60)times.shift();
  $('time').textContent=(times.reduce((a,b)=>a+b.gpu,0)/times.length).toFixed(2)+' ms';
 }else if(!hasTimer)$('time').textContent='N/A';
 $('readout').textContent=sample.width+' × '+sample.height+' · '+(allocated/65536)+' MiB gas state · '+fmt(sample.big)+' instanced';
}
function fail(e){
 if(failure)return;
 console.error(e);failure=true;
 status.hidden=false;status.querySelector('b').textContent='WebGPU could not start the lab';
 status.querySelector('span').textContent=String(e.message||e)+'\nStart the local launcher and use a browser with hardware acceleration enabled.';
}
function loop(now){
 if(failure)return;
 if(busy>=2||(!active&&!dirty&&!manual&&!capture&&!initial)||document.hidden){requestAnimationFrame(loop);return;}
 if(allocated!==+capacity.value){
  const target=+capacity.value;
  studio.reset(target).then(()=>{allocated=target;restart();requestAnimationFrame(loop);}).catch(fail);
  return;
 }
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h){requestAnimationFrame(loop);return;}
 const ratio=Math.min(devicePixelRatio*+$('resolution').value,device.limits.maxTextureDimension2D/Math.max(w,h),Math.sqrt(16588800/(w*h)));
 const W=Math.max(1,Math.floor(w*ratio)),H=Math.max(1,Math.floor(h*ratio));
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
 const advance=!initial&&(active||manual);
 const prior=last;last=now;
 const dt=advance?(active?clamp((prior?(now-prior)/1000:1/120)*+$('speed').value,.0001,1/30):1/120):0;
 if(advance){tick++;elapsed+=dt;}
 const co=Math.cos(yaw),si=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 data.set([W,H,elapsed,dt,...pos,span,co,0,-si,+$('key').value*Math.PI/180,-si*st,ct,-co*st,+$('quality').value,si*ct,st,co*ct,+$('exposure').value/100,
  ...props.slice(0,4).map(k=>$(k).value/100),...brush]);
 ints.set([allocated,seed,preset,tick],28);
 data.set([mode,$('scale').value/100,$('iridescence').value/100,0],32);
 const sample=initial||!active||now-lastSample>=120||dirty;
 const epoch=resetNumber,seq=++serial;
 if(sample)lastSample=now;
 studio.submit(data.buffer,initial,advance,sample,r=>{if(epoch===resetNumber&&seq>reportTime){reportTime=seq;report(r);}});
 busy++;
 device.queue.onSubmittedWorkDone().then(()=>{busy--;status.hidden=true;}).catch(fail);
 if(capture){capture=false;canvas.toBlob(b=>b&&download(b,'Foam-'+seed+'-'+tick+'.png'));}
 if(!initial&&active&&prior&&now>prior){
  delays.push(now-prior);if(delays.length>480)delays.shift();
  if(!startCount)startCount=prior;
  totalFrames++;
  if(now-startCount>=500){fps=1000*totalFrames/(now-startCount);$('fps').textContent=fps.toFixed(1)+' fps';startCount=now;totalFrames=0;}
 }
 if(sample){$('clock').textContent=elapsed.toFixed(2)+' s';paintGraph();}
 if(!drag)brush[3]=0;
 initial=dirty=manual=false;
 requestAnimationFrame(loop);
}
async function boot(){
 if(!navigator.gpu)throw Error('WebGPU is unavailable in this browser.');
 const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)throw Error('No WebGPU adapter was returned.');
 const info=adapter.info;
 gpuName=info?.description||[info?.vendor,info?.architecture].filter(Boolean).join(' ')||'WebGPU';
 hasTimer=adapter.features.has('timestamp-query');
 device=await adapter.requestDevice({requiredFeatures:hasTimer?['timestamp-query']:[]});
 device.addEventListener('uncapturederror',e=>fail(e.error));
 device.lost.then(i=>fail(Error('Device lost. '+i.message)));
 const context=canvas.getContext('webgpu');
 const format=navigator.gpu.getPreferredCanvasFormat();
 context.configure({device,format,alphaMode:'opaque'});
 studio=await makeStudio(device,format,context,hasTimer);
 requestAnimationFrame(loop);
}
window.addEventListener('error',e=>fail(e.error||e.message));
window.addEventListener('unhandledrejection',e=>fail(e.reason));
boot().catch(fail);
