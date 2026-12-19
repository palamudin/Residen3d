const panel=$('lights'),settings=document.querySelector('aside'),mobilePanel=matchMedia('(max-width:790px)');
function movePanel(){
 const floating=stage.classList.contains('wide')||mobilePanel.matches;
 (floating?stage:settings).append(panel);
 for(const s of settings.querySelectorAll(':scope > section'))s.hidden=!floating&&!panel.hidden;
 stage.classList.toggle('withLights',!panel.hidden);
 if(!panel.hidden)settings.scrollTop=0;
 resize();
}
mobilePanel.addEventListener('change',movePanel);
function lightPanel(state){
 panel.hidden=!state;mark($('lampBtn'),state);$('lampBtn').setAttribute('aria-expanded',String(state));
 if(state){hideInspect();if(![0,11].includes(cam.channel))channel(0)}
 movePanel();
}
$('lampBtn').onclick=()=>lightPanel(panel.hidden);
$('backMaterial').onclick=()=>lightPanel(false);
$('aim').onclick=()=>selectTool(tool===1?0:1);
$('isolate').onclick=()=>channel(cam.channel===11?0:11);
const sliders=[
 ['cameraLight','exposure','Exposure',-35,30,' EV'],
 ['keyLight','angle','Azimuth',-180,180,'°'],['keyLight','elev','Elevation',3,87,'°'],
 ['keyLight','size','Source size',1,100,'%'],['keyLight','key','Intensity',0,250,'%'],
 ['bounceLight','fill','Fill light',0,200,'%'],['bounceLight','rim','Rim light',0,200,'%'],
 ['bounceLight','gi','Indirect light',0,300,'%'],['bounceLight','mirror','Floor reflection',0,180,'%'],
 ['bounceLight','glow','Lava glow',0,200,'%']
];
function rigSync(){
 select('rigs',rig.tint);
 for(const [,k,,, ,suffix] of sliders){
   const v=k==='angle'?Math.round(Math.atan2(Math.sin(rig.angle),Math.cos(rig.angle))*180/Math.PI):Math.round(rig[k]);
   updateSlider('light_'+k,suffix,v);
   if(k==='exposure')$('light_exposureOut').textContent=(v>0?'+':'')+(v/10).toFixed(1)+suffix
 }
}
for(const [parent,k,title,lo,hi] of sliders){
 const el=document.createElement('div');el.className='control';
 const id='light_'+k;
 el.innerHTML='<div class="row"><label for="'+id+'">'+title+'</label><output id="'+id+'Out" for="'+id+'"></output></div><input type="range" id="'+id+'" min="'+lo+'" max="'+hi+'">';
 $(parent).append(el);
 $(id).oninput=e=>{sliding=true;rig[k]=+e.target.value*(k==='angle'?Math.PI/180:1);rigSync();if(![0,11].includes(cam.channel))channel(0);queue()};
 $(id).onchange=$(id).onblur=()=>{if(sliding){sliding=false;queue()}};
}
function chooseRig(i){rig={...rigs[i]};rigSync();if(![0,11].includes(cam.channel))channel(0);queue()}
group('rigs',rigs.map(k=>'<button><b aria-hidden="true"></b>'+k.name+'</button>'),chooseRig);
$('rigReset').onclick=()=>chooseRig(rig.tint);
$('freeze').onclick=()=>run(paused);
aa.onchange=queue;rigSync();
if(!studioCore){$('lampBtn').hidden=true;$('frameSize').disabled=true}
startGPU();
