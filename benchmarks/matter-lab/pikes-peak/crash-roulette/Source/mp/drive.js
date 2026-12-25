 const fitKeys=['tyre','suspension'],fitStore='peak-fit-1';
 const struts=['Tarmac · Sport','Tarmac · Wet','Gravel · Rally','Gravel · Rally','Snow','Sleet','Ice','Deep snow','Mud · High travel'];
 let savedFit=[];
 try{savedFit=JSON.parse(localStorage.getItem(fitStore))||[]}catch{}
 for(const [i,id] of fitKeys.entries()){
  const autoBox=$(id+'Auto'),list=$(id+'Kit'),key=id+'Choice',v=savedFit[i];
  car[key]=Number.isInteger(v)&&Car.kits[v]?v:-1;
  for(const k of Car.kits)if(k.id!==3)list.add(new Option(i?struts[k.id]:k.name,String(k.id)));
  autoBox.onchange=list.onchange=()=>{
   car[key]=autoBox.checked?-1:+list.value;
   try{localStorage.setItem(fitStore,JSON.stringify(fitKeys.map(n=>car[n+'Choice'])))}catch{}
   settleRoad();syncFit();pace.reset();
   if(paused)pauseActions()
  }
 }
 function syncFit(){
  const def=Car.fitment(gravel).id,k=Car.fitment(gravel,coating.mode,car);
  for(const id of fitKeys){
   const choice=car[id+'Choice'],pin=choice<0?def:choice;
   const list=$(id+'Kit');
   list.value=String(pin===3?2:pin);
   $(id+'Auto').checked=list.disabled=choice<0
  }
  const mm=Math.round(1000*k.lift);
  label('tyreFit',Math.round(k.width*1000)+' mm / R'+k.rim+'  ·  '+k.kPa+' kPa  ·  Ride '+(mm>0?'+':'')+mm+' mm  ·  '+coating.name(gravel))
 }
