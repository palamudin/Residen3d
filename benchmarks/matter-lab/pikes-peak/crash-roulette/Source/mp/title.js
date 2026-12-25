 const launch=$('launch'),plates=$('mountainShot');
 const mainSplit=surfaceHandle(launch,'menu',x=>launch.style.setProperty('--cut',100*x+'%'));
 let titleKey='',repaint=0;
 function releaseTitle(){
  clearTimeout(repaint);titleKey='';
  for(const canvas of plates.children)canvas.width=canvas.height=0;
  plates.replaceChildren();mainSplit.root.hidden=true
 }
 function paintTitle(){
  if(!home||launch.hidden||photo?.active||race.active||!ready)return;
  if(renderer.busy){repaint=setTimeout(paintTitle,40);return}
  const key=[innerWidth,innerHeight,devicePixelRatio,hasGPU,JSON.stringify(cam.graphics)].join('/');
  if(key===titleKey){mainSplit.guides();return}
  try{photograph(true,true);titleKey=key}
  catch(e){console.warn('Title comparison',e)}
 }
 function stageShot(session){
  const lens={...session.cam,photo:true,photoGravel:true,opponents:[],air:0};
  const old=coating.swap();
  try{
   const result=fourDefault.map((wx,i)=>{
    const c=document.createElement('canvas');c.width=session.w;c.height=session.h;
    surfaceFrame(session,lens,!(i&1),wx,c.getContext('2d',{alpha:false}));
    return c
   });
   plates.replaceChildren(...result);
   mainSplit.root.hidden=false;mainSplit.guides()
  }finally{
   coating.swap(old);renderer.releaseStill?.();redraw=true
  }
 }
 window.addEventListener('resize',()=>{
  if(!home||launch.hidden)return;
  mainSplit.guides();clearTimeout(repaint);repaint=setTimeout(paintTitle,220)
 });
 $('npPromo').onclick=()=>photograph(true);
