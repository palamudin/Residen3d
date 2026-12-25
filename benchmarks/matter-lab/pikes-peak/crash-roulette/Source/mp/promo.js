// The title and the studio share a single table. The road is fixed by column.
const fourDefault=[4,5,0,1],conditions=['Dry','Rain','Sleet','Snow','Mud','Deep snow','Ice'];
const studioBase=g=>g?'Gravel':'Tarmac';
function surfaceFrame(session,lens,g,wx,ctx){
 const originalMode=coating.mode;
 try{
  coating.set(wx);
  session.capture({...lens,deepSnow:wx===5},g,ctx)
 }finally{coating.set(originalMode)}
}
function surfaceHandle(stage,prefix,changed){
 const $=suffix=>document.getElementById(prefix+suffix);
 const root=document.getElementById(prefix==='q'?'quad':prefix+'Quad'),handle=$('Drag'),tags=[0,1,2,3].map($);
 let x=.5,y=.5,grab=null;
 function guides(){
  const {width:w,height:h}=stage.getBoundingClientRect();
  for(const [key,v] of [['--x',x],['--y',y]])stage.style.setProperty(key,v*100+'%');
  handle.setAttribute('aria-label','Surface split. '+Math.round(x*100)+'% left, '+Math.round(y*100)+'% top. Arrows move. Enter centres.');
  tags.forEach((el,i)=>{
   const a=(i&1?1-x:x)*w,b=(i>1?1-y:y)*h;
   const min=innerWidth<=530?103:Math.max(184,innerWidth*.128);
   el.hidden=a<min||b<64||a<min+33&&b<86
  })
 }
 function set(a,b){x=lim(a);y=lim(b);guides();changed(x,y)}
 function move(e){
  if(e.pointerId!==grab)return;
  const b=stage.getBoundingClientRect();
  if(b.width&&b.height)set((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
 }
 handle.onpointerdown=e=>{
  if(e.button||grab!==null)return;
  grab=e.pointerId;handle.setPointerCapture(grab);e.preventDefault()
 };
 handle.onpointermove=move;
 handle.onpointercancel=handle.onlostpointercapture=handle.onpointerup=()=>{grab=null};
 handle.ondblclick=()=>set(.5,.5);
 handle.onkeydown=e=>{
  const d=e.shiftKey?.1:.01;
  const to={ArrowLeft:[x-d,y],ArrowRight:[x+d,y],ArrowUp:[x,y-d],ArrowDown:[x,y+d],
   Home:[0,y],End:[1,y],PageUp:[x,0],PageDown:[x,1],Enter:[.5,.5],' ':[.5,.5]}[e.key];
  if(to){e.preventDefault();e.stopPropagation();set(...to)}
 };
 return {set,guides,root,get point(){return [x,y]},labels:m=>tags.forEach((t,i)=>{const v=+m[i].value;t.firstChild.textContent=conditions[v>>1];t.lastChild.textContent=studioBase(v&1)})}
}
