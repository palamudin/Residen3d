const $=id=>document.getElementById(id);
const core=groundCore(wasm),cv=$('cv'),cam=groundCam(),d2r=Math.PI/180;
let gpu,mat=0,historyCount=1,mode=2,split=.5,dirty=0,pending=0,existing=-1,busy=false;
const presets=[[.06,1.54,1.01],[-.79,.60,.993],[-1.33,.175,1.10]];
function fail(e){console.error(e);window.error=e.message;$('msg').textContent=e.message;$('msg').hidden=false;$('status').textContent='Renderer unavailable'}
function choose(name,n){Array.from($(name).children).forEach((b,i)=>{b.classList.toggle('active',n===i);b.setAttribute('aria-pressed',String(i===n))})}
function listen(name,fn){Array.from($(name).children).forEach((b,i)=>b.onclick=()=>fn(i))}
function request(change=0){
 dirty=Math.max(change,dirty);
 if(!pending&&gpu&&!busy)pending=requestAnimationFrame(()=>{pending=0;try{draw()}catch(e){fail(e)}})
}
function camera(k){
 [cam.yaw,cam.tilt,cam.zoom]=presets[k];choose('views',k);request()
}
function channel(){
 let n=+$('inspect').value;
 const labels={1:'Loose   →   Dense',3:'−40 mm      /      0      /      +40 mm',11:'Less air   →   More air',12:'0    /    6    /    12+ cells'};
 $('legend').hidden=!labels[n];$('legend').textContent=labels[n]||'';
 $('legend').style.background=n===3?'linear-gradient(100deg,#1872c8,#333941,#b3620b)':'linear-gradient(100deg,#10446c,#136e70,#a44620)';
 if(n===12&&mode!==2){mode=2;choose('modes',2)}
 request()
}
function setMode(k){
 mode=k;choose('modes',k);
 if(k!==2&&+$('inspect').value===12)$('inspect').value='0';
 channel()
}
function applyMat(k){mat=k;choose('materials',k);$('note').textContent=grounds[mat][2];request(2)}
function pass(k){historyCount=k;choose('passes',k);request(2)}
function reset(){
 $('azimuth').value=-116;$('pressure').value=120;$('pattern').value=3;$('probe').checked=false;$('level').value=-10;$('inspect').value=0;split=.5;
 camera(1);setMode(2);pass(1);applyMat(0)
}
function stats(){
 const m=core.stats;
 $('rut').textContent=Math.max(0,m[6]).toFixed(1)+' mm';
 $('ridge').textContent=Math.max(0,m[7]).toFixed(1)+' mm';
 $('pores').textContent=Math.max(0,m[22]).toFixed(2)+' L';
 // Subtract actual stored water from the total void volume after compression.
 let height=0;
 for(let i=0;i<core.field.length;i+=8)height+=core.field[i];
 $('air').textContent=(100*Math.max(0,m[5]-m[1]/(height*.000125))).toFixed(1)+'%';
}
function draw(){
 const ratio=Math.min(2,devicePixelRatio,2400/Math.max(1,cv.clientWidth),1600/Math.max(1,cv.clientHeight));
 const w=Math.max(2,Math.round(cv.clientWidth*ratio)),h=Math.max(2,Math.round(cv.clientHeight*ratio));
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const pressure=+$('pressure').value;
 const changed=dirty===2,relight=dirty>=1,newAtlas=existing!==mat;
 if(changed){
  core.reset(mat,218,grounds[mat][1][10],0);
  const path=groundSample(+$('pattern').value);
  for(let k=0;k<historyCount;k++){groundApply(core,path,pressure);core.w.relax(18)}
 }
 cam.az=+$('azimuth').value*d2r;cam.elev=.40;cam.mode=+$('inspect').value;
 cam.dy=-.012;
 groundCamera(core,cam,w,h,mat,pressure);
 if(relight)core.w.refresh(1);
 if(changed)stats();
 const divider=mode===0?w+1:mode===1?split*w:-1;
 core.cam.set([core.stats[19],divider,28+(+$('level').value)/5,cam.mode===12?1:0],40);
 gpu.draw({newAtlas,changed,relight,dense:mode===3,probe:$('probe').checked});
 $('grab').hidden=mode!==1;$('grab').style.left=split*100+'%';$('grab').setAttribute('aria-valuenow',Math.round(split*100));
 $('zoom').textContent=Math.round(cam.tilt/d2r)+'°   /   '+Math.round(cam.zoom*100)+'%';
 $('adjust').hidden=!$('probe').checked;
 $('kpa').textContent=pressure+' kPa';$('mm').textContent=(+$('level').value>0?'+':'')+$('level').value+' mm';$('degree').textContent=$('azimuth').value+'°';
 $('draws').textContent=mode===3?'74,490 triangles':'1 screen triangle';
 const b=gpu.transferred;
 $('packet').textContent=(b<1024?b+' B':b>1048576?(b/1048576).toFixed(2)+' MiB':(b/1024).toFixed(1)+' KiB')+' sent';
 $('explain').textContent=['A flat slab carries the same material, lighting and surface normals.','Move the divider to compare flat depth with the physical surface.','The shader finds the first hit in the ground field. Fine grains affect shading only.','The indexed reference uses the same field and diagonal as the shader.'][mode];
 $('frame').textContent=w+' × '+h+'   ·   seed 218   ·   '+gpu.steps+' refit'+(gpu.steps===1?'':'s');
 $('status').textContent='WebGPU  /  192² field';
 dirty=0;existing=mat;$('msg').hidden=true;
}
async function bench(){
 if(!gpu||busy)return;
 if(pending){cancelAnimationFrame(pending);pending=0}
 draw();
 busy=true;
 const res=$('results');res.showModal();$('comparison').textContent='';$('run').textContent='Warming up both renderers…';$('bench').disabled=true;
 const original=core.cam.slice();
 core.cam[29]=0;core.cam[41]=-1;core.cam[43]=0;
 const values=[[],[]];
 try{
  await gpu.device.queue.onSubmittedWorkDone();
  for(let i=0;i<9;i++){
   if(!res.open)return;
   if(i>=2)$('run').textContent='Measuring pair '+(i-1)+' of 7…';
   for(const j of [i%2,1-i%2]){
    const t=await gpu.sample(!!j);
    if(i>=2)values[j].push(t)
   }
  }
  const median=values.map(a=>a.sort((a,b)=>a-b)[3]);
  $('run').textContent=grounds[mat][0]+' · '+cv.width+' × '+cv.height+' · '+(gpu.timed?'GPU render pass':'CPU submit to GPU completion');
  $('comparison').innerHTML='<table><tr><th>Method</th><th>Triangles</th><th>Median</th></tr>'+['Relief','Indexed mesh'].map((s,i)=>'<tr><td>'+s+'</td><td>'+(i?'74,490':'1')+'</td><td>'+(median[i]>0?median[i].toFixed(3)+' ms':'Below timer resolution')+'</td></tr>').join('')+'</table>';
 }catch(e){$('run').textContent=e.message}
 finally{core.cam.set(original);busy=false;$('bench').disabled=false;request()}
}
function bind(){
 grounds.forEach(([name,_,description],id)=>{
  const b=document.createElement('button');b.title=description;
  const chip=document.createElement('canvas');chip.className='dot';chip.width=chip.height=32;
  const c=chip.getContext('2d'),pic=c.createImageData(32,32);
  let seed=(id+1)*1237;
  for(let i=0;i<1024;i++){
   seed=(seed*16807)%2147483647;const a=seed/2147483647;
   for(let j=0;j<3;j++)pic.data[4*i+j]=groundColors[id][j]*(146+144*a);
   pic.data[i*4+3]=255
  }
  c.putImageData(pic,0,0);b.append(chip,name);$('materials').appendChild(b)
 });
 listen('materials',applyMat);listen('views',camera);listen('passes',pass);listen('modes',setMode);
 $('reset').onclick=reset;$('bench').onclick=bench;$('close').onclick=()=>$('results').close();
 $('inspect').onchange=channel;$('pattern').onchange=()=>request(2);$('pressure').oninput=()=>request(2);
 $('level').oninput=$('probe').onchange=()=>request();$('azimuth').oninput=()=>request(1);
 let down=null;
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY,cam.yaw,cam.tilt]};
 cv.onpointermove=e=>{if(!down||!cv.hasPointerCapture(e.pointerId))return;
  cam.yaw=down[2]-(e.clientX-down[0])*.009;cam.tilt=Math.min(1.57,Math.max(.04,down[3]+(e.clientY-down[1])*.006));choose('views',-1);request()
 };
 cv.onlostpointercapture=()=>{down=null};
 cv.addEventListener('wheel',e=>{e.preventDefault();cam.zoom=Math.min(5,Math.max(.45,cam.zoom*Math.exp(-.001*e.deltaY)));choose('views',-1);request()},{passive:false});
 cv.ondblclick=()=>camera(1);
 const drag=$('grab'),set=n=>{split=Math.min(.8,Math.max(.2,n));request()};
 drag.onpointerdown=e=>drag.setPointerCapture(e.pointerId);
 drag.onpointermove=e=>{if(drag.hasPointerCapture(e.pointerId))set((e.clientX-cv.getBoundingClientRect().left)/cv.clientWidth)};
 drag.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();set(split+(e.key==='ArrowRight'?.02:-.02))}};
 new ResizeObserver(()=>request()).observe(cv)
}
(async()=>{
 bind();reset();gpu=await renderer(cv,core);
 draw();await gpu.device.queue.onSubmittedWorkDone();window.ready=true
})().catch(fail);
