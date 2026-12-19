// The solver owns a specimen. The viewer only reads snapshots. Seeking never
// changes the sequence of integration steps or the order of bond failures.
function solverThread(){
 self.onmessage=({data:{binary,model,config,stop}})=>{
  const engine=eventEngine(binary),n=model.particles.length*16,stride=n+32;
  engine.init(model);
  for(let t=1;t<=stop;){
   let length=Math.min(8,stop-t+1),data=new Float32Array(stride*length);
   for(let j=0;j<length;j++,t++){
    engine.tick(config);
    data.set(engine.poses.subarray(0,n),j*stride);
    data.set(engine.report,j*stride+n);
   }
   const dead=t>stop?engine.dead.slice(0,model.bonds.length):null;
   self.postMessage({data,dead},[data.buffer])
  }
  self.close()
 }
}
const castBytes=Uint8Array.from(atob($('dynamicsWasm').textContent.trim()),c=>c.charCodeAt(0));
const el=$('evOrbit'),cpu=$('evCPU'),gpuEl=$('evGPU'),ink=cpu.getContext('2d',{alpha:false});
const trace=$('evTrace'),graph=trace.getContext('2d'),refColor='#e5bbff';
const rgba=['#aeda72','#65c7ed','#ff945e'];
const evThumbs=[EV_THUMBS];
const fmtN=v=>Math.round(v).toLocaleString('en-US'),percent=v=>(100*v).toFixed(1)+'%',signed=v=>(v>0?'+':'')+(Math.abs(v)<.001&&v!==0?(v*100).toFixed(3)+'%':percent(v));
let sim,geo,model,deviceGPU,contextGPU,camera,previousKey='',full=false,startedStudio=false;
let worker,serial=0,revision=0,snapshots=[],selected=0,conf=newExperiment(0),tick=0,goal=0,playing=false;
let pin=null,dead=null,clock=0,acc=0,queued=false,grip=null,aiming=false,settle=0,last=-1,dirtyView=true,graphDirty=true,studio=false;
let volumePlot=false,viewMode=0,playFromStart=false;
const stopTick=eventLimit;
function status(msg=''){$('evBusy').textContent=msg;$('evBusy').hidden=!msg}
function request(){if(!queued&&!studio){queued=true;requestAnimationFrame(paintFrame)}}
function invalidate(){dirtyView=true;request()}
function playingState(b){
 playing=b;clock=0;acc=0;if(!b)dirtyView=true;
 $('evPlay').innerHTML=icon(b?'pause':'play')+(b?'Pause':playFromStart||goal===stopTick?'Replay':'Run');
 request()
}
function seek(t,start=false){
 playFromStart=false;goal=clamp(Math.round(t),0,stopTick);
 playingState(start)
}
function play(){if(playing)seek(tick);else seek(playFromStart||goal>=stopTick?0:goal,true)}
function ingest(message){
 const {data,dead:times}=message;
 const size=geo.n*16;
 for(let at=0;at<data.length;at+=size+32){
  const r=data.subarray(at+size,at+size+32);
  if(r[0]!==snapshots.length||!Number.isFinite(r[8]+r[17]))throw Error('Invalid solver state');
  snapshots.push({poses:data.subarray(at,at+size),r})
 }
 graphDirty=true;
 if(times){
  dead=times;worker?.terminate();worker=null;
  $('evSave').disabled=false;$('evPin').disabled=false
 }
 request()
}
function solve(id){
 const {faces,...payload}=model;
 function fallback(){
  if(id!==serial)return;
  worker?.terminate();worker=null;
  const local=eventEngine(castBytes);local.init(payload);
  const size=geo.n*16;
  for(let j=1;j<snapshots.length;j++)local.tick(conf);
  function chunk(){
   if(id!==serial)return;
   const until=performance.now()+10;
   do{
    local.tick(conf);
    const data=new Float32Array(size+32);
    data.set(local.poses.subarray(0,size));data.set(local.report,size);
    ingest({data,dead:snapshots.length===stopTick?local.dead.slice(0,model.bonds.length):null})
   }while(!dead&&performance.now()<until);
   if(!dead)setTimeout(chunk,5)
  }
  setTimeout(chunk,10)
 }
 try{
  const src='const curves='+JSON.stringify(curves)+';\n'+eventEngine.toString()+'\n('+solverThread.toString()+')()';
  const uri=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  try{worker=new Worker(uri)}finally{URL.revokeObjectURL(uri)}
  worker.onerror=()=>fallback();
  worker.onmessage=e=>{if(serial===id)ingest(e.data)};
  worker.postMessage({binary:castBytes,model:payload,config:conf,stop:stopTick})
 }catch(e){fallback()}
}
function regenerate(t=goal,autoplay=playing,newView=false,opening=false){
 const id=++serial;
 worker?.terminate();worker=null;dead=null;last=-1;
 snapshots=[];goal=t;tick=0;playFromStart=opening;
 $('evSave').disabled=$('evPin').disabled=$('evFirst').disabled=true;
 $('evSeek').value=goal;
 playingState(autoplay);
 const key=[conf.seed,conf.air,conf.mat,conf.form].join('/');
 status(key!==previousKey?'Growing cells…':'Replaying load…');
 if(!sim)return status('This view needs a browser with WebAssembly SIMD.');
 setTimeout(()=>{
  if(serial!==id)return;
  try{
   if(previousKey!==key){
    model=makeCells(conf.form,conf.mat,conf.seed,conf.air);
    geo=makeMesh(sim,model);
    model.faces=null;
    previousKey=key;
   }
   if(newView||!camera)camera={...geo.reset(),mode:viewMode};
   if(conf.form===3)camera.hide=0;
   mark($('evRig'),!!camera.hide);mark($('evCut'),!!camera.section);
   sim.init(model);
   snapshots=[{poses:sim.poses.slice(0,geo.n*16),r:sim.report.slice()}];revision++;
   graphDirty=true;invalidate();solve(id)
  }catch(e){console.error(e);previousKey='';status('Could not build this specimen. Try resetting the experiment.')}
 },18)
}
function fallbackGPU(error){
 if(error)console.warn('WebGPU fallback',error);
 deviceGPU?.dispose();deviceGPU=null;gpuEl.hidden=true;cpu.hidden=false;invalidate()
}
async function startMeshGPU(){
 if(!navigator.gpu||!sim)return;
 try{
  const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});if(!a)return;
  const d=await a.requestDevice({requiredFeatures:a.features.has('timestamp-query')?['timestamp-query']:[]});
  let lost=false;
  const fail=err=>{if(!lost){lost=true;fallbackGPU(err)}};
  d.lost.then(fail);d.addEventListener('uncapturederror',e=>fail(e.error));
  const format=navigator.gpu.getPreferredCanvasFormat();
  const g=await meshGPU(d,format,$('meshWGSL').textContent,sim);
  if(lost)return g.dispose();
  contextGPU=gpuEl.getContext('webgpu');contextGPU.configure({device:d,format,alphaMode:'opaque'});
  deviceGPU=g;invalidate()
 }catch(e){fallbackGPU(e)}
}
function size(c,w,h){if(c.width!==w||c.height!==h){c.width=w;c.height=h}}
function imageAt(w,h){
 geo.setup(camera,w,h,snapshots[tick].r[15]);sim.wasm.paint(geo.count);
 return new ImageData(new Uint8ClampedArray(sim.heap,sim.wasm.image_ptr(),w*h*4),w,h)
}
function redraw(){
 const a=el.clientWidth,b=el.clientHeight;
 if(!a||!b)return;
 const motion=grip||playing||settle>performance.now()||goal>tick;
 const scale=deviceGPU?Math.min(2,devicePixelRatio,4096/a,4096/b,Math.sqrt(8200000/(a*b))):
  Math.min(motion?1:Math.max(1.5,devicePixelRatio),Math.sqrt((motion?155000:3850000)/(a*b)));
 const w=Math.max(2,Math.floor(a*scale)),h=Math.max(2,Math.floor(b*scale));
 $('evZoom').textContent=Math.round(camera.zoom*100)+'%';
 if(deviceGPU){
  try{
   size(gpuEl,w,h);geo.setup(camera,w,h,snapshots[tick].r[15]);
   deviceGPU.draw(contextGPU.getCurrentTexture().createView(),w,h,geo,revision);
   gpuEl.hidden=false;cpu.hidden=true;return
  }catch(e){fallbackGPU(e);return}
 }
 size(cpu,w,h);ink.putImageData(imageAt(w,h),0,0)
}
function paintFrame(now){
 queued=false;
 if(studio||!snapshots.length)return;
 if(deviceGPU?.busy()){request();return}
 const end=snapshots.length-1;
 if(playing){
  if(clock&&goal<=end&&!document.hidden){
   acc+=Math.min(175,now-clock)*.035*parseFloat($('evSpeed').value);
   goal=Math.min(stopTick,goal+Math.floor(acc));acc%=1
  }
  clock=now
 }
 tick=Math.min(goal,end);
 if(playing&&tick===stopTick){playingState(false);dirtyView=true}
 if(tick!==last){
  sim.poses.set(snapshots[tick].poses);last=tick;revision++;dirtyView=true;graphDirty=true
 }
 if(!playing&&goal>end)status('Solving tick '+end+' of '+goal+'…');else status();
 if(graphDirty||dirtyView){readouts(snapshots[tick].r);plot();graphDirty=false}
 if(dirtyView){dirtyView=false;redraw()}
 if(playing)request()
}
function plot(){
 const a=trace.clientWidth,b=trace.clientHeight;if(!a||!b)return;
 const scale=Math.min(2,devicePixelRatio);size(trace,Math.round(a*scale),Math.round(b*scale));
 graph.setTransform(scale,0,0,scale,0,0);graph.clearRect(0,0,a,b);
 const x=t=>t*a/stopTick,y=p=>b-1-(b-3)*p;
 graph.fillStyle='#ffffff0e';
 for(let i=0;i<4;i++)graph.fillRect(0,y(i*.25),a,1);
 for(let t=0;t<=stopTick;t+=25)graph.fillRect(x(t),0,1,b);
 const total=model.bonds.length;
 if(volumePlot){
  const maxV=Math.max(.002,...snapshots.map(s=>Math.abs(s.r[11])),...(pin?pin.rows.map(r=>Math.abs(r[11])):[]));
  const toY=v=>y(.5+.46*v/maxV);
  graph.fillStyle='#bec3cc70';graph.fillRect(0,toY(0),a,1);
  for(let j=1;j<snapshots.length;j++){
   const v=snapshots[j].r[11],dy=toY(v);
   graph.fillStyle=v<0?'#55acf5aa':'#ff9561bd';
   graph.fillRect(x(j-1),toY(0),a/stopTick+.4,dy-toY(0));
  }
  if(pin){
   graph.beginPath();graph.setLineDash([5,3]);graph.strokeStyle=refColor;graph.lineWidth=2;
   pin.rows.forEach((row,j)=>graph.lineTo(x(j),toY(row[11])));graph.stroke();graph.setLineDash([])
  }
 }else{
  // Each mode occupies a separate band, normalized by the original bond count.
  const top=(r,k)=>y((k<1?0:r[2]+(k>1?r[3]:0)+(k>2?r[4]:0))/total);
  for(let k=1;k<=3;k++){
   graph.beginPath();
   snapshots.forEach(({r},j)=>graph.lineTo(x(j),top(r,k)));
   graph.strokeStyle=rgba[k-1];graph.lineWidth=1;graph.stroke();
   for(let j=snapshots.length-1;j>=0;j--)graph.lineTo(x(j),top(snapshots[j].r,k-1));
   graph.closePath();graph.fillStyle=rgba[k-1]+'aa';graph.fill()
  }
  if(pin){
   graph.beginPath();graph.setLineDash([5,3]);graph.strokeStyle=refColor;graph.lineWidth=2;
   pin.rows.forEach((row,j)=>graph.lineTo(x(j),y(row[1]/pin.bonds)));graph.stroke();graph.setLineDash([])
  }
 }
 graph.fillStyle='#0b0e114f';graph.fillRect(x(tick),0,a-x(tick),b);
 graph.fillStyle='#f9fafb';graph.fillRect(x(tick)-1,0,2,b);
 $('evSeek').value=goal
}
function readings(r){
 return [['Mean temperature',r[8].toFixed(1)+' °C'],['Free volume change',signed(r[11])],['Pore fraction',percent(r[10])],['Ice saturation',percent(r[9])],
 ...(conf.form===3?[['Pressure difference',(r[13]*100).toFixed(2)+' u'],['Pressure lost',percent(r[14])],['Mean radius',percent(r[19])]]:[['Press travel',percent(r[22])],['Press reaction',r[16].toFixed(2)+' u'],...(conf.form===2?[['Lateral offset',r[20].toFixed(2)+' cells']]:[])]),
 ['Largest fragment',percent(r[6]/geo.n)],['Peak failure index',r[12].toFixed(2)]]
}
function readouts(r){
 const all=snapshots.at(-1).r,first=all[21];
 $('evTick').textContent='Tick '+String(tick).padStart(3,'0')+' / '+stopTick;
 $('evFirst').textContent=first?'First break · '+first:dead?'No break':'First break';$('evFirst').disabled=!first;
 $('evBroken').textContent=volumePlot?signed(r[11]):percent(r[1]/model.bonds.length);
 $('evRef').hidden=!pin;
 if(pin)$('evRef').textContent='Pinned '+(volumePlot?signed(pin.rows[tick][11]):percent(pin.rows[tick][1]/pin.bonds));
 const extra=volumePlot?['Free ΔV',signed(r[11])]:conf.form===3?['Mean radius',percent(r[19])]:conf.form===2?['Offset',r[20].toFixed(2)]:['Free ΔV',signed(r[11])];
 $('evStatus').innerHTML=[['Broken',fmtN(r[1])],['Fragments',fmtN(r[5])],['Mean temp',Math.round(r[8])+' °C'],extra].map(([k,v])=>'<div><small>'+k+'</small>'+v+'</div>').join('');
 $('evReadings').innerHTML=readings(r).map(([k,v])=>'<div class="row"><span>'+k+'</span><output>'+v+'</output></div>').join('');
 $('evNote').textContent=fmtN(geo.n)+' cells · '+fmtN(model.bonds.length)+' bonds · '+(deviceGPU?'Residen3d WebGPU':'Wasm SIMD')+'\n'+
 (pin?'Pinned '+pin.conf.name+' · '+percent(pin.rows[tick][1]/pin.bonds)+' broken at tick '+tick+'. ':'')+
 (dead?'Drag to orbit, right-drag to pan. Adjusting a load repeats the run from tick 0.':'Solving '+all[0]+' / '+stopTick+'…');
 [...document.querySelectorAll('.evKeys span')].slice(0,3).forEach((node,i)=>{
   node.title=volumePlot?'Fractional change in free volume':fmtN(r[i+2])+' bonds';
   node.textContent=(volumePlot?['','Contraction','Expansion']:['Opening','Shear','Crush'])[i];node.hidden=volumePlot&&i===0
 })
}
const fieldsUI=[
 ['air','Aeration',0,55,'%'],['wet','Water saturation',0,100,'%'],['bond','Bond strength',50,200,'%'],
 ['temp','Ambient temperature',-180,190,' °C'],['rate','Heat transfer',10,200,'%'],['travel','Press travel',0,35,'%'],
 ['inlet','Internal pressure',0,130,' u'],['outlet','External pressure',0,130,' u'],
 ['ramp','Ramp duration',40,200,' ticks'],['gravity','Gravity',0,200,'%']
];
function setSlider([key,title,min,max,suffix],v){
 const inp=$('ev_'+key);
 inp.value=v;inp.style.setProperty('--pos',chip((v-min)/(+inp.max-min)));
 $('ev_out_'+key).textContent=v+suffix
}
fieldsUI.forEach((row,i)=>{
 const [key,title,min,max]=row;
 const box=document.createElement('div');box.className='control';
 box.innerHTML='<div class="row"><label for="ev_'+key+'">'+title+'</label><output id="ev_out_'+key+'"></output></div><input type="range" id="ev_'+key+'" min="'+min+'" max="'+max+'">';
 $(i<3?'evSubstance':'evDrive').append(box);
 const inp=$('ev_'+key);
 if(['temp','travel','air','wet'].includes(key)){
  const ambient=key==='temp',value=ambient?20:0;
  const shortcut=document.createElement('button');shortcut.className='evShortcut';shortcut.textContent=ambient?'20 °C':'0%';shortcut.title=ambient?'Run at room temperature':'Set '+title.toLowerCase()+' to zero';
  shortcut.setAttribute('aria-label',shortcut.title);
  shortcut.onclick=()=>{conf[key]=value;updateUI();regenerate()};
  box.firstElementChild.insertBefore(shortcut,$('ev_out_'+key))
 }
 inp.oninput=()=>setSlider(row,+inp.value);
 inp.onchange=()=>{if(+inp.value!==conf[key]){conf[key]=+inp.value;regenerate()}}
});
function updateUI(){
 select('evCases',selected);$('evSeed').value=conf.seed;
 $('evForm').value=conf.form;$('evMat').value=conf.mat;
 $('evUnload').checked=!!conf.unload;
 $('ev_travel').max=conf.form===0?21:35;
 $('ev_travel').parentElement.hidden=conf.form===3;
 $('ev_outlet').parentElement.hidden=$('ev_inlet').parentElement.hidden=$('evReverse').hidden=conf.form!==3;
 $('evRig').hidden=conf.form===3;
 for(const row of fieldsUI)setSlider(row,conf[row[0]]);
}
function changeCase(i,start=true){
 selected=i;conf=newExperiment(i,conf.seed);updateUI();regenerate(0,start,true);
}
group('evCases',testCases.map((test,i)=>'<button><img alt="" src="data:image/webp;base64,'+evThumbs[i]+'"><span>'+test.name+'</span></button>'),changeCase);
$('evMetric').onchange=()=>{volumePlot=!!$('evMetric').selectedIndex;graphDirty=true;request()};
group('evMode',['Material','Stress','Temperature','Damage','Volume'].map(s=>'<button>'+s+'</button>'),i=>{
 if(i===4||viewMode===4){volumePlot=i===4;$('evMetric').selectedIndex=+volumePlot}
 select('evMode',i);viewMode=i;if(camera)camera.mode=i;
 const legend=$('evLegend');legend.hidden=!i;
 if(i){
  const [gradient,lo,hi]=[null,['#203452,#22d6cb,#ffda31,#fc3025','Unloaded','At limit'],['#daeeff,#3ab4ff,#94999c,#fe6915,#fff190','−150 °C','190 °C'],['#303d4e,#e76621,#ffe298','Intact','Detached'],['#3387ff,#868892,#ff7728','−15%','+15%']][i];
  legend.innerHTML='<b style="background:linear-gradient(90deg,'+gradient+')"></b><span>'+lo+'</span><span>'+hi+'</span>'
 }
 invalidate()
});select('evMode',0);
const options=arr=>arr.map((name,j)=>'<option value="'+j+'">'+name+'</option>').join('');
$('evMat').innerHTML=options(materialNames);$('evForm').innerHTML=options(formNames);
$('evMat').onchange=e=>{conf.mat=+e.target.value;regenerate()};
$('evForm').onchange=e=>{
 const prev=conf.form;conf.form=+e.target.value;
 if(conf.form===3){conf.travel=0;conf.outlet=88;conf.inlet=0}
 else{if(prev===3)conf.travel=15;conf.travel=Math.min(conf.travel,conf.form===0?21:35);conf.outlet=conf.inlet=0}
 updateUI();regenerate(goal,playing,true)
};
$('evReset').onclick=()=>{conf.seed=218;changeCase(selected,false)};
$('evReverse').onclick=()=>{[conf.inlet,conf.outlet]=[conf.outlet,conf.inlet];updateUI();regenerate()};
$('evUnload').onchange=e=>{conf.unload=+e.target.checked;regenerate()};
$('evSeed').onchange=e=>{conf.seed=clamp(Math.round(+e.target.value),0,999999);updateUI();regenerate()};
$('evDice').onclick=()=>{conf.seed=(conf.seed+1+Math.floor(Math.random()*999998))%1000000;updateUI();regenerate()};
$('evPin').onclick=()=>{
 if(!dead)return;
 pin=pin?null:{conf:{...conf},bonds:model.bonds.length,n:geo.n,rows:snapshots.map(s=>Array.from(s.r))};
 mark($('evPin'),!!pin);$('evPin').textContent=pin?'Unpin':'Pin run';
 graphDirty=true;request()
};
$('evPlay').onclick=play;
$('evStep').onclick=()=>seek(goal+1);
$('evStart').onclick=()=>seek(0);
$('evFirst').onclick=()=>seek(snapshots.at(-1)?.r[21]||0);
$('evSeek').oninput=e=>seek(+e.target.value);
$('evCut').onclick=()=>{if(camera){camera.section^=1;mark($('evCut'),!!camera.section);invalidate()}};
$('evRig').onclick=()=>{if(camera){camera.hide^=1;mark($('evRig'),!!camera.hide);invalidate()}};
$('evLight').onclick=()=>{aiming=!aiming;mark($('evLight'),aiming);el.classList.toggle('lamp',aiming)};
$('evHome').onclick=()=>{if(camera){camera={...geo.reset(),mode:viewMode,hide:camera.hide,section:camera.section};invalidate()}};
$('evWide').onclick=()=>{
 full=$('evMain').classList.toggle('wide');
 $('evWide').innerHTML=icon(full?'close':'wide');$('evWide').setAttribute('aria-label',full?'Exit expanded view':'Expand viewport');invalidate()
};
function relax(){settle=performance.now()+150;setTimeout(()=>{if(performance.now()>=settle)invalidate()},175);invalidate()}
function magnify(amount){if(camera){camera.zoom=clamp(camera.zoom*amount,.22,5);relax()}}
$('evMinus').onclick=()=>magnify(1/1.2);$('evPlus').onclick=()=>magnify(1.2);
el.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-180,180)*.0016))},{passive:false});
el.oncontextmenu=e=>e.preventDefault();
el.onpointerdown=e=>{
 if(!camera||grip)return;
 el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
 grip={id:e.pointerId,x:e.clientX,y:e.clientY,cam:{...camera},pan:e.shiftKey||e.button!==0};
};
el.onpointermove=e=>{
 if(!grip||e.pointerId!==grip.id)return;
 const {x,y,cam,pan}=grip,dx=e.clientX-x,dy=e.clientY-y;
 if(pan){camera.dx=clamp(cam.dx+dx/el.clientWidth,-1,1);camera.dy=clamp(cam.dy+dy/el.clientHeight,-1,1)}
 else if(aiming)camera.light=cam.light+dx*.011;
 else{camera.yaw=cam.yaw-dx*.008;camera.tilt=clamp(cam.tilt+dy*.007,.025,1.53)}
 invalidate()
};
el.onlostpointercapture=()=>{grip=null;invalidate()};
new ResizeObserver(()=>{graphDirty=true;invalidate()}).observe(el);
document.addEventListener('keydown',e=>{
 if(studio||document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&full)$('evWide').click();
 if(/INPUT|SELECT/.test(e.target.tagName))return;
 if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(goal+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1))}
 if(e.key==='0')$('evHome').click();
 if(e.key.toLowerCase()==='l')$('evLight').click()
});
$('toStudio').onclick=()=>{
 playingState(false);studio=true;document.body.classList.add('studio');
 if(!startedStudio){startedStudio=true;sync();selectTool(0);channel(0);movePanel();startGPU();build()}
 else{movePanel();queue()}
};
$('toEvents').onclick=()=>{
 run(false);studio=false;document.body.classList.remove('studio');graphDirty=true;invalidate()
};

function showMatrix(){
 if(!snapshots.length)return;
 if(playing)seek(tick);
 const r=snapshots[tick].r,prev=snapshots[Math.max(0,tick-1)].r;
 const tab=(headers,rows)=>'<div style="overflow:auto"><table><tr>'+headers.map(k=>'<th>'+k+'</th>').join('')+'</tr>'+rows.map(row=>'<tr>'+row.map(k=>'<td>'+k+'</td>').join('')+'</tr>').join('')+'</table></div>';
 const block=(label,html)=>'<h3>'+label+'</h3>'+html;
 const mat=materialNames[conf.mat];
 const names=['Opening','Shear','Crush','All failures'];
 const failAt=k=>snapshots.slice(0,tick+1).find(s=>s.r[k]>0)?.r[0]||'–';
 const all=snapshots.at(-1).r;
 let body='<p><strong>'+mat+' · '+formNames[conf.form]+' · seed '+conf.seed+'</strong><br>'+fmtN(geo.n)+' cells, '+fmtN(model.bonds.length)+' interfaces and '+model.missing+' missing interior cells. Each shared face carries force and torque until its bond fails.</p>';
 body+=tab(['Mode','This tick','Total','First tick'],[2,3,4,1].map((k,i)=>[names[i],fmtN(r[k]-prev[k]),fmtN(r[k]),failAt(k)]));
 body+=block('What changed',tab(['Response','Now','Start'],readings(r).map(([k,v],i)=>[k,v,readings(snapshots[0].r)[i][1]])));
 if(pin){
  const dif=Object.keys(pin.conf).filter(k=>pin.conf[k]!==conf[k]&&k!=='name');
  const describe=(cfg,key)=>key==='mat'?materialNames[cfg.mat]:key==='form'?formNames[cfg.form]:cfg[key];
  const p=pin.rows[tick];
  body+=block('Pinned comparison · tick '+tick,tab(['Parameter','Current','Pinned'],[...dif.map(k=>[k,describe(conf,k),describe(pin.conf,k)]),['Broken',percent(r[1]/model.bonds.length),percent(p[1]/pin.bonds)],['Fragments',fmtN(r[5]),fmtN(p[5])],['Largest',percent(r[6]/geo.n),percent(p[6]/pin.n)],['Free ΔV',signed(r[11]),signed(p[11])]]))
 }
 body+=block('Expansion and contraction',tab(['Source','Mean linear strain'],[['Solid matrix',signed(r[25])],['Air in pores',signed(r[26])],['Freezing water',signed(r[27])],['Pore collapse',signed(r[28])],['Combined',signed(r[29])]])+
 '<p>'+fmtN(r[30])+' cells contract and '+fmtN(r[31])+' expand by at least 0.01% in volume. Volume colours show the local change each cell would prefer if unconstrained. The chart averages those volume changes after cubing each cell’s linear scale.</p>');
 body+=block('How a bond fails','<p>Opening, sliding and compression each contribute to a combined failure index. Above 1, damage accumulates. The largest contribution at separation determines the failure mode. Stress colours show the highest index touching each cell during this tick. Damage shows the fraction of its bonded area that has separated.</p><p>A fragment is a connected group of cells, including an isolated cell. Neighbouring fragments can stay in contact. A crack can form long before a chunk comes loose.</p>');
 body+=block(mat+' response table',tab(['°C','Free strain','Stiffness','Failure strain','Ice'],curves[conf.mat].map(([t,d,k,s,f])=>[t,signed(d),k+'×',s+'×',percent(f)])));
 body+='<p>These illustrative values are interpolated into 1,025 rows. Heat spreads across intact faces. Cracks expose fresh surfaces. Air changes the pore fraction and removes some interior cells. Wet pores can freeze and swell while the solid contracts. Compression can permanently close pores.</p>';
 body+=block('Reading the experiment','<p>The stacked chart counts failed bonds as a share of all original bonds. The dashed line follows the selected metric for a pinned run. In the volume chart the centre line is zero and both runs share the same scale. Free ΔV averages each cell’s preferred volume change before constraints. It can be positive even as a press shortens the specimen.</p><p>The press moves by a fraction of beam length or sample height. A stationary press still constrains expansion. Column ends are guided. Shell loading assumes sealed ends and a signed pressure difference. A path of failed bonds through the wall allows pressure to decay. The burst comes from internal pressure.</p>');
 body+=block('Scope and timing','<p>This is a qualitative model of bonded cells. The grains, cold response, gas expansion and damage thresholds are illustrative. Time, force and pressure use simulation units. Contact uses sphere proxies, so visible facets can overlap. The solver omits explicit gas flow, chemistry and shock propagation. The material studio runs its own mineral and lava model.</p>'+
 '<p>'+all[0]+' ticks solved · eight mechanical substeps per tick · '+fmtN(geo.count/3)+' triangles. '+(deviceGPU?'WebGPU keeps static geometry resident and streams changed poses. '+(Number.isFinite(deviceGPU.ms)?'Last timed render pass took '+deviceGPU.ms.toFixed(2)+' ms. The solver, shadow preparation and uploads are excluded.':''):'WebAssembly SIMD draws this view. Motion uses a lower resolution and stills refine when you stop.')+'</p>');
 body+=block('Try opposing strains','<p>Freeze timber at 68% saturation with a stationary press. In this example the dry matrix contracts while water in the pores freezes. Compare the local colours with the average free volume change and the number of broken bonds.</p><button id="evBalance">Load 68% saturation test</button>');
 $('evTitle').textContent='Event matrix · tick '+tick;$('evBody').innerHTML=body;$('evDialog').showModal();$('evDialog').scrollTop=0;
 $('evBalance').onclick=()=>{$('evDialog').close();balanceTest()};
}
$('evMatrix').onclick=$('evDetail').onclick=showMatrix;
const columns='tick broken opening shear crush fragments largestCells groupsOfFourOrMore meanTempC frozenPoreFraction porosity freeVolumeChange peakIndex effectivePressure ventFraction pressDepth pressReaction motionIndex poreLoss shellRadiusRatio middleOffset firstBreak pressFraction plasticCompaction brokenArea matrixStrain airStrain frostStrain compactionStrain meanFreeStrain contractingCells expandingCells'.split(' ');
function csv(rows){return columns.join(',')+'\n'+rows.map(row=>Array.from(row).slice(0,columns.length).join(',')).join('\n')+'\n'}
$('evSave').onclick=async()=>{
 if(!dead)return;
 if(playing)seek(tick);
 const btn=$('evSave'),label=btn.innerHTML,token=serial;
 btn.disabled=true;btn.textContent='Packing…';
 try{
  const a=el.clientWidth,b=el.clientHeight,k=Math.min(2560/Math.max(a,b),Math.sqrt(4120000/(a*b)));
  const still=document.createElement('canvas');size(still,Math.floor(a*k),Math.floor(b*k));
  still.getContext('2d').putImageData(imageAt(still.width,still.height),0,0);
  const enc=s=>new TextEncoder().encode(s);
  const run={version:'0.3',units:'Illustrative. Loads and time are in model units. Pressure inputs are divided by 100 in the solver.',config:conf,material:materialNames[conf.mat],geometry:formNames[conf.form],camera,tick,cells:geo.n,bonds:model.bonds.length,omitted:model.missing,thermalTable:curves[conf.mat],thermalTableColumns:['tempC','strain','stiffness','failureStrain','ice'],reference:pin?{config:pin.conf,bonds:pin.bonds,cells:pin.n}:null};
  const files=[['run.json',enc(JSON.stringify(run,null,2))],['history.csv',enc(csv(snapshots.map(s=>s.r)))],
  ['bonds.csv',enc('id,cellA,cellB,area,failureTickOrZero\n'+model.bonds.map(({a,b,area},i)=>[i,a,b,area,dead[i]].join(',')).join('\n'))],
  ['cells.csv',enc('id,x,y,z,scale,qx,qy,qz,qw,tempC,stressIndex,damage,ice,restX,restY,restZ,tint\n'+model.particles.map((_,i)=>i+','+snapshots[tick].poses.subarray(i*16,i*16+16).join(',')).join('\n'))]];
  if(pin)files.push(['reference.csv',enc(csv(pin.rows))]);
  files.push(['specimen.png',new Uint8Array(await (await asPNG(still)).arrayBuffer())]);
  download(zipFiles(files),'Matter-Lab-'+run.material+'-'+run.config.seed+'-t'+run.tick+'.zip')
 }catch(e){console.error(e);status('Could not pack this run. Please try again.')}
 finally{btn.innerHTML=label;btn.disabled=!dead;if(token===serial)invalidate()}
};
updateUI();
function balanceTest(){
 if(studio)$('toEvents').click();
 selected=0;conf={...newExperiment(0),travel:0,wet:68};
 updateUI();$('evMode').children[4].click();regenerate(stopTick,false,true,true)
}
try{
 sim=eventEngine(castBytes);startMeshGPU();
 if(location.hash==='#balance')balanceTest();else regenerate(171,false,true,true);
 addEventListener('hashchange',()=>{if(location.hash==='#balance')balanceTest()})
}
catch(e){console.error(e);status('Fracture lab needs WebAssembly SIMD. The surface studio is still available.')}

