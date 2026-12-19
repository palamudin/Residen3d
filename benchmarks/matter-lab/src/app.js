const chip=(v)=>Math.round(v*100)+'%';
const mark=(el,v)=>{el.classList.toggle('on',v);el.setAttribute('aria-pressed',String(v))};
function group(id,arr,onClick){
 $(id).innerHTML=arr.join('');
 [...$(id).children].forEach((btn,i)=>btn.onclick=()=>onClick(i));
}
function select(id,n){[...$(id).children].forEach((e,i)=>mark(e,n===i))}
function toast(s){$('message').textContent=s;$('message').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('message').hidden=true,3100)}
group('recipes',recipes.map((r,i)=>'<button class="recipe"><img alt="" src="data:image/webp;base64,'+thumbs[i]+'">'+r.name+'</button>'),choose);
group('paths',paths.map(p=>'<button>'+p+'</button>'),i=>{if(i===cfg.path)return;cfg.path=i;sync();build()});
group('tools',['Orbit','Light','Heat','Cool'].map((a,i)=>'<button id="tool'+i+'">'+icon(a.toLowerCase())+'<span>'+a+'</span></button>'),selectTool);
const mapKeys=[0,1,2,3,4,5];
group('maps',mapKeys.map(a=>'<button><canvas width="220" height="104"></canvas><span>'+channels[a]+'</span></button>'),i=>channel(mapKeys[i]));
channels[11]='Indirect light';
const ins=studioCore?[0,11,6,7,8,9,10,5]:[0,6,7,8,9,10,5];
group('inspectMenu',ins.map(k=>'<button>'+channels[k]+'</button>'),i=>{hideInspect();channel(ins[i])});
$('inspect').onclick=()=>{let v=$('inspectMenu').hidden;$('inspectMenu').hidden=!v;$('inspect').setAttribute('aria-expanded',String(v))};
function hideInspect(){$('inspectMenu').hidden=true;$('inspect').setAttribute('aria-expanded','false')}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#inspect,#inspectMenu'))hideInspect()});
function channel(n){
 cam.channel=n;mark($('isolate'),n===11);select('maps',mapKeys.indexOf(n));select('inspectMenu',ins.indexOf(n));
 $('inspectLabel').textContent=n>=6?channels[n]:'Inspect';
 const key=$('legend');key.hidden=n!==6&&n!==7&&n!==8&&n!==10;
 if(n===6)key.innerHTML=phases.map((p,i)=>'<div><b style="background:rgb('+legend[i]+')"></b>'+p[0]+'</div>').join('');
 else key.textContent=({7:'Amber = high interface damage',8:'Pale yellow = hottest',10:'White = trapped gas'})[n]||'';
 updateHints();queue()
}
function updateHints(){
 $('hint').textContent=[cam.flat?'Drag to pan · Scroll to zoom':'Drag to rotate · Scroll to zoom','Drag to move the light · Scroll to zoom','Paint heat onto the top surface','Paint cooling onto the top surface'][tool];
 $('tool0').lastChild.textContent=cam.flat?'Pan':'Orbit';
 $('screen').classList.toggle('brush',tool>=2);
 $('repeat').hidden=!cam.flat;$('axes').hidden=cam.flat;
 mark($('slab'),!cam.flat);mark($('tile'),cam.flat);mark($('repeat'),cam.repeat);
 $('percent').textContent=chip(cam.zoom);
}
function selectTool(i){
 tool=i;mark($('aim'),i===1);select('tools',i);
 if(i===1&&cam.channel)channel(0);
 if(i>=2&&![0,5,8].includes(cam.channel))channel(0);
 updateHints()
}
const specs=[['grain','Grain size',1,100,'%',0],['gas','Gas content',0,65,'%',0],['cut','Cut depth',0,40,' / 40',0],['heat','Core heat',0,100,'%',1],['cooling','Surface cooling',0,100,'%',1],['slope','Slope',0,100,'%',1]];
for(const [name,label,min,max,unit,t] of specs){
 const d=document.createElement('div');d.className='control';
 d.innerHTML='<div class="row"><label for="'+name+'">'+label+'</label><output id="'+name+'Out" for="'+name+'"></output></div><input type="range" id="'+name+'" min="'+min+'" max="'+max+'">';
 $(t?'thermal':'structure').append(d);
 const el=$(name);
 el.oninput=()=>{updateSlider(name,unit,+el.value);if(t){cfg[name]=+el.value;if(name==='heat')run(true)}};
 el.onchange=()=>{if(!t&&cfg[name]!==+el.value){cfg[name]=+el.value;build()}};
}
function updateSlider(name,unit,v){
 const el=$(name);el.value=v;el.style.setProperty('--pos',chip((v-el.min)/(el.max-el.min)));
 $(name+'Out').textContent=v+unit;
}
function sync(){
 select('recipes',cfg.mat);select('paths',cfg.path);
 $('seed').value=cfg.seed;for(let a of specs)updateSlider(a[0],a[4],cfg[a[0]]);
}
function choose(i){
 cfg={...recipes[i],mat:i,cut:0,binding:100,cooling:48,seed:cfg.seed};sync();channel(0);selectTool(0);build()
}
$('seed').onchange=()=>{cfg.seed=clamp(Math.round(+$('seed').value),0,999999);sync();build()};
$('dice').onclick=()=>{cfg.seed=(cfg.seed+1+Math.floor(Math.random()*999998))%1000000;sync();build()};
$('reset').onclick=()=>choose(cfg.mat);
$('play').onclick=()=>run(paused);
$('step').onclick=()=>{if(building)return;run(false);advance++;queue()};
function run(v){
 paused=!v;
 $('play').innerHTML=icon(v?'pause':'play')+(v?'Pause':'Run');
 if(!v&&studioCore&&live&&faces.length&&!building)updateMaps();queue()
}
function ready(volIn,maps,key){
 vol=volIn;generatedFor=key;bases=maps;water=film(cfg,vol);live=cfg.heat>0;activeHistory=[];
 faces=bases.map((m,i)=>surface(m,studioCore?null:live?water:null,i));prepMaterial();dirty=false;advance=0;building=false;
 $('loading').hidden=true;for(let k of ['play','step','export'])$(k).disabled=false;
 updateMaps();run(cfg.heat>0);queue()
}
function showProgress(title,v){
 $('loading').hidden=false;$('loadText').textContent=title;$('progress').style.width=chip(v)
}
function build(){
 let current=++job;run(false);building=true;advance=0;
 if(formWorker)formWorker.terminate();
 for(let k of ['play','step','export'])$(k).disabled=true;
 const key=[cfg.seed,cfg.mat===3?1:cfg.mat,cfg.path,cfg.grain,cfg.gas,cfg.binding].join('-');
 let slice=vol&&key===generatedFor;
 showProgress(slice?'Cutting the section':'Nucleating crystals',.015);
 const fallback=()=>{
   if(current!==job)return;
   setTimeout(()=>{if(current===job)try{const v=slice?vol:grow(cfg);ready(v,fields(v,cfg,baseSize),key)}
     catch(e){$('loadText').textContent='Generation failed. Try a new seed.';console.error(e)}},30)
 };
 try{
 const src=$('engine').textContent+'\nonmessage=e=>{const {cfg,n,vol}=e.data;const report=(s,v)=>postMessage({s,v});const V=vol||grow(cfg,(s,v)=>report(s,v*.65));const maps=fields(V,cfg,n,true,(s,v)=>report(s,(vol?0:.65)+v*(vol?1:.35)));const b=[]; for(let s of [V,...maps])for(let v of Object.values(s))if(ArrayBuffer.isView(v))b.push(v.buffer);postMessage({V,maps},b)};';
 const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
 let w=formWorker=new Worker(url);URL.revokeObjectURL(url);
 w.onerror=()=>{w.terminate();fallback()};
 w.onmessage=e=>{if(current!==job)return;const {s,v,V,maps}=e.data;
  if(s){showProgress(s,v);return}
  w.terminate();formWorker=null;ready(V,maps,key)
 };
 w.postMessage({cfg,n:baseSize,vol:slice?vol:null});
 }catch(e){fallback()}
}
function updateStats(){
 if(!water)return;let st=water.stats();$('ticks').textContent=st.step.toLocaleString('en-US');
 $('melt').textContent=chip(st.melt);$('hot').textContent=chip(st.heat);
}
function updateMaps(){
 if(!faces.length)return;updateStats();
 const a=studioCore&&live?surface(sampleBase,water,0):faces[0],n=a.n;thumbTime=performance.now();
 // Create compact channel previews without computing six full-resolution views.
 const target=220,l=104,s={n:target,m:l};
 for(let k of ['r','g','b','dx','dy','rough','height','hot','ao'])s[k]=F(target*l);
 for(let j=0,i=0;j<l;j++)for(let x=0;x<target;x++,i++){
   const p=(Math.floor(n*.4+j*n/520))*n+Math.floor(n*.27+x*n/520);
   for(let k in s)if(k!=='n'&&k!=='m')s[k][i]=a[k][p]
 }
 Array.from($('maps').children).forEach((btn,i)=>btn.firstChild.getContext('2d').putImageData(toImage(pixels(s,mapKeys[i]),target,l),0,0));
}
const toImage=(buf,w,h)=>new ImageData(new Uint8ClampedArray(buf.buffer),w,h);
const layer=document.createElement('canvas'),ink=layer.getContext('2d');
function drawLegacy(){
 const w=screenEl.width,h=screenEl.height;if(!w||!h)return;
 ctx.clearRect(0,0,w,h);
 const cos=Math.cos(cam.angle),sin=Math.sin(cam.angle),e=Math.sin(cam.el),c=Math.cos(cam.el);
 const span=Math.abs(cos)+Math.abs(sin);
 const targetH=Math.max(h-195*ratio,h*.62),targetW=w*.864;
 const scale=(cam.flat?Math.min(targetH,targetW)/(cam.repeat?3:1):Math.min(targetH/(1.36*e+.25*c),targetW/1.39))*cam.zoom;
 const cx=w/2+cam.px*ratio,cy=h*.48+cam.py*ratio-(cam.flat?0:.125*scale*c);
 const unit=scale*.105;
 ctx.save();
 if(!cam.flat){
   ctx.translate(cx,cy+scale*.26*c);
   ctx.transform(cos,e*sin,-sin,e*cos,0,0);
   ctx.lineWidth=.88*ratio;ctx.strokeStyle='#b7c8d019';
   const count=Math.min(95,Math.ceil((w+h)/unit));
   ctx.beginPath();for(let j=-count;j<=count;j++){
    const a=j*unit;
    ctx.moveTo(a,-count*unit);ctx.lineTo(a,count*unit);ctx.moveTo(-count*unit,a);ctx.lineTo(count*unit,a)
   }ctx.stroke();
   ctx.globalCompositeOperation='destination-in';
   const radial=ctx.createRadialGradient(0,0,scale*.29,0,0,scale*1.47);
   radial.addColorStop(0,'#000');radial.addColorStop(1,'#0000');ctx.fillStyle=radial;
   ctx.fillRect(-count*unit,-count*unit,count*unit*2,count*unit*2);ctx.globalCompositeOperation='source-over';
   if(faces.length){
    ctx.fillStyle='#08090b9e';ctx.filter='blur('+Math.max(2,scale*.041)+'px)';
    ctx.fillRect(-scale*.46,-scale*.525,scale*1.02,scale*.994);
    ctx.filter='blur('+Math.max(2,scale*.012)+'px)';ctx.fillStyle='#07080acd';ctx.fillRect(-scale*.486,-scale*.493,scale*.987,scale*.988);
   }
 }
 ctx.restore();
 if(!faces.length)return;
 const colors=faces.map((s,i)=>pixels(s,cam.channel,i,cam.angle,cam.el,cam.light));
 const res=raster(w,h,faces,colors,{...cam,scale,cx,cy});cast=res.pick;
 if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
 ink.putImageData(toImage(res.buf,w,h),0,0);ctx.drawImage(layer,0,0);
 if(live&&cam.channel===0){
   // Bloom is emitted only by hot fragments. Cold areas keep their base lighting.
   const emission=new Uint32Array(res.buf.length),hot=faces[0].hot;
   for(let i=0;i<res.pick.length;i++){
     const j=res.pick[i];if(j<0||!hot[j])continue;
     const t=fire[hot[j]];emission[i]=rgba(t[0],t[1],t[2])
   }
   ink.putImageData(toImage(emission,w,h),0,0);
   ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.35;ctx.filter='blur('+Math.min(27,scale*.017)+'px)';ctx.drawImage(layer,0,0);ctx.restore()
 }
 drawAxes(cos,sin,e)
}
function drawAxes(cos,sin,e){
 const ax=$('axes').getContext('2d');ax.clearRect(0,0,156,152);
 ax.lineWidth=3;ax.font='bold 21px monospace';ax.textAlign='center';ax.textBaseline='middle';
 for(let [x,y,col,t] of [[cos,sin*e,'#d18179','X'],[-sin,cos*e,'#7dafe0','Z'],[0,-1,'#a6ce83','Y']]){
  ax.fillStyle=ax.strokeStyle=col;ax.beginPath();ax.moveTo(78,82);ax.lineTo(78+40*x,82+40*y);ax.stroke();ax.fillText(t,78+60*x,82+60*y)
 }
}
function queue(){invalidateStill();if(!renderQueued){renderQueued=true;requestAnimationFrame(frame)}}
function frame(now){
 renderQueued=false;
 if(!document.body.classList.contains('studio'))return;
 if(graphics?.busy()){queue();return}
 if(!building&&water){
  let steps=advance||(paused||drag||document.hidden?0:3);advance=0;
  if(steps){
    if(!live&&!cfg.heat){run(false);toast('Raise Core heat or paint with Heat to start the flow.')}
    else{
     live=true;for(let n=0;n<steps;n++)water.step(cfg.heat,cfg.slope,cfg.cooling);
     dirty=true
    }
  }
  if(dirty){
    if(studioCore){
      studioCore.pack(water);updateStats();
      if(paused&&!drag||performance.now()-thumbTime>430)updateMaps()
    }else{faces=bases.map((m,i)=>surface(m,live?water:null,i));updateMaps()}
    dirty=false
  }
 }
 draw();
 if(!paused&&!drag&&!building&&!document.hidden)queue()
}
function resize(){
 const rect=screenEl.getBoundingClientRect();if(!rect.width||!rect.height)return;
 ratio=Math.min(2,window.devicePixelRatio||1,4096/rect.width,4096/rect.height,Math.sqrt(4190000/(rect.width*rect.height)));
 const x=Math.floor(rect.width*ratio),y=Math.floor(rect.height*ratio);
 if(screenEl.width!==x||screenEl.height!==y){screenEl.width=gpuScreen.width=x;screenEl.height=gpuScreen.height=y}
 queue()
}
new ResizeObserver(resize).observe(stage);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue()});
function fit(){cam={...cam,zoom:1,px:0,py:0};updateHints();queue()}
function home(){cam={...initCam,channel:cam.channel,flat:cam.flat,repeat:cam.repeat};fit()}
$('slab').onclick=()=>{cam.flat=false;fit()};
$('tile').onclick=()=>{cam.flat=true;fit()};
$('repeat').onclick=()=>{cam.repeat=!cam.repeat;fit()};
$('home').onclick=home;
$('full').onclick=()=>{let w=stage.classList.toggle('wide');$('full').innerHTML=icon(w?'close':'wide');$('full').setAttribute('aria-label',w?'Exit expanded view':'Expand viewport');movePanel()};
function zoom(k){cam.zoom=clamp(cam.zoom*k,.55,5);updateHints();queue()}
$('less').onclick=()=>zoom(1/1.2);$('more').onclick=()=>zoom(1.2);$('percent').onclick=fit;
screenEl.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012))};
screenEl.ondblclick=()=>{if(tool===0)home()};
screenEl.oncontextmenu=e=>e.preventDefault();
function dab(e){
 if((!studioCore&&!cast)||building||!faces.length)return;
 const rect=screenEl.getBoundingClientRect(),x=Math.floor((e.clientX-rect.left)*ratio),y=Math.floor((e.clientY-rect.top)*ratio);
 if(x<0||y<0||x>=screenEl.width||y>=screenEl.height)return;
 const j=studioCore?castAt(x,y):cast[x+y*screenEl.width];if(!(j>=0)){drag.point=null;return}
 const n=faces[0].n,a=Math.floor(j%n*W/n),b=Math.floor(Math.floor(j/n)*W/n);
 const [p,q]=drag.point||[a,b],dx=((a-p+240)%160)-80,dy=((b-q+240)%160)-80;
 let count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));
 if(count>24)count=1;
 for(let v=1;v<=count;v++)water.paint(Math.round(p+dx*v/count),Math.round(q+dy*v/count),tool===2?1:0,10);
 drag.point=[a,b];
 dirty=true;live=true;queue()
}
screenEl.onpointerdown=e=>{
 screenEl.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey,id:e.pointerId};
 if(tool>=2&&!drag.pan)dab(e)
};
screenEl.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const x=e.clientX-drag.x,y=e.clientY-drag.y;
 if(drag.pan||tool===0&&cam.flat){cam.px+=x;cam.py+=y}
 else if(tool===0){cam.angle+=x*.009;cam.el=clamp(cam.el-y*.008,.21,1.52);if(Math.abs(Math.sin(cam.angle*2))<1e-6)cam.angle+=.00001}
 else if(tool===1){cam.light+=x*.013;rig.angle+=x*.013;rig.elev=clamp(rig.elev-y*.32,3,87);rigSync()}
 else dab(e);
 drag.x=e.clientX;drag.y=e.clientY;queue()
};
screenEl.onlostpointercapture=()=>{drag=null;if(studioCore&&live&&tool>=2&&paused)updateMaps();queue()};
document.addEventListener('keydown',e=>{
 if(!document.body.classList.contains('studio'))return;
 if(document.querySelector('dialog[open]')||e.target.tagName==='INPUT')return;
 if(e.key==='l'||e.key==='L'){if(studioCore)lightPanel(panel.hidden)}
 if((e.key==='g'||e.key==='G')&&studioCore)channel(cam.channel===11?0:11);
 if(e.key==='Escape'){if(!panel.hidden){lightPanel(false);return}hideInspect();if(stage.classList.contains('wide'))$('full').click()}
 if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();run(paused)}
 if(e.key==='0')home();
 if(e.key==='+'||e.key==='=')zoom(1.2);if(e.key==='-')zoom(1/1.2);
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){cam.angle+=e.key==='ArrowRight'?.15:-.15;queue()}
});
// Same recipe, cut, seed and light. Only the cooling schedule changes.
let comparative=null,serial=0;
function compareCooling(){
 const conf={...cfg,heat:0},token=++serial;run(false);
 const box=$('notesBody');
 $('notesTitle').textContent='Compare cooling';
 box.innerHTML='<p>'+cfg.name+' · Seed '+cfg.seed+' · Cut '+cfg.cut+'. Each sample ends cold. The recipe, lighting and grain settings stay fixed. Choose a result to load it as a fresh section.</p><div id="setGrid"></div><p style="margin-top:16px">Nuclei counts cover the full volume. Glass is the fraction left uncrystallized when growth stops. The images show the same area of the exposed surface before any painting or flow.</p>';
 const all=paths.map((path,i)=>{
   let b=document.createElement('button');b.disabled=true;b.className='compareCard';
   b.innerHTML='<div class="plate"><canvas width="512" height="512" hidden></canvas><span>Waiting</span></div><b>'+path+'</b><small>Preparing sample</small>';
   b.onclick=()=>{$('notes').close();cfg={...conf,path:i};sync();selectTool(0);channel(0);build()};
   $('setGrid').append(b);return b;
 });
 $('notes').showModal();$('notes').scrollTop=0;
 function show(j,buf,ng,glass){
   const b=all[j],canvas=b.querySelector('canvas');
   canvas.getContext('2d').putImageData(toImage(buf,512,512),0,0);canvas.hidden=false;
   b.querySelector('span').hidden=true;
   b.querySelector('small').textContent=fmt(ng)+' nuclei · '+(glass*100).toFixed(1)+'% glass';b.disabled=false;
 }
 const runner=(conf,j,vol)=>{
    const a={...conf,path:j},v=vol||grow(a),s=surface(fields(v,a,512,false)[0],null,0);
    return [j,pixels(s,0,0,.635,.657,-1.04),v.ng,1-v.stats.at(-1)[2]];
 };
 let worker;
 try{
 const src=$('engine').textContent+'\nconst runner='+runner.toString()+';onmessage=e=>{const {conf,j}=e.data;let result=runner(conf,j);postMessage(result,[result[1].buffer])};';
 const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));worker=comparative=new Worker(url);URL.revokeObjectURL(url)
 }catch(e){worker=null}
 function next(j){
   if(token!==serial||!$('notes').open)return;
   if(j===4){if(worker)worker.terminate();comparative=null;return}
   all[j].querySelector('span').textContent='Growing grains…';
   const fallback=()=>setTimeout(()=>{
     if(token!==serial||!$('notes').open)return;
     show(...runner(conf,j,conf.path===j&&!building?vol:null));next(j+1)
   },45);
   if(!worker){fallback();return}
   worker.onmessage=e=>{if(token!==serial)return;show(...e.data);next(j+1)};
   worker.onerror=()=>{worker.terminate();worker=null;fallback()};
   worker.postMessage({conf,j});
 }
 next(0)
}
$('compare').onclick=compareCooling;
$('notes').addEventListener('close',()=>{serial++;if(comparative){comparative.terminate();comparative=null}});
function pullHtml(){
 return '<h3>Crystal separation experiment</h3>'+
 '<p>Pull eight periodic atomic planes apart in 65 increments at each of 17 interface strengths. The two outer planes move, the inner six relax. The chart shows the force the model must apply per surface site.</p>'+
 '<canvas id="forceGraph" width="1100" height="270" style="display:block;width:100%"></canvas>'+
 '<div class="control"><div class="row"><label for="aff">Test interface strength</label><output id="affVal"></output></div><input id="aff" type="range" min="0" max="16" value="8"></div>'+
 '<div id="pullStats" style="font:13px var(--mono);margin:12px 0 20px;color:#c1f474"></div>'+
 '<p>Increasing the test strength selects a different curve. To change the rock itself, adjust the contact strength below and regrow it. Regrowing resets all surface edits.</p>'+
 '<div class="control"><div class="row"><label for="binding">Rock contact strength</label><output id="bindingVal">'+cfg.binding+'%</output></div><input id="binding" min="40" max="160" type="range" step="5" value="'+cfg.binding+'"></div>'+
 '<button class="primary" style="margin:14px 0" id="regrow">Regrow sample</button>'+
 '<p>Contraction and pair affinity select a position between four table entries. The interpolated work and the decline in traction determine lost contact strength. That loss reduces load transfer on the next pass. The conversion from strain to opening is illustrative.</p>'+
 '<details><summary style="cursor:pointer">View all 65 positions of this curve</summary><div id="samples"></div></details>'+
 '<h3>Thermal response</h3>'
}
function pullPanel(){
 const pull=vol?.pull||bakePullTest();
 const aff=$('aff'),graph=$('forceGraph').getContext('2d');
 function plot(){
   const j=+aff.value,sel=pull.data[j],peak=sel.traction.indexOf(sel.pk);
   graph.fillStyle='#141618';graph.fillRect(0,0,1100,270);graph.font='21px monospace';
   const xx=i=>62+1014*i/64,yy=a=>212-18.4*a;
   graph.fillStyle='#acb1b2';graph.strokeStyle='#393d40';graph.lineWidth=1;
   for(let i=0;i<=10;i+=2){
    graph.beginPath();graph.moveTo(62,yy(i));graph.lineTo(1076,yy(i));graph.stroke();graph.fillText(i,17,yy(i)+7)
   }
   graph.fillText('0',59,245);graph.fillText('1',1062,245);graph.fillText('Grip displacement / pair spacing',367,249);
   function trace(row,color,width){graph.strokeStyle=color;graph.lineWidth=width;graph.beginPath();row.traction.forEach((a,i)=>graph.lineTo(xx(i),yy(a)));graph.stroke()}
   for(let row of pull.data)trace(row,'#75838888',1.3);
   trace(sel,'#c1f474',4);
   graph.beginPath();graph.arc(xx(peak),yy(sel.pk),6,0,Math.PI*2);graph.fillStyle='#e2ffae';graph.fill();
   $('affVal').textContent=sel.affinity.toFixed(3);
   $('pullStats').textContent='Peak force '+sel.pk.toFixed(3)+' at displacement '+(peak/64).toFixed(3)+' · reduced units';
   $('samples').innerHTML=table(['Displacement','Opening','Force','Work','Loss'],sel.energy.map((a,i)=>[i/64,sel.opening[i],sel.traction[i],a,pull.loss[j*65+i]].map(v=>v.toFixed(4))));
   aff.style.setProperty('--pos',chip(j/16))
 }
 aff.oninput=plot;plot();
 const el=$('binding');
 el.oninput=()=>{$('bindingVal').textContent=el.value+'%';el.style.setProperty('--pos',chip((+el.value-40)/120))};
 el.oninput();
 $('regrow').onclick=()=>{cfg.binding=+el.value;$('notes').close();build()}
}
const fmt=n=>n.toLocaleString('en-US');
function table(h,rows){
 return '<div class="data"><table><tr>'+h.map(a=>'<th>'+a+'</th>').join('')+'</tr>'+rows.map(row=>'<tr>'+row.map(a=>'<td>'+a+'</td>').join('')+'</tr>').join('')+'</table></div>'
}
function modal(isTable){
 const st=water?.stats();
 const current=vol&&!building?'<h3>'+recipes[cfg.mat].name+' · '+paths[cfg.path].toLowerCase()+' cooling</h3><p>'+fmt(vol.ng)+' nuclei formed in '+fmt(COUNT)+' cells. '+(vol.voids*100/COUNT).toFixed(2)+'% of the volume is pore space by cell count. The original matrix retained '+((1-vol.stats.at(-1)[2])*100).toFixed(2)+'% glass.</p>'+
 '<canvas id="chart" width="1160" height="246"></canvas><p><span style="color:#fca16b">Heat</span> and <span style="color:var(--acid)">crystallized fraction</span> during formation, from first nucleation to the cold section. The surface simulation starts after this stage.</p>':'';
 $('notesTitle').textContent=isTable?'Response tables':'Model notes';
 $('notesBody').innerHTML=isTable?pullHtml()+'<p>Each column is a response to local heat. The model interpolates adjacent rows and caches 1,025 samples per column. All values are dimensionless and illustrative.</p>'+
 table(['Heat','Nucleation','Growth','Melt','Mobility','Strength'],lut)+
 '<h3>Local material properties</h3><p>Grain identity affects surface hardness, contraction, optical roughness and the heat needed for local melting.</p>'+
 table(['Phase','Cohesion','Roughness','Shrinkage','Heat offset'],phases.map(r=>[r[0],...r.slice(4)]))+
 '<h3>Contact strength</h3><p>Each interface receives the pair coefficient below multiplied by the geometric mean of both cohesion values. Same-grain contacts receive a separate bonus during relaxation.</p>'+
 table(['Phase',...phases.map(p=>p[0])],pairs.map((r,i)=>[phases[i][0],...r]))+
 (st?'<h3>Current surface</h3>'+table(['Step','Melt','Mean flux','Relative mass drift'],[[st.step,chip(st.melt),st.flow.toFixed(5),st.drift.toExponential(3)]])+'<p>Flux is mean absolute material transfer per column per step. Mass drift is relative to initialization. Painting changes heat and melt history while preserving column mass.</p>':'') :
 '<p>Matter Lab grows a synthetic rock and exposes a section through it. This is a coarse-grained experiment. Each cell represents a cluster of material. The particle test uses idealized atomic planes. The full rock is a grain model with illustrative coefficients, so its texture is a hypothesis you can test visually.</p>'+
 current+
 '<h3>Run a controlled comparison</h3><p>Keep the seed, grain size and gas setting fixed. Switch between Slow, Fast, Staged and Quench. Use Inspect to see which minerals met, where weak interfaces formed and how much glass remained. All four histories end cold.</p>'+
 '<h3>From local interactions to a visible surface</h3><p>A 160 × 160 × 84 lattice wraps horizontally in both directions. New nuclei sample the recipe mixture. Growth competes for empty sites along three axes, with a directional bias for each grain. Late nucleation fills gaps. Unclaimed sites become glass. Neighbour exchanges then favour stronger contacts.</p>'+
 '<p>Gas pockets use a fixed budget of spherical cavities. Six relaxation passes estimate contraction mismatch along six contacts per cell. A particle pull test tabulates how strongly eight idealized atomic planes resist separation. It uses a force-shifted Lennard-Jones 12–6 pair potential out to 2.4 equilibrium spacings. The surface model samples this table to weaken contacts as grains pull apart. Open Response tables to examine the curves or change the strength of the interfaces. Those values affect erosion, height, colour, occlusion and roughness. A periodic 3D detail function models subcell texture and irregular boundaries. The grain identity and damage come from the lattice.</p>'+
 '<h3>What the controls change</h3><p>Grain size changes the density of nuclei. Gas content sets the relative void budget. Cut depth moves through 40 lattice layers in the original volume. A new section starts a fresh surface experiment. Changing formation settings, seed or preset also resets the surface.</p>'+
 '<h3>Heating and flow</h3><p>Basalt and Lava share the same initial volume for a given seed. Lava starts with a hot core and cooler moving crust. Paint with Heat or Cool on the upper face, run the simulation or advance one step. Lower Core heat to let the sample solidify. Dark glass marks previously molten areas.</p>'+
 '<p>A 160 × 160 layer transfers mass, heat and crust tracers between neighbouring columns on a periodic slope. Cooler skin slows heat loss. Weak seams start where idealized cooling fronts meet and evolve with flow, pressure and strain. The liquid is depth-averaged. The side glow is a visual extrapolation of the surface, and a new cut always samples the original rock.</p>'+
 '<h3>Lighting and render passes</h3><p>Open Lighting (L) for four rigs. Use Light and drag sideways for azimuth or vertically for elevation. The key casts soft shadows using eight height samples. Surface normals and roughness drive GGX highlights. Fill and rim lights approximate large studio sources. Inspect → Indirect light (G) isolates reflected diffuse light at three times its normal intensity. Set Indirect light to zero to remove it.</p>'+
 '<p>Each cut has 98,304 light samples. Its transfer table caches 16 neighbour weights per sample. Two diffuse bounces gather nearby surface radiance using height, visibility, direction, albedo and heat. Light spreads across each face separately. The floor approximates light from the nearest side and a rough reflection. This local model omits transmission, distant occluders and full-scene path tracing.</p>'+
 '<p><a href="https://github.com/palamudin/Residen3d/blob/main/src/index.html" target="_blank" rel="noreferrer">Residen3d · palamudin</a> supplies the staging ring and timestamp queries. The adapted renderer caches mineral data and reuses the result of unchanged passes. The WebGPU timer measures compute and resolve on supported devices. CPU times cover shading, with simulation and presentation excluded. Pause for a still. Export uses the same optical kernel in SIMD WebAssembly for repeatable offline captures.</p>'+
 '<h3>Output</h3><p>Drag with the right button or Shift to pan. Double-click to frame the sample. The exported maps are flat, tileable samples of the current surface. A higher export size resolves more surface detail at the same lattice density.</p>'+
 '<h3>Model background</h3><p><a href="https://www.open.edu/openlearn/science-maths-technology/geology/practising-science-reading-the-rocks-and-ecology/content-section-1.3.2" target="_blank" rel="noreferrer">Open University · Igneous texture</a><br><a href="https://docs.lammps.org/latest/pair_lj.html" target="_blank" rel="noreferrer">LAMMPS · Lennard-Jones potential</a><br><a href="https://www.osti.gov/servlets/purl/1328105" target="_blank" rel="noreferrer">Sandia · Grain growth and Monte Carlo models</a><br><a href="https://www.usgs.gov/observatories/hvo/news/volcano-watch-how-do-lava-flows-cool-and-how-long-does-it-take" target="_blank" rel="noreferrer">USGS · Cooling of lava flows</a></p>'+
 '<p>These references inform the qualitative behaviour. No material coefficients were fitted to experimental data.</p>';
 if(isTable)pullPanel();const chart=$('chart');
 if(chart){
   const ct=chart.getContext('2d');ct.fillStyle='#151719';ct.fillRect(0,0,1160,246);
   ct.lineWidth=1.5;ct.strokeStyle='#363a3d';
   for(let j=0;j<=4;j++){ct.beginPath();ct.moveTo(18,20+j*51);ct.lineTo(1142,20+j*51);ct.stroke()}
   for(let k of [0,2]){ct.beginPath();ct.lineWidth=4;ct.strokeStyle=k?'#c1f474':'#fca16b';
    vol.stats.forEach((r,i)=>ct.lineTo(18+1124*i/(vol.stats.length-1),224-204*r[k]));ct.stroke()}
 }
 $('notes').showModal();$('notes').scrollTop=0
}
$('model').onclick=()=>modal(false);$('statsLink').onclick=()=>modal(true);
for(let d of document.querySelectorAll('dialog')){
 d.querySelector('.close').onclick=()=>d.close();
 d.addEventListener('click',e=>{if(e.target===d){const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}});
}
// Standard, uncompressed ZIP entries contain already compressed PNGs.
function zipFiles(items){
 const encoder=new TextEncoder(),index=[],data=[];let offset=0,dirSize=0;
 const crc=Uint32Array.from({length:256},(_,k)=>{for(let j=0;j<8;j++)k=(k&1)?0xedb88320^(k>>>1):k>>>1;return k>>>0});
 for(let [name,v] of items){
  let n=encoder.encode(name),x=-1;for(let a of v)x=crc[(x^a)&255]^(x>>>8);x=~x;
  const h=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
  const u=(d,i,a)=>d.setUint32(i,a,true),w=(d,i,a)=>d.setUint16(i,a,true);
  u(h,0,0x04034b50);w(h,4,20);w(h,12,33);u(h,14,x);u(h,18,v.length);u(h,22,v.length);w(h,26,n.length);
  data.push(h.buffer,n,v);u(c,0,0x02014b50);w(c,4,20);new Uint8Array(c.buffer).set(new Uint8Array(h.buffer,4,26),6);u(c,42,offset);
  index.push(c.buffer,n);offset+=30+n.length+v.length;dirSize+=46+n.length
 }
 let e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,items.length,true);e.setUint16(10,items.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
 return new Blob([...data,...index,e.buffer],{type:'application/zip'})
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
const asPNG=c=>new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(new Error('PNG encoder unavailable')),'image/png'));
function exportNote(){
 const mode=$('set').value,all=mode==='all';$('resolution').hidden=mode==='frame';$('photo').hidden=mode!=='frame'||!studioCore;
 $('exportNote').textContent=all?'Six PNGs with base color, height, normal (+Y), roughness, ambient occlusion and emission. Includes a JSON record of settings and response tables.':mode==='frame'?('Save the scene without controls.'+(studioCore?' Uses '+aa.value+' samples per pixel. Large captures can take a few seconds.':'')):'Save '+channels[cam.channel].toLowerCase()+' as one flat, repeating tile.';
 $('save').textContent=all?'Save ZIP':'Save PNG'
}
$('export').onclick=()=>{if(building)return;run(false);exportNote();$('exportDialog').showModal()};
$('set').onchange=exportNote;
$('save').onclick=async()=>{
 let name='MatterLab-'+cfg.name+'-'+cfg.seed+'-s'+water.stats().step;
 const n=+$('size').value,which=$('set').value;
 $('save').disabled=true;$('save').textContent='Preparing maps…';
 try{
 await new Promise(r=>setTimeout(r,50));
 if(which==='frame'){
   const dst=document.createElement('canvas');dst.width=screenEl.width;dst.height=screenEl.height;
   if(studioCore){
    const edge=+$('frameSize').value;
    if(edge){const scale=edge/Math.max(dst.width,dst.height);dst.width=Math.round(dst.width*scale);dst.height=Math.round(dst.height*scale)}
    await studioShot(dst,false)
   }else{
    const c=dst.getContext('2d');c.fillStyle='#1a1d1e';c.fillRect(0,0,dst.width,dst.height);c.drawImage(screenEl,0,0)
   }
   download(await asPNG(dst),name+'-viewport.png')
 }else{
   const shaded=studioCore&&which!=='all'&&[0,11].includes(cam.channel);
   const s=shaded?null:n===baseSize&&!live?faces[0]:surface(n===baseSize?bases[0]:fields(vol,cfg,n,false)[0],live?water:null,0),out=document.createElement('canvas');
   out.width=n;out.height=n;const c=out.getContext('2d'),items=[];
   for(let ch of which==='all'?[1,2,3,4,9,5]:[cam.channel]){
     $('save').textContent='Encoding '+channels[ch].toLowerCase()+'…';
     if(shaded)await studioShot(out,true);else c.putImageData(toImage(pixels(s,ch,0,cam.angle,cam.el,cam.light),n,n),0,0);
     const file=channels[ch].replace(' ','')+'.png',blob=await asPNG(out);
     if(which!=='all')download(blob,name+'-'+file);
     else items.push([file,new Uint8Array(await blob.arrayBuffer())])
   }
   if(which==='all'){
    const settings={model:'Matter Lab Studio 0.2',lighting:{...rig},camera:{...cam},...cfg,resolution:n,history:paths[cfg.path],grids:[W,W,Z],surface:water.stats(),nuclei:vol.ng,formation:vol.stats,thermalColumns:['heat','nucleation','growth','melt','mobility','strength'],lut,pairs,phases,particleTable:vol.pull.data,particleContactLoss:Array.from(vol.pull.loss),notes:'Procedural approximation. Normal +Y, height -3..3 cells linearly encoded 0..255. In Unity import normal as Normal map, scalar maps as linear. Base color and emission use sRGB. Settings and formation statistics only. Painted edits are baked into the images.'};
    items.push(['Material.json',new TextEncoder().encode(JSON.stringify(settings,null,2))]);download(zipFiles(items),name+'.zip')
   }
 }
 $('exportDialog').close()
 }catch(e){console.error(e);$('exportNote').textContent='Could not create this file. Try a smaller size.'}
 finally{$('save').disabled=false;$('save').textContent=which==='all'?'Save ZIP':'Save PNG'}
};
