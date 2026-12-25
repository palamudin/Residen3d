// A cut has four discrete transitions. The clock can animate a lift, never a stroke.
const boardEl=$('bench'),fingers=new Map();
let lastX=0,lastY=0,prevX=null,prevY=null,pinch=0,lastNoise=0,lastTap=0;
function animate(duration,fn,finish){
 const key=++animation,begin=performance.now();
 function tick(t){
   if(key!==animation)return;
   const a=reduce?1:sat((t-begin)/duration);
   fn(a);redraw();
   if(a===1)finish?.();else requestAnimationFrame(tick)
 }
 tick(begin);
}
function liftKnife(){
 if(mode!=='ready')return;
 initAudio();sound(680,1550,.056,.19,0,3.8);
 mode='aim';blade=bun.peak+.064;stroke=0;hud();
 animate(390,p=>drop=area(p,1))
}
function engage(){
 if(mode!=='aim')return;
 const {theta,nx,nz}=cuttingFrame(state());
 const proposed=bun.model.split(nx,nz,d);
 if(Math.min(proposed.negative,proposed.positive)<.36){msg('Move the blade farther over the pastry.');return}
 profile=cutProfile(bun,theta,d);if(profile.hi<2){msg('The blade missed the pastry.');return}
 split=proposed;kitchen.split(bun,theta,d,split);
 animation++;mode='saw';drop=1;work=0;prevX=prevY=null;blade=profile.depth(0);
 $('saw').querySelector('i').style.width='0%';$('pct').textContent='Saw along the blade';
 hud();redraw();initAudio();sound(1357,754,.075,.155,0,1.39);
}
function saw(dz){
 if(mode!=='saw')return;
 const before=stroke;
 stroke=clamp(stroke+dz,-.302,.526);
 let step=Math.abs(stroke-before);if(!step)return;
 work=sat(work+step/profile.effort);
 blade=profile.depth(work);
 $('saw').querySelector('i').style.width=100*work+'%';
 $('pct').textContent='Saw along the blade · '+Math.floor(100*work)+'%';
 const now=performance.now();
 if(now-lastNoise>36){
   lastNoise=now;
   let a=work<.155||work>.92?1:.54,force=Math.min(.2,step*6+.024)*a;
   sound(1880+Math.random()*1800,450+Math.random()*1300,force,.12,0,.78);
   sound(337+Math.random()*490,290,force*.6,.081,0,1.7)
 }
 if(work>=1){
   mode='release';blade=0;hud();sound(229,82,.136,.17);sound(1600,200,.31,.15,0,1.6);
 }
 redraw()
}
function weigh(){
 if(mode!=='release')return;
 mode='splitting';drag=null;hud();
 let z=stroke;
 sound(430,1170,.092,.186,0,1.7);
 animate(1010,p=>{
   const u=area(p,.52);
   stroke=z*(1-u);blade=u*(bun.peak+.26);
   drop=1-area(p-.51,.49);
   slide=area(p-.46,.54);
 },()=>{
   mode='result';const diff=Math.abs(split.positive-split.negative);
   record[round]=Math.min(record[round]??Infinity,diff);
   sound(793,829,.055,.168);if(diff<1)sound(1170,1245,.043,.135,.155);
   hud()
 })
}
function poseMark(p){
 pose=p;
 for(const e of $('poses').querySelectorAll('[data-pose]'))e.setAttribute('aria-pressed',String(+e.dataset.pose===p));
}
function takeWhole(){
 if(!bun||!['ready','aim'].includes(mode)||lowering)return;
 returnMode=mode;drag=null;mode='hand';hand=2;pose=0;
 rx=.53;ry=0;zoom=1;panX=panY=0;lift=0;prevY=null;drop=0;
 initAudio();sound(450,318,.047,.136,0,1.5);
 hud();animate(310,t=>lift=area(t,1));
}
function inspectPose(index){
 if(hand!==2||lowering)return;
 const tilt=[.53,Math.PI/2,0,-Math.PI/2][index];
 const a=rx,b=ry,delta=Math.atan2(sin(tilt-a),cos(tilt-a));
 const spin=index?0:Math.atan2(-sin(b),cos(b));
 const px=panX,py=panY,z=zoom;
 poseMark(index);
 animate(245,t=>{
   const u=area(t,1);
   lift=1;rx=a+delta*u;ry=b+spin*u;
   panX=px*(1-u);panY=py*(1-u);
   zoom=mix(z,index===2?1.08:1,u);
 })
}
function manual(){
 if(hand!==2||lowering)return;
 animation++;lift=1;poseMark(0)
}
function replaceWhole(){
 if(lowering)return;
 lowering=true;drag=null;
 // Keep the tabletop yaw from inspection. Only pitch and hand position reset.
 angle+=ry;ry=0;
 const pitch=chefView(chef,innerWidth/innerHeight,0,stance).elev;
 rx=pitch+Math.atan2(sin(rx-pitch),cos(rx-pitch));
 const start=lift,z=zoom;
 hud();
 animate(308,t=>{
   lift=start*(1-area(t,1));zoom=mix(z,1,area(t,.53));
 },()=>{
   hand=0;pose=0;zoom=1;panX=panY=rx=ry=0;lowering=false;
   mode=returnMode;drop=+(mode==='aim');hud();redraw();
   sound(204,120,.066,.09,0,1.13)
 })
}
function homeInspection(){
 if(hand===2)inspectPose(0);else if(hand)focusHalf(hand)
}
function focusHalf(which){
 if(hand===2)return;
 if(!which||!['result','hand'].includes(mode))return;
 mode='hand';hand=which;rx=.259;ry=-.153*hand;zoom=mobile?.89:1;panX=panY=0;
 hud();redraw()
}
function down(){
 if(mode!=='hand')return;
 if(hand===2){replaceWhole();return}
 hand=0;mode='result';hud();redraw()
}
function action(){
 if(lowering)return;
 if(mode==='ready')liftKnife();
 else if(mode==='aim')engage();
 else if(mode==='release')weigh();
 else if(mode==='hand')down();
 else if(mode==='result')next()
}
function next(){if(mode!=='result')return;if(won()&&round===7)openTray();else loadRound((round+1)%8).catch(fatal)}
function turnKnife(next){
 if(mode!=='aim')return;
 next=clamp(next,-Math.PI/2,Math.PI/2);
 [d,peg]=swingBlade(yaw,next,d,peg);
 yaw=next;stroke=clamp(peg,-.235,.41);showYaw();redraw()
}
function placeKnife(offset,along){
 // Bound the grip pivot, leaving room to saw in both directions.
 d=clamp(offset,-.957,.957);
 const reach=Math.sqrt(Math.max(0,.957*.957-d*d));
 peg=clamp(along,-reach,reach);stroke=clamp(peg,-.235,.41);redraw()
}
function boardMotion(x,y,dx,dy,height){
 const a=kitchen.at(x-dx,y-dy,height),b=kitchen.at(x,y,height);
 return [b[0]-a[0],b[2]-a[2]]
}
function shiftPastry(x,y,dx,dy){
 const [u,v]=boardMotion(x,y,dx,dy,.22);
 const length=Math.max(1,Math.hypot(px+u,pz+v)/.34);
 px=(px+u)/length;pz=(pz+v)/length;redraw()
}
function aimDrag(x,y,dx,dy){
 const [u,v]=boardMotion(x,y,dx,dy,blade);
 const [across,along]=slideBlade(yaw,u,v);
 placeKnife(d+across,peg+along)
}
function sawDrag(x,y){
 if(prevY!=null&&prevX!=null){
   const [u,v]=strokeAxis(state(),kitchen.project,innerWidth,innerHeight);
   const step=(x-prevX)*u+(y-prevY)*v;
   if(Math.abs(step)>.01)saw(step*3.6/Math.min(innerWidth,innerHeight))
 }
 prevX=x;prevY=y
}
function toward(x,y,newZoom){
 if(lowering)return;manual();
 const old=zoom;zoom=clamp(newZoom,.71,5.2);
 // The cut plane is in front of the pivot. Keep the point of interest under the cursor.
 const span=Math.min(innerWidth,innerHeight),factor=(hand===2?2.34:1.76)*(1/zoom-1/old)/span;
 panX=clamp(panX+(x-innerWidth*.5)*factor,-1,1);
 panY=clamp(panY-(y-innerHeight*.5)*factor,-.96,.96);redraw()
}
$('inspect').onclick=takeWhole;
$('fade').onclick=()=>{if(mode==='aim'){fade=!fade;hud();redraw()}};
for(const btn of $('poses').querySelectorAll('[data-pose]'))btn.onclick=()=>inspectPose(+btn.dataset.pose);
$('homeView').onclick=homeInspection;
$('cut').onclick=action;$('next').onclick=next;$('retry').onclick=reset;
$('units').onclick=()=>{if(!bun||mode==='init')return;ounces=!ounces;hud()};
$('left').onclick=()=>focusHalf(-1);$('right').onclick=()=>focusHalf(1);
boardEl.oncontextmenu=e=>e.preventDefault();
boardEl.onpointerdown=e=>{
 if(!bun||mode==='init'||mode==='splitting'||lowering)return;
 const x=e.clientX,y=e.clientY,id=e.pointerId,touch=e.pointerType==='touch';
 if(e.button>0&&!['hand','aim','ready'].includes(mode))return;
 boardEl.setPointerCapture(id);fingers.set(id,[x,y]);
 if(fingers.size>1){
   const [a,b]=[...fingers.values()];
   lastX=(a[0]+b[0])/2;lastY=(a[1]+b[1])/2;
   pinch=Math.hypot(b[0]-a[0],b[1]-a[1]);drag=null;prevX=prevY=null;return
 }
 drag={x,y,ox:x,oy:y,id,mode,pan:e.button===2||e.shiftKey,touch};
 if(mode==='ready'){
   drag.onBun=onPastry(kitchen,x,y,bun,angle,px,pz);
   const a=kitchen.at(x,y,.11);
   if(!drag.onBun&&!drag.pan&&Math.abs(a[0]-(1.669+.25*a[2]))<.288&&a[2]>-2.94&&a[2]<2.86){drag=null;liftKnife()}
 }else if(mode==='saw'){prevX=x;prevY=y}
 else if(mode==='release'){weigh()}
 else if(mode==='result'){drag=null;focusHalf(kitchen.nearest(x,y))}
};
boardEl.onpointermove=e=>{
 if(!bun||$('panel').open||lowering)return;
 const x=e.clientX,y=e.clientY;
 if(fingers.has(e.pointerId))fingers.set(e.pointerId,[x,y]);
 if(fingers.size>=2){
   let [u,v]=[...fingers.values()],len=Math.hypot(u[0]-v[0],u[1]-v[1]);
   const midX=(u[0]+v[0])/2,midY=(u[1]+v[1])/2;
   if(mode==='ready')shiftPastry(midX,midY,midX-lastX,midY-lastY);
   if(mode==='hand'&&pinch>4){
     toward(midX,midY,zoom*len/pinch);
     const scale=(hand===2?2.34:1.76)/zoom/Math.min(innerWidth,innerHeight);
     panX=clamp(panX+(midX-lastX)*scale,-1,1);
     panY=clamp(panY-(midY-lastY)*scale,-1,1)
   }
   lastX=midX;lastY=midY;
   pinch=len;return
 }
 let dx=0,dy=0;
 if(drag){
    if(Math.hypot(x-drag.ox,y-drag.oy)>= (drag.touch?5:2))drag.moved=true;
    if(!drag.moved&&(mode==='ready'||mode==='aim'))return;
    dx=x-drag.x;dy=y-drag.y;drag.x=x;drag.y=y
 }
 if(mode==='ready'&&drag?.moved){
   if(drag.pan)shiftPastry(x,y,dx,dy);
   else {angle+=dx*.011+dy*.002;redraw()}
 }else if(mode==='aim'&&drag?.moved){
   if(drag.pan)turnKnife(yaw+dx*Math.PI/Math.min(innerWidth,innerHeight));
   else aimDrag(x,y,dx,dy)
 }else if(mode==='saw')sawDrag(x,y);
 else if(mode==='hand'&&drag){
   if(!dx&&!dy)return;manual();
   if(drag.pan){
     let rate=(hand===2?2.34:1.76)/zoom/Math.min(innerHeight,innerWidth);
     panX=clamp(panX+rate*dx,-1,1);panY=clamp(panY-rate*dy,-1,1)
   }else{
     const sensitivity=hand===2?Math.PI/(Math.min(innerWidth,innerHeight)*.66):.008;
     rx+=dy*sensitivity;ry+=dx*sensitivity
   }
   redraw()
 }
};
function end(e){
 fingers.delete(e.pointerId);
 if(!drag||e.pointerId!==drag.id)return;
 let tap=Math.hypot(drag.ox-e.clientX,drag.oy-e.clientY)<5&&e.type!=='pointercancel';
 if(tap&&!drag.moved&&mode==='ready'&&drag.mode==='ready'&&drag.onBun){takeWhole();return}
 if(tap&&!drag.moved&&!drag.pan&&mode==='aim'&&drag.mode==='aim'){
   engage();prevX=e.clientX;prevY=e.clientY
 }
 if(tap&&mode==='hand'&&drag.touch){
   const now=performance.now();
   if(now-lastTap<330){if(zoom>1.5)homeInspection();else toward(e.clientX,e.clientY,2.15)}
   lastTap=now
 }
 drag=null;
}
boardEl.onpointerup=end;boardEl.onpointercancel=end;
boardEl.onpointerleave=()=>{prevX=prevY=null};
boardEl.ondblclick=e=>{if(mode==='hand'){if(zoom>1.35)homeInspection();else toward(e.clientX,e.clientY,2.05)}};
boardEl.addEventListener('wheel',e=>{
 e.preventDefault();
 const delta=clamp(e.deltaY*(e.deltaMode===1?20:1),-224,224);
 if(mode==='aim'&&!e.altKey)turnKnife(yaw+delta*rad*(e.shiftKey?.006:.05));
 else if(mode==='ready'||mode==='aim'){angle+=delta*(e.shiftKey?.00034:.00147);redraw()}
 if(mode==='hand')toward(e.clientX,e.clientY,zoom*Math.exp(-delta*.00142))
},{passive:false});
addEventListener('keydown',e=>{
 if(lowering||e.ctrlKey||e.metaKey||e.altKey||mode==='init'||$('panel').open)return;
 const k=e.key.toLowerCase(),once=!e.repeat;
 if(e.target.type==='range'){
   if(k.startsWith('arrow')||['home','end','pageup','pagedown'].includes(k))return;
   if(k==='escape'){e.target.blur();return}
 }
 if(e.target.tagName==='BUTTON'&&k==='enter')return;
 if(k===' '||k.startsWith('arrow'))e.preventDefault();
 if(once){
   if(k===' '||k==='enter')action();
   if(k==='r')reset();
   if(k==='i'){if(hand===2)down();else takeWhole()}
   if(k==='0'&&hand)homeInspection();
   if(k==='m')$('sound').click();
   if(k==='v')$('fade').click();
   if(k==='f')$('full').click();
   if(k==='u')$('units').click();
   if(k==='b')openTray();
   if(k==='?'||k==='h')openPanel(false);
   if(k==='escape'){if(hand)down();else if(mode!=='ready')reset()}
   if(hand===2&&['1','2','3'].includes(k))inspectPose(+k);
   else if(k==='1'||k==='2')focusHalf(k==='1'?-1:1)
 }
 const step=e.shiftKey?.18:1,dir=k==='arrowright'?1:k==='arrowleft'?-1:0,vert=k==='arrowdown'?1:k==='arrowup'?-1:0;
 if(mode==='aim'||mode==='ready'){
   if(k==='a'||k==='d'||dir&&mode==='ready')angle+=(k==='a'||dir===-1?-1:1)*step*.067;
   if(k==='z'||k==='x')setStance(stance+(k==='x'?1:-1)*(e.shiftKey?1:4));
   if(mode==='aim'){
     if(dir||vert)placeKnife(d+dir*.016*step,peg+vert*.021*step);
     if(k==='q'||k==='e')turnKnife(yaw+(k==='e'?1:-1)*rad*(e.shiftKey?.5:3));
     if(k==='0')turnKnife(0)
   }
 }else if(mode==='saw'&&vert)saw(vert*.202);
 else if(mode==='hand'){
   if(vert||dir||k==='a'||k==='d')manual();
   rx+=vert*.085;ry+=(dir+(k==='a'?-1:k==='d'?1:0))*.085;
   if('=+-'.includes(k))toward(innerWidth*.5,innerHeight*.5,zoom*(k==='-'?.91:1.1))
 }
 redraw()
});
boardEl.addEventListener('webglcontextlost',e=>{e.preventDefault();msg('Graphics interrupted. Restoring the scene…')});
boardEl.addEventListener('webglcontextrestored',()=>{
 kitchen=createKitchen(boardEl);if(!bun)return;kitchen.serve(bun);if(split)kitchen.split(bun,angle-yaw,d,split);redraw()
});
// Some mobile browsers suppress the synthetic click after a swipe on the canvas.
// Commit a deliberate button tap on pointerup, and consume its compatibility click.
let tapTarget=null,handledTap=false;
document.addEventListener('pointerdown',e=>{
 handledTap=false;
 if(e.pointerType!=='touch')return;
 const b=e.target.closest('button');
 tapTarget=b&&e.isPrimary?{b,id:e.pointerId,x:e.clientX,y:e.clientY}:null
},true);
document.addEventListener('pointercancel',()=>tapTarget=null,true);
document.addEventListener('pointerup',e=>{
 if(!tapTarget||tapTarget.id!==e.pointerId)return;
 const {b,x,y}=tapTarget;tapTarget=null;
 if(Math.hypot(e.clientX-x,e.clientY-y)>14||!b.contains(document.elementFromPoint(e.clientX,e.clientY)))return;
 handledTap=true;b.click()
},true);
document.addEventListener('click',e=>{
 if(e.isTrusted&&handledTap&&e.detail>0){
   handledTap=false;e.preventDefault();e.stopImmediatePropagation()
 }
},true);
