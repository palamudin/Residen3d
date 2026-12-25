// The default button always opens a free drive. Legacy timed grids are
// isolated behind an explicit URL option and keep their own transport.
function namedDrive(){
 const menu=$('peerTicket'),field=$('peerName'),tiles=peakTiles();
 const rivals=globalThis.peakRivals=[],palette=['','#ff562e','#48a2ff','#ffba3a','#66e999','#e6edf2','#c497ff','#36e0df','#8294a6'];
 const normalized=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const query=new URLSearchParams((location.hash||'').slice(1)).get('room')||params.get('room')||'';
 let room='',net=null,prev,info='',lastRefresh=0,epoch=0;
 field.value=query.slice(0,48);
 function open(){
  if(net)return;
  label('peerNotice','');$('launch').hidden=true;menu.hidden=false;
  field.focus();field.select?.()
 }
 function stop(){
  menu.hidden=true;
  if(net){
   ++epoch;net.close();net=null;rivals.length=0;
   $('npRoom').hidden=$('npLive').hidden=$('npToast').hidden=true;
   document.body.classList.remove('inRace','driving');
   tiles.leave(memory);road.resetObstacles();controlsOff();renderer.dust.clear();
   car.reset(prev.s,prev.dir);finished=started=driving=false;lastMeter=-1;
   freeDrive=false;surface(prev.base,true);motionView.clear()
  }
  titleScreen()
 }
 function join(){
  if(net)return;
  room=normalized(field.value);
  if(!room||room.length>48||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(room)){
   label('peerNotice','Use a room name of 1–48 characters.');field.focus();return
  }
  const generation=++epoch;
  info='Finding drivers…';
  const status=t=>{if(epoch===generation)info=t};
  prev={s:car.s,dir:car.direction,base:gravel};
  menu.hidden=true;finishComparison();matched=false;tiles.enter(memory);
  freeDrive=true;changeLayer(0,false);
  reset(688,false,1);startDrive();
  try{
   net=peakMesh(room,{status,error:status})
  }catch(e){
   tiles.leave(memory);surface(prev.base,true);titleScreen();open();
   label('peerNotice','Peer discovery unavailable in this browser. Try HTTPS or localhost.');return
  }
  field.value=room;
  label('npNumber',room);$('npRoom').hidden=false;
  $('npActions').hidden=true;
  document.body.classList.add('inRace');lastRefresh=-1e6
 }
 $('peerDrive').onclick=join;$('peerBack').onclick=stop;$('npLeave').onclick=stop;
 $('npCopy').onclick=async()=>{
  const url=new URL(location.href);url.search='';url.hash='';
  url.hash=new URLSearchParams({room}).toString();
  const file=url.protocol==='file:',invite=file?room:url.href;
  try{await navigator.clipboard.writeText(invite);label('npCopy',file?'Name copied':'Copied');setTimeout(()=>label('npCopy','Copy invite'),1700)}
  catch{window.prompt(file?'Room name':'Room invite',invite)}
 };
 function show(now,delta){
  if(!net)return;
  net.show(now,delta);
  if(now-lastRefresh<240)return;
  lastRefresh=now;
  $('npLive').hidden=paused;
  label('npLive',net.count>1?net.count+' drivers  ·  '+net.ping+' ms':info);
  if(paused){
   label('npStats',info+'  ·  '+(net.roadBytes/1024).toFixed(1)+' KiB of road received. Cars pass through each other. Everyone can change conditions.');
   label('npPeople',net.drivers.map(d=>d===car?'You':d.netName||'Driver '+d.netId).join('   ·   '))
  }
 }
 function draw(g,origin,c,s,px){
  if(!net)return;
  for(const r of rivals){
   const p=at(r.off?fallLane(r):road(r.s),r.x),dx=p[0]-origin[0],dz=p[2]-origin[2];
   g.beginPath();g.arc((dx*c+dz*s)*px,(dz*c-dx*s)*px,11,0,tau);
   g.fillStyle=palette[r.netId];g.fill();g.lineWidth=3;g.strokeStyle='white';g.stroke()
  }
 }
 return {open,stop,show,draw,palette,get active(){return !!net},get menu(){return !menu.hidden},
  step(input){net.step(input)},change(m,b){return !!net&&net.change(m,b)},
  recover(){const id=car.netId;car.reset(car.s,car.direction);car.netId=id;settleRoad();renderer.dust.clear();pause(false)},
  pause(on){if(net){$('npLive').hidden=on;lastRefresh=-1e6}},
  start(){if(query){titleScreen();open()}}
 }
}
