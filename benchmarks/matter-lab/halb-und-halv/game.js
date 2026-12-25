const imgs={},reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let fade=false,stance=0,yaw=0,px=0,pz=0,peg=0;
let chef=180,lift=0,returnMode='ready',pose=0,lowering=false;
let bun,kitchen,mode='init',slide=0,drop=0,stroke=0,angle=0,d=0,blade=0,hand=0,zoom=1,rx=0,ry=0,panX=0,panY=0;
let record=Array(8).fill(null),gameSeed=218,variant=false,round=0,drag=null,split,profile,work=0,ounces=false,mobile,cx;
let audioContext,noise,muted=false,toastTimer,dirty=false;
const amount=g=>ounces?(g/28.349523125).toFixed(3):g.toFixed(1);
const fmt=g=>amount(g)+(ounces?' oz':' g'),pad=n=>String(n).padStart(2,'0'),won=()=>record.every(x=>x!==null);
const $=id=>document.getElementById(id),rad=Math.PI/180;
const setIcon=(id,icon,title)=>{
 $(id).querySelector('use').setAttribute('href','#i-'+icon);$(id).title=title;$(id).setAttribute('aria-label',title)
};
function msg(s){
 clearTimeout(toastTimer);$('status').textContent=s;
 toastTimer=setTimeout(()=>$('status').textContent='',2600);
}
// Short, event-driven foley. All envelopes are one-shot.
function initAudio(){
 if(muted)return;
 try{
 if(!audioContext){
   audioContext=new AudioContext();
   const sr=audioContext.sampleRate;noise=audioContext.createBuffer(1,sr,sr);
   const buf=noise.getChannelData(0);for(let i=0;i<sr;i++)buf[i]=Math.random()*2-1;
 }
 if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
 }catch{}
}
function sound(f0,f1,gain,length,delay=0,filter=false){
 const a=audioContext;
 if(muted||!a||!noise)return;
 const src=filter?a.createBufferSource():a.createOscillator(),vol=a.createGain(),start=a.currentTime+delay;
 let node=src;
 if(filter){
   src.buffer=noise;node=a.createBiquadFilter();node.type='bandpass';node.Q.value=filter;src.connect(node)
 }
 node.frequency.setValueAtTime(f0,start);
 node.frequency.exponentialRampToValueAtTime(f1,start+length);
 vol.gain.setValueAtTime(.00001,start);vol.gain.linearRampToValueAtTime(gain,start+Math.min(length*.16,.017));vol.gain.exponentialRampToValueAtTime(.00001,start+length);
 node.connect(vol);vol.connect(a.destination);src.start(start);src.stop(start+length+.01);
}
function updateTitle(){
 if(!bun)return;
 const el=$('name');
 el.style.fontSize='';
 const maxW=mobile?Math.min(cx*.954,innerWidth*.857-$(mode==='result'?'verdict':'aim').offsetWidth):innerWidth*.213;
 
 const range=document.createRange();range.selectNodeContents(el);
 const real=range.getBoundingClientRect().width;
 if(real>maxW)el.style.fontSize=parseFloat(getComputedStyle(el).fontSize)*(maxW/real)+'px'
}
function progress(){
 $('round').textContent=pad(round+1);
 $('progress').innerHTML=record.map((x,i)=>'<span class="'+(i===round?'now':x!==null?'done':'')+'"></span>').join('');
}
function openPanel(tray){
 if(mode==='slicing'||mode==='init')return;
 drag=null;$('tray').hidden=!tray;$('instructions').hidden=tray;
 $('panel').showModal();$('panel').scrollTop=0
}
function openTray(){
 if(mode==='slicing'||!bun)return;
 const valid=record.filter(x=>x!==null);
 $('traytag').textContent=won()?'Batch complete':'Choose a pastry';
 $('traytitle').textContent=won()?'The weigh-in':'The pastry tray';
 $('score').textContent=valid.length?valid.length+' of 8 cut. Average best difference '+fmt(valid.reduce((a,b)=>a+b,0)/valid.length)+'.':'One cut per pastry. Your best attempt counts.';
 $('picker').replaceChildren();
 list.forEach((kind,i)=>{
   const b=document.createElement('button'),image=surface(220);
   const src=textureFor(kind,gameSeed+521*kind,false);
   image.getContext('2d').drawImage(src,0,0,220,220);
   b.className='pick'+(i===round?' selected':'');b.append(image,document.createTextNode(recipes[kind][0]));
   const info=document.createElement('span');info.textContent=record[i]===null?'No cut':fmt(record[i]);b.append(info);
   b.onclick=()=>{$('panel').close();loadRound(i).catch(fatal)};$('picker').append(b);
 });
 $('fresh').textContent='New batch';
 $('fresh').onclick=()=>{
   if(!won()&&valid.length&&$('fresh').textContent==='New batch'){$('fresh').textContent='Reset this batch?';return}
   gameSeed=(Math.random()*0x7fffffff)|0;variant=true;record.fill(null);$('panel').close();loadRound(0).catch(fatal);
 };
 openPanel(true)
}
$('help').onclick=()=>openPanel(false);$('close').onclick=()=>$('panel').close();
$('panel').onclick=e=>{if(e.target===$('panel')){
 const box=$('panel').getBoundingClientRect();
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)$('panel').close()
}};
$('batch').onclick=openTray;
$('sound').onclick=()=>{
 muted=!muted;
 setIcon('sound',muted?'muted':'sound',muted?'Enable sound (M)':'Mute sound (M)');
 try{localStorage.setItem('halv.mute',muted?'1':'0')}catch{}
 if(!muted){initAudio();sound(800,960,.05,.068)}
};
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{msg('Full screen is unavailable here.')}};
document.addEventListener('fullscreenchange',()=>setIcon('full',document.fullscreenElement?'collapse':'full',document.fullscreenElement?'Exit full screen (F)':'Full screen (F)'));
const state=()=>({chef,fade,stance,yaw,px,pz,peg,midY:(bun?.peak??0)*.45,lift,angle,d,drop,blade,slide,stroke,hand,zoom,rx,ry,panX,panY,kind:bun?.kind,mode,work});
function draw(){
 if(!bun)return;
 const s=state();kitchen.draw(s);
 if(mode==='saw'){
   const [x,y]=strokeAxis(s,kitchen.project,innerWidth,innerHeight);
   $('strokeArrow').style.transform='rotate('+Math.atan2(y,x)+'rad)'
 }
}
function redraw(){if(!dirty){dirty=true;requestAnimationFrame(()=>{dirty=false;draw()})}}
const hints={
 ready:['Pick up knife','Click to inspect · Drag to turn','Right-drag to slide pastry'],
 aim:['Start cut','Drag to position · Click to start','Scroll or right-drag to angle'],
 saw:['','Move along the blade','Or alternate ↑ and ↓'],
 release:['Lift & weigh','Click to lift the knife','Release both halves'],
 result:['','Pick up either half','R to try again'],
 hand:['Put down','Drag to rotate · Scroll to zoom','Right-drag to pan']
};
function hud(){
 const unit=ounces?'oz':'g';
 $('game').dataset.state=mode;
 $('units').innerHTML='<span class="'+(!ounces?'selected':'')+'">g</span> <span class="'+(ounces?'selected':'')+'">oz</span>';
 let result=mode==='result'||(mode==='hand'&&hand!==2);
 $('poses').hidden=hand!==2;
 $('inspect').hidden=mode!=='ready';
 $('fade').hidden=mode!=='aim';
 $('fade').setAttribute('aria-pressed',String(fade));
 $('fade').querySelector('span').textContent=fade?'Show knife':'Fade knife';
 $('inspect').disabled=lowering;
 $('settings').hidden=!!hand;
 $('yawControl').hidden=mode!=='aim';
 $('chefHeight').disabled=$('stance').disabled=['saw','release','splitting','result'].includes(mode);
 $('settings').hidden=!!hand||$('stance').disabled;
 showYaw();
 $('batch').disabled=lowering;
 $('cut').disabled=lowering;
 $('game').dataset.held=hand===2?'whole':hand?'piece':'none';
 for(const e of $('poses').querySelectorAll('[data-pose]'))e.setAttribute('aria-pressed',String(+e.dataset.pose===pose));
 $('displays').inert=!result;
 $('displays').classList.toggle('on',result);
 $('verdict').hidden=!result;$('aim').hidden=result;
 $('total').textContent=fmt(bun.grams);$('target').textContent=fmt(bun.grams/2);
 $('retry').hidden=mode==='ready'||mode==='hand';
 $('next').hidden=mode!=='result';
 $('lower').hidden=true;
 $('cut').hidden=['saw','result','splitting'].includes(mode);
 $('saw').hidden=mode!=='saw';
 if(hints[mode]){
   const touch=matchMedia('(pointer:coarse)').matches;
   let [task,a,b]=hints[mode];
   if(touch){
     if(mode==='ready'){a='Tap to inspect · Drag to turn';b='Two fingers to slide'}
     if(mode==='aim'){a='Drag knife to position';b='Tap to start'}
     if(mode==='saw'){a='Swipe along the blade';b='Follow the arrow'}
     if(mode==='release'){a='Tap to lift';b='Weigh both halves'}
     if(mode==='result')b='Tap ↻ to retry';
     if(mode==='hand'){a='Drag to rotate';b='Pinch to zoom'}
   }
   if(hand===2){task='Put on board';a=touch?'Drag to turn':'Drag to turn · Scroll to zoom';b=touch?'Pinch to zoom':'Right-drag to pan'}
   $('task').textContent=task;$('moveHint').textContent=a;$('rotateHint').textContent=b;
   $('cut').querySelector('use').setAttribute('href',mode==='hand'?'#i-close':'#i-knife')
 }
 if(split&&result){
    const {negative:l,positive:r}=split;
    const diff=Math.abs(l-r);
    const tenths=Math.round(1000*l/(l+r));
    $('percent').textContent=(tenths/10).toFixed(1)+'% / '+((1000-tenths)/10).toFixed(1)+'%';
    $('diff').textContent=fmt(diff);
    for(const [id,m] of [['devL',l],['devR',r]]){
      const delta=m-(l+r)/2;
      $(id).textContent=+amount(Math.abs(delta))===0?'On target':(delta<0?'−':'+')+fmt(Math.abs(delta));
    }$('m0').textContent=amount(l);$('m1').textContent=amount(r);
    $('rating').textContent=diff<.05?'Exactly even.':diff<.5?'Within half a gram.':diff<2?'Beautifully close.':diff<5?'A crumb away.':diff<10?'Close enough for coffee.':'One for the chef.';
    for(let el of document.querySelectorAll('.meter small'))el.textContent=unit;
    $('left').classList.toggle('active',hand===-1);$('right').classList.toggle('active',hand===1);
    $('readout').textContent='Left '+fmt(l)+', right '+fmt(r)+'. Difference '+fmt(diff);
 }
 $('engine').textContent='Residen3d · Matter Lab   /   '+bun.volume.stats.voxels.toLocaleString('en-US')+' voxels · '+bun.volume.stats.gasCells.toLocaleString('en-US')+' gas cells · '+(bun.volume.stats.porosity*100).toFixed(1)+'% internal void. Simulated masses calibrated to the stated whole weight.';
 progress();updateTitle();
}
let animation=0,roundLoading=false;
function reset(){
 animation++;fade=false;mode='ready';lowering=false;pose=lift=0;panX=panY=rx=ry=0;zoom=1;hand=slide=drop=stroke=work=0;blade=bun.peak+.07;d=-.126;peg=0;split=profile=drag=null;
 $('status').textContent='';hud();draw()
}
async function loadRound(n){
 if(mode==='init'&&roundLoading)return;roundLoading=true;
 mode='init';animation++;drag=null;$('loader').hidden=false;
 round=n;const k=list[n],R=recipes[k],seed=gameSeed+k*521;
 if(bun){
   bun.rim.width=bun.tex.width=1;
   bun.garnish=null;bun.shell=null;bun.volume=null;bun.model=null;bun=null;
 }
 const baked=await bake(k,seed,false,R[3]);
 kitchen.serve(baked);bun=baked;
 $('flag').className=R[1];$('origin').textContent=R[1];$('name').textContent=R[0];$('flavour').textContent=R[2];
 angle=variant?rand32(seed)()*TAU:0;px=pz=yaw=0;
 reset();roundLoading=false;$('loader').hidden=true
}
function resize(){mobile=innerWidth/innerHeight<=1.15;cx=innerWidth/2;if(kitchen){kitchen.resize();redraw();updateTitle()}}
function fatal(e){console.error(e);$('loader').hidden=false;$('loader').querySelector('span').textContent=String(e.message||e);$('loader').querySelector('i').hidden=true}
function setHeight(h){
 chef=clamp(Math.round(Number(h)||180),140,220);
 $('chefHeight').value=chef;
 $('heightValue').textContent=chef+' cm';
 $('chefHeight').style.setProperty('--fill',((chef-140)*1.25)+'%');
 $('chefHeight').setAttribute('aria-valuetext',chef+' centimetres');
 if(bun)redraw()
}
$('chefHeight').oninput=e=>setHeight(e.target.value);
$('chefHeight').onpointerup=e=>{if(e.pointerType==='mouse')e.target.blur()};
$('chefHeight').ondblclick=()=>setHeight(180);
function signedSlider(id,v,label,desc){
 const input=$(id),p=50+50*v/Number(input.max);
 input.value=v;input.setAttribute('aria-valuetext',desc);
 input.style.setProperty('--lo',Math.min(p,50)+'%');input.style.setProperty('--hi',Math.max(p,50)+'%');
 $(id==='stance'?'stanceValue':'yawValue').textContent=label
}
function setStance(cm){
 stance=clamp(Math.round(cm),-50,50);
 const desc=stance?Math.abs(stance)+' cm '+(stance<0?'left':'right'):'Centre';
 signedSlider('stance',stance,stance?(stance<0?'L ':'R ')+Math.abs(stance)+' cm':'Centre',desc);
 if(bun)redraw()
}
function showYaw(){
 const deg=Math.round(yaw/rad*10)/10;
 signedSlider('knifeYaw',deg,(deg>0?'+':'')+deg+'°',Math.abs(deg)+' degrees'+(deg<0?' left':deg>0?' right':''))
}
for(const id of ['stance','knifeYaw']){
 const input=$(id),setter=id==='stance'?setStance:deg=>turnKnife(deg*rad);
 input.oninput=()=>setter(Number(input.value));
 input.onpointerup=e=>{if(e.pointerType==='mouse')input.blur()};
 input.ondblclick=()=>setter(0)
}
async function start(){
 setHeight(180);setStance(0);
 try{muted=localStorage.getItem('halv.mute')==='1'}catch{}
 if(muted)setIcon('sound','muted','Enable sound (M)');
 await Promise.all(Object.entries(assets).map(async([name,url])=>{const i=imgs[name]=new Image();i.src=url;await i.decode()}));
 resize();kitchen=createKitchen($('bench'));
 await loadRound(0);
 window.addEventListener('resize',resize);
 if(location.hash==='#qa')window.testing={loadRound,state,experiment:{action,saw,focusHalf,draw,setBlade:x=>d=x,rotate:t=>angle=t},stats:()=>bun.volume.stats,error:()=>kitchen.error(),set:o=>{
   if(o.chef!=null)setHeight(o.chef);
   if(o.stance!=null)setStance(o.stance);
   if(o.fade!=null)fade=o.fade;
   if(o.peg!=null)peg=o.peg;
   if(o.yaw!=null)yaw=o.yaw;
   if(o.px!=null)px=o.px;
   if(o.pz!=null)pz=o.pz;
   if(o.angle!=null)angle=o.angle;
   if(o.d!=null)d=o.d;
   if(o.slide!=null){slide=o.slide;const f=cuttingFrame(state());split=bun.model.split(f.nx,f.nz,d);kitchen.split(bun,f.theta,d,split);}
   if(o.drop!=null)drop=o.drop;
   if(o.ry!=null)ry=o.ry;
   if(o.rx!=null)rx=o.rx;
   if(o.hand!=null){hand=o.hand;lift=+!!hand;}
   if(o.zoom!=null)zoom=o.zoom;
   if(o.blade!=null)blade=o.blade;
   mode=hand?'hand':slide?'result':drop?'aim':'ready';hud();draw();
 },split:()=>split,point:p=>kitchen.project(p),axis:()=>strokeAxis(state(),kitchen.project,innerWidth,innerHeight),frame:()=>cuttingFrame(state())}
}
start().catch(fatal);
