 // The room owns impacts, surface history and race time. Frontend control
 // samples are dated at 120 Hz and only advance. Never re-run an old tick.
 const race=(()=>{
  const palette=['','#ff562e','#48a2ff','#ffba3a','#66e999','#e6edf2','#c497ff','#36e0df','#8294a6'];
  const rivals=globalThis.peakRivals=[],drivers=new Map(),history=new Map();
  const queryRoom=String(params.get('room')||'').toUpperCase();
  const netRoad=Object.assign(s=>road(s),road,{stepObstacles:null,yieldObstacle(){return 0}});
  const tiles=peakTiles(),menu=$('netLobby'),codeInput=$('npCode');
  let id=0,owner=0,code='',local=false,online=false,transport,attempt=0,timeout,heartbeat,received=0;
  let prior,gen=0,seq=0,tick=-1,go=0,dir=1,finish=0,grid=0,propTime=-1,samples=[],ping=0;
  let lastState,clock=0,stamp=0,tipEnd=0,lastUi=0,lastCount='',corrected=0,fitRetry=0;
  let rolling=false,waiting=false,rx=0,tileBytes=0,stale=0;
  let requestedBank=-1,requestedAt=0;
  const say=t=>label('npNote',t);
  const open=why=>{
   if(id)return;
   $('launch').hidden=true;menu.hidden=false;
   say(why||'');$(codeInput.value?'npName':'npStart').focus()
  };
  function hint(){
   label('npTip',$('npLink').selectedIndex?'Open the invite in another window of this browser. Keep the host window open.':'Use the game served by node server.cjs. Send the room invite to your friends.')
  }
  $('npLink').selectedIndex=params.has('local')||location.protocol==='file:'?1:0;
  $('npLink').onchange=hint;hint();
  if(/^[A-Z0-9]{8}$/.test(queryRoom))codeInput.value=queryRoom;
  try{$('npName').value=localStorage.getItem('peak-name-7')||''}catch{}
  function toast(t,ms=1800){
   tipEnd=performance.now()+ms;label('npToast',t);$('npToast').hidden=paused
  }
  const send=m=>transport?.send(m);
  function busy(b){$('npJoin').disabled=$('npHost').disabled=!!b}
  function stop(reason){
   attempt++;clearTimeout(timeout);clearInterval(heartbeat);
   const sock=transport;transport=null;
   try{sock?.send({t:'leave'})}catch{}
   sock?.close();busy(false);waiting=false;
   const was=id;id=0;requestedBank=-1;
   if(was){
    drivers.clear();history.clear();rivals.length=0;
    $('npRoom').hidden=$('npLive').hidden=$('npToast').hidden=true;
    document.body.classList.remove('inRace');
    $('weatherMode').disabled=$('pauseSurface').disabled=$('surface').disabled=false;
    car.netId=0;delete car.dent;
    tiles.leave(memory);road.resetObstacles();
    car.reset(0);finished=started=driving=false;lastMeter=-1;
    controlsOff();renderer.dust.clear();document.body.classList.remove('driving');
    freeDrive=false;surface(prior.base,true);motionView.clear();
    titleScreen()
   }
   if(reason)open(reason)
  }
  $('npBack').onclick=()=>{stop();menu.hidden=true;titleScreen()};
  $('npLeave').onclick=()=>stop();
  $('npCopy').onclick=async()=>{
   const url=new URL(location.href);url.search='';url.hash='';
   url.searchParams.set('room',code);if(local)url.searchParams.set('local','1');
   try{await navigator.clipboard.writeText(url.href);label('npCopy','Copied');setTimeout(()=>label('npCopy','Copy invite'),2000)}
   catch{window.prompt('Room invite',url.href)}
  };
  function roster(){
   const list=$('npPeople');list.replaceChildren();
   for(const r of drivers.values()){
    const el=document.createElement('span');el.style.borderLeftColor=palette[r.id];
    el.textContent=r.name+(r.id===id?' · You':'')+(r.id===owner?' · Host':'')+(r.result?' · '+timeText(r.result/120):'');
    list.append(el)
   }
   $('npActions').hidden=id!==owner;
   $('npOpen').disabled=!go;$('npStage').textContent=go?'Restart stage':'Start stage';
   $('weatherMode').disabled=$('pauseSurface').disabled=$('surface').disabled=id!==owner||!!go
  }
  $('npStage').onclick=()=>send({t:'start',s:car.s,dir:+$('npDirection').value,meters:+$('npDistance').value});
  $('npOpen').onclick=()=>{send({t:'open'});if(paused)pause(false)};
  function setup(create){
   if(transport||id||waiting)return;
   const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
   code=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>alphabet[v&31]).join(''):codeInput.value.trim().toUpperCase();
   if(!/^[A-Z0-9]{8}$/.test(code)){say('Enter the eight-character room code.');return}
   // Presets use the pressure bank order. Low bit selects the substrate.
   const name=$('npName').value.trim().slice(0,16),i=$('npRoad').selectedIndex,s=+$('npStart').value;
   try{localStorage.setItem('peak-name-7',name)}catch{}
   const m={t:'join',v:8,create,code,name,s,fit:peakWire.setup(car),dir:s>19980?-1:1,mode:i>>1,base:!!(i&1)};
   const active=++attempt;
   local=!!$('npLink').selectedIndex;
   waiting=true;busy(true);say(create?'Preparing the mountain…':'Joining the room…');
   const fail=why=>{if(active===attempt)stop(why)};
   const error=()=>fail(local?'Room unavailable. Open the host in the same browser and check the code.':'Server unreachable. Run node server.cjs and open the address it prints, or choose Same browser.');
   const data=d=>{
    if(attempt!==active)return;
    try{receive(d)}catch(e){console.error('Room packet',e);fail('Room data could not be read. Check that every driver uses the same version.')}
   };
   timeout=setTimeout(error,16000);
   try{
    if(local){
     transport=peakLocal(code,create,data,fail);send(m)
    }else{
     const url=new URL('/race',location.href);
     url.protocol=location.protocol==='https:'?'wss:':'ws:';
     const ws=new WebSocket(window.PIKES_SERVER||url.href);ws.binaryType='arraybuffer';
     transport={send(obj){if(ws.readyState===1&&ws.bufferedAmount<65536)ws.send(JSON.stringify(obj))},close(){ws.close()}};
     ws.onopen=()=>{if(attempt===active)send(m)};
     ws.onmessage=e=>data(e.data);
     ws.onclose=()=>{if(attempt===active){if(id)fail('Disconnected. Join again with the room code.');else error()}}
    }
   }catch(e){error()}
  }
  $('npJoin').onclick=()=>setup(false);$('npHost').onclick=()=>setup(true);
  function enter(m){
   clearTimeout(timeout);busy(false);waiting=false;id=m.id;owner=m.owner;
   menu.hidden=true;codeInput.value=code;label('npNumber',code);
   $('npRoom').hidden=false;document.body.classList.add('inRace');
   gen=0;go=0;clock=0;tick=-1;propTime=-1;lastCount='';lastState=null;fitRetry=0;
   corrected=rx=tileBytes=stale=0;
   prior={base:gravel};finishComparison();matched=false;tiles.enter(memory);
   pace.reset();controlsOff();demo(false,true);car.netId=id;
   // A speculative side strike must never deform the real chassis twice.
   car.dent=()=>{};road.resetObstacles();renderer.dust.clear();
   freeDrive=true;finished=false;elapsed=driven=0;online=true;
   changeLayer(m.mode,!!m.base);online=false;
   pause(false);startDrive();toast('Room '+code+' · Esc for invite',4500);
   received=performance.now();
   heartbeat=setInterval(()=>{
    const t=performance.now();
    if(t-received>8500)stop('Room closed. You are back in solo mode.');
    else send({t:'ping',n:t})
   },1000)
  }
  function advanceProps(t){
   if(propTime>=0)for(let k=0;k<Math.min(600,t-propTime);k++)road.stepObstacles(dt);
   propTime=Math.max(propTime,t)
  }
  function receive(data){
   received=performance.now();
   if(typeof data!=='string'){
    if(!id)return;
    const a=data instanceof Uint8Array?data:new Uint8Array(data);rx+=a.length;
    if(a[0]===84){if(tiles.receive(a))tileBytes+=a.length;return}
    if(a[0]===83&&a.length%4===0)snapshot(new Float32Array(a.buffer,a.byteOffset,a.length/4));
    return
   }
   rx+=data.length;
   const m=JSON.parse(data);
   if(m.t==='error'){stop(m.why);return}
   if(m.t==='welcome'){if(!id)enter(m);return}
   if(!id)return;
   if(m.t==='pong'){ping=lim(Math.round(received-m.n),0,9999);return}
   if(m.t==='roster'){
    owner=m.owner;
    const ids=new Set();
    for(const [n,name,g] of m.drivers){
     ids.add(n);if(drivers.get(n)?.gen===g)continue;
     const c=n===id?car:new Car();c.netId=n;c.netName=name;
     drivers.set(n,{id:n,name,gen:g,c,q:[],result:0})
    }
    for(const n of drivers.keys())if(!ids.has(n))drivers.delete(n);
    roster();return
   }
   if(m.t==='hit'&&(m.a===id||m.b===id))corrected++;
   if(m.t==='finish')toast((drivers.get(m.id)?.name||'Driver')+' · P'+m.place+' · '+timeText(m.seconds),3700);
   if(m.t==='dent'){
    const r=drivers.get(m.list[0][0]);if(!r||r.gen!==m.list[0][1])return;
    const c=r.c;
    for(const [,g,kind,pt,j,n] of m.list){
     c.hitKind=kind;Car.prototype.dent.call(c,pt,j,n)
    }
    if(c.structure.dirty){c.structure.flush();if(c.rigid)c.rigid.hull=Car.shell(c.structure.delta)}
   }
   if(m.t==='props')for(const [t,[k,j,x,z],...args] of m.list){
    advanceProps(t);
    const o=k==='p'?roadsideAnchors[j]:k==='r'?roadsideAt(j,x)?.rail:treeGrid?.query(x,z,.32,[]).find(a=>a.index===j);
    if(o)road.yieldObstacle(o,...args)
   }
  }
  function exact(c,v){
   for(const k of peakWire.fields)c[k]=v[k];
   // The sender has applied pressure loss. Don't fit the same tyre twice
   // after reset, or undo a local change while its packet is in flight.
   c.kit=fitment(gravel,coating.mode,c);
   if(!c.rigid)c.ride=c.kit.lift;
   const pending=v.fit!==peakWire.setup(c);
   for(let i=0;i<4;i++){
    const w=c.wheels[i],{pressure,heldLoss}=w;
    Object.assign(w,v.wheels[i]);
    if(pending){w.pressure=pressure;w.heldLoss=heldLoss}
   }
   const b=v.b;
   if(!b[18]){c.rigid=null;return}
   const r=c.rigid??=new Car.Body(c);
   r.v=Array.from(b.subarray(0,3));r.L=Array.from(b.subarray(3,6));r.y=b[15];r.flash=b[16];r.air=b[17];
   r.basis=[6,9,12].map(i=>Array.from(b.subarray(i,i+3)));r.quiet=0;
   c.sampleRoad(gravel)
  }
  function resetPose(v){
   car.reset(v.s,v.direction);exact(car,v);car.netId=id;
   motionView.clear();history.clear();samples=[];gen=v.gen;seq=0;rolling=false;
   renderer.dust.clear();lastMeter=-1;carry=0;last=0;redraw=true;
   $('npDirection').selectedIndex=v.direction<0?1:0
  }
  function adjust(v){
   if(v.gen!==gen){resetPose(v);return}
   const old=history.get(v.ack),b=car.rigid;
   const hard=v.off||car.off||v.event!==lastState?.event||!!v.crashing||!!v.wrecked||!!v.result||!!v.park||go>tick||!b||!v.b[18];
   const err=old?Math.hypot(v.s-old.s,v.x-old.x):0;
   if(hard||err>2.5||(!old&&v.ack>0&&v.ack>=seq)){
    exact(car,v);history.clear();motionView.clear();redraw=true;
    return
   }
   if(!old||lastState?.ack===v.ack)return;
   const ds=(v.s-old.s)*.32,dx=(v.x-old.x)*.32,da=axangle(v.yaw-old.a)*.30;
   const vx=(v.b[0]-old.vx)*.34,vz=(v.b[2]-old.vz)*.34,spin=(v.b[4]-old.spin)*.3;
   car.s=lim(car.s+ds,0,END);car.x+=dx;
   b.v[0]+=vx;b.v[2]+=vz;b.L[1]+=spin;
   const co=Math.cos(da),si=Math.sin(da);
   for(const v of b.basis){const x=v[0];v[0]=x*co+si*v[2];v[2]=v[2]*co-si*x}
   car.yaw=axangle(car.yaw+da);
   if(seq-v.ack<12&&old.gear!==v.gear)car.gear=v.gear;
   car.damage=v.damage;
   const fitted=v.fit===peakWire.setup(car);
   for(let j=0;j<4;j++){
    const w=car.wheels[j],a=v.wheels[j];w.set=a.set;
    if(fitted){w.pressure=a.pressure;w.heldLoss=a.heldLoss}
   }
   for(const [n,p] of history){
    if(n<=v.ack){history.delete(n);continue}
    p.s+=ds;p.x+=dx;p.a+=da;p.vx+=vx;p.vz+=vz;p.spin+=spin
   }
  }
  function snapshot(a){
   if(a[1]<tick){stale++;return}
   const before=go;
   tick=a[1];go=a[4];finish=a[5];dir=a[6];grid=a[7];stamp=performance.now();
   if(go!==before){
    lastCount='';roster();
    if(go&&paused)pause(false);else if(!go)toast('Free drive')
   }
   if(propTime>=0)advanceProps(tick);
   // The owner can press Ctrl and Y faster than an acknowledgement
   // returns. Keep both inputs, and bound prediction on a dropped send.
   if(go||id!==owner||a[2]*2+a[3]===requestedBank||stamp-requestedAt>650)requestedBank=-1;
   if(requestedBank<0&&(coating.mode!==a[2]||gravel!==!!a[3])){
    online=true;changeLayer(a[2],!!a[3]);online=false;
    toast(coating.name(gravel));roster()
   }
   peakWire.read(a,v=>{
    const r=drivers.get(v.id);if(!r||r.gen!==v.gen)return;
    if(r.result!==v.result){r.result=v.result;roster()}
    if(v.id===id){
     const fit=peakWire.setup(car);
     if(v.fit===fit)fitRetry=0;
     else if(stamp>=fitRetry){fitRetry=stamp+160;send({t:'fit',fit})}
     adjust(v);lastState=v
    }
    else{
     const q=r.q;v.tick=tick;
     if(q.length&&q.at(-1).tick===tick)q.pop();
     q.push(v);if(q.length>12)q.shift()
    }
   });
   if(!clock||Math.abs(clock-tick)>35)clock=tick-5;
  }
  function step(input){
   if(!gen||lastState?.result)return;
   const flags=(input.handbrake?1:0)|(input.clutch?2:0)|(input.auto?4:0)|(input.analog?8:0);
   samples.push([input.steer||0,input.throttle||0,input.brake||0,flags,input.shift||0]);
   if(samples.length>4)samples.shift();
   if(++seq%2===0)send({t:'i',g:gen,n:seq,v:samples,a:[car.assist,car.flair,car.targetSlip,car.coast]});
   if(tick<go)return;
   if(input.steer||input.throttle||input.brake||input.shift||Math.abs(car.speed)>.02)rolling=true;
   if(rolling){
    netRoad.looseOnRoad=road.looseOnRoad;car.step(dt,input,netRoad,gravel);
    if(!go&&!car.off)turnAtRoadEnd(car,road,gravel)
   }
   const b=car.rigid;
   if(b)history.set(seq,{s:car.s,x:car.x,a:car.yaw,vx:b.v[0],vz:b.v[2],spin:b.L[1],gear:car.gear});
   if(history.size>120)history.delete(history.keys().next().value)
  }
  function show(now,delta){
   if(!id)return;
   const est=tick+lim((performance.now()-stamp)*.12,0,9);
   clock=Math.min(tick+5,clock+delta*120*lim(1+.045*(est-6-clock),.8,1.15));
   rivals.length=0;
   for(const r of drivers.values()){
    if(r.id===id||!r.q.length||r.result)continue;
    const q=r.q,c=r.c;
    while(q.length>2&&q[1].tick<=clock)q.shift();
    const a=q[0],b=q[1]||a,f=lim((clock-a.tick)/Math.max(1,b.tick-a.tick));
    const t=a.off===b.off?f:Math.round(f);
    peakWire.select(c,t<.5?a.fit:b.fit);
    c.kit=fitment(gravel,coating.mode,c);c.ride=c.kit.lift;
    for(const k of peakWire.fields){
     const d=b[k]-a[k];
     c[k]=a[k]+t*(k==='yaw'||k==='course'||k.endsWith('Roll')||k==='roll'?axangle(d):d)
    }
    c.off=t<.5?a.off:b.off;
    for(let j=0;j<4;j++)for(const k of peakWire.wheel){
     const d=b.wheels[j][k]-a.wheels[j][k];
     const delta=k==='angle'?(a.wheels[j].spin+b.wheels[j].spin)*(b.tick-a.tick)/240:0;
     c.wheels[j][k]=a.wheels[j][k]+t*(k==='angle'?delta+axangle(d-delta):d)
    }
    const ahead=b.wrecked?0:lim(clock-b.tick,0,5)/120;
    c.x+=b.b[0]*ahead;
    if(a.crashing||b.crashing)mixAttitude(c,a,b,t+(a===b?0:Math.min(1,120*ahead/(b.tick-a.tick))));
    else c.yaw+=b.yawRate*ahead;
    if(!c.off)c.s+=b.b[2]*ahead;
    else if(ahead)peakWire.fall(c,b,ahead);
    if(!paused)c.structure.time+=delta;
    rivals.push(c)
   }
   if(go&&tick<go+100){
    const n=Math.ceil((go-est)/120),text=n>3?'Grid':n>0?String(n):'Go';
    if(lastCount!==text){toast(text,850);lastCount=text}
   }
   $('npToast').hidden=paused||performance.now()>tipEnd;
   if(now-lastUi<100)return;
   lastUi=now;
   const v=lastState,done=v?.result;
   $('npLive').hidden=paused;
   const rank=1+[...drivers.values()].filter(r=>r.id!==id&&(r.result?(!done||r.result<done):(!done&&(r.c.s-car.s)*dir>0))).length;
   label('npLive',go?'P'+rank+' / '+drivers.size+'   ·   '+(done?'Finish  '+timeText(done/120):Math.max(0,Math.round(dir*(finish-car.s)))+' m   ·   '+timeText(Math.max(0,est-go)/120)):drivers.size+' / 8   ·   '+ping+' ms');
   if(paused)label('npStats',(id===owner?'Host · ':'')+(local?'Local windows':'Server')+' · '+ping+' ms RTT · '+(2+(v?.pad||0))+' ticks buffer · '+(v?.guessed||0)+' predicted · '+(v?.recovered||0)+' recovered · '+(v?.late||0)+' late · '+stale+' stale · '+(tileBytes/1024).toFixed(0)+' KiB road · '+(rx/1024).toFixed(0)+' KiB received. The room stays live while you pause.')
  }
  function change(mode,g){
   if(!id||online)return false;
   if(id===owner&&!go){
    requestedBank=mode*2+Number(!!g);requestedAt=performance.now();
    send({t:'surface',mode,base:g});
    online=true;
    try{changeLayer(mode,g)}finally{online=false}
    toast(coating.name(gravel));roster()
   }
   else toast(go?'Road locked for stage':'Host controls the road');
   return true
  }
  function draw(g,origin,c,s,px){
   if(!id)return;
   for(const r of rivals){
    const p=at(r.off?fallLane(r):road(r.s),r.x),dx=p[0]-origin[0],dz=p[2]-origin[2];
    const x=(dx*c+dz*s)*px,y=(dz*c-dx*s)*px;
    g.beginPath();g.arc(x,y,11,0,tau);g.fillStyle=palette[r.netId];g.fill();g.lineWidth=3;g.strokeStyle='white';g.stroke()
   }
  }
  return {open,stop,show,step,change,draw,palette,get active(){return id!==0},get menu(){return !menu.hidden},
   pause(on){if(id){send({t:'pause',on});history.clear();$('npToast').hidden=$('npLive').hidden=on}},
   recover(){if(id){if(paused)pause(false);send({t:'recover'})}},
   start(){if(queryRoom){titleScreen();open()}}
  }
 })();
