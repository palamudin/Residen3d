(async function run(){
 const $=id=>document.getElementById(id),label=(id,v)=>{v=String(v);if($(id).textContent!==v)$(id).textContent=v};
 const memory=createMemory(status=>label('savedRoad',status));
 let screen=$('scene'),renderer,context=null,device=null,hasGPU=false,failed=false,reason='';
 const car=new Car(),motor=new MotorAudio(),cam={mode:0,light:0,zoom:1,orbit:0,raise:0,exposure:1};
 const held=new Set(),touch=new Map(),dt=1/120,nav=$('map').getContext('2d');
 let liteCap=1440,slowFrames=0,returnView=0;
 let elapsed=0,sceneTime=0,started=false,finished=false,paused=false,pilot=false,muted=false,auto=true;
 let driving=false,hud=true,gravel=false,ready=false,shift=0,noticeUntil=0,scale=1,drag=null,driven=0;
 let redraw=true,last=0,carry=0,prevDraw=-1,drawTime=0,counter=0,hz=0,stats={},lastMeter=-1,wall=0;
 const params=new URLSearchParams(location.search);
 const report=async(str,p)=>{label('status',str);$('progress').style.width=(p|| (str.startsWith('Building')?48:78))+'%';await new Promise(ok=>setTimeout(ok,20))};
 function startDrive(){
   started=true;
   if(driving)return;
   driving=true;document.body.classList.add('driving');
   $('notice').style.opacity=0
 }
 function msg(t){if(driving||paused)return;label('notice',t);$('notice').style.opacity=1;noticeUntil=performance.now()+1750}
 function timeText(s){const two=n=>String(n|0).padStart(2,'0');return two(s/60)+':'+two(s%60)+'.'+two((s*100)%100)}
 const txtDist=s=>(s/1000).toFixed(2);
 function settleRoad(){car.settle(gravel);lastMeter=-1;redraw=true}
 function surface(flag=!gravel,silent=false){
   if(ready)memory.flush();
   gravel=flag;settleRoad();
   $('hud').classList.toggle('loose',flag);$('surface').setAttribute('aria-pressed',flag);
   $('roadIcon').setAttribute('href',flag?'#dirt':'#road');label('surfaceName',flag?'Gravel':'Tarmac');
   if(!silent)msg(flag?'Old gravel  ·  Hardpack':'Tarmac  ·  Sealed surface');
 }
 function lensMode(n=(cam.mode+1)%7,silent=false){
   if(n<5)returnView=n;
   cam.mode=n;cam.orbit=0;cam.raise=0;cam.zoom=1;drag=null;
   $('cameraMode').selectedIndex=n;
   lastMeter=-1;redraw=true;
   if(!silent)msg($('cameraMode').value)
 }
 function demo(v=!pilot,silent=false){
   if(v&&car.wrecked)return;
   pilot=v;$('demo').classList.toggle('active',v);$('demo').setAttribute('aria-pressed',v);
   $('demo').querySelector('use').setAttribute('href',v?'#wheel':'#play');
   $('demo').querySelector('span').textContent=v?'Take over':'Demo drive';
   if(!silent)msg(v?'Demo on  ·  Steer to take over':'Manual control');
   if(v){startDrive();held.clear();touch.clear();auto=true;$('gearing').selectedIndex=0;shift=0}
 }
 function audio(){muted=!muted;$('speaker').setAttribute('href',muted?'#quiet':'#sound');$('audio').setAttribute('aria-pressed',muted);msg(muted?'Sound off':'Sound on');motor.update(car,gravel,.016,paused,muted)}
 function telemetryPanel(open){
   $('telemetry').hidden=!open;$('tele').setAttribute('aria-expanded',open);
   if(open)readTelemetry()
 }
 function tele(){
   if(!paused)pause(true);
   telemetryPanel($('telemetry').hidden);
   $('panel').scrollTop=0
 }
 function pauseActions(){
   label('pauseSurface',gravel?'Use tarmac':'Use gravel');
   label('pauseDemo',pilot?'Take over':'Demo drive');
   label('pauseAudio',muted?'Unmute':'Mute sound');
   $('pauseDemo').disabled=finished||car.wrecked;
   if(!$('telemetry').hidden)readTelemetry()
 }
 function controlsOff(){held.clear();pad.rear=false;touch.clear();shift=0;drag=null;document.querySelectorAll('#touch button').forEach(b=>b.classList.remove('active'))}
 function gradePrompt(ask){
   $('confirmGrade').hidden=!ask;$('grade').hidden=ask;
   if(ask)$('cancelGrade').focus()
 }
 // Inspection uses a separate camera and never advances the driving clock.
 const stock=new Structure();
 const inspection={inspect:true,mode:0,section:0,orbit:2.18,raise:.26,zoom:.92};
 let examining=false,compare=false;
 const sectionButtons=['outer','bare','inside'];
 function layer(n){
   inspection.section=n;
   sectionButtons.forEach((id,i)=>$(id).setAttribute('aria-pressed',i===n));
   redraw=true
 }
 function original(state=!compare){
   compare=state;
   $('pristine').setAttribute('aria-pressed',state);
   label('pristine',state?'Show damage':'Original');
   const cage=car.structure;
   label('deformationInfo',state?'Original geometry':cage.version?
    'Chassis '+Math.round(1000*cage.maxFrame)+' mm   ·   Cabin '+Math.round(1000*cage.maxCabin)+' mm   ·   '+Math.round(cage.work/1000)+' kJ':
    'No permanent deformation');
   redraw=true
 }
 function inspect(n=0){
   if(!paused)pause(true);
   examining=true;drag=null;
   inspection.light=cam.light;inspection.zoom=1;inspection.raise=.26;
   const dx=car.hitX==null?0:car.hitX-car.x,dz=car.hitS==null?0:car.hitS-car.s;
   const f=dx*Math.sin(car.yaw)+dz*Math.cos(car.yaw),s=dx*Math.cos(car.yaw)-dz*Math.sin(car.yaw);
   inspection.orbit=car.structure.version?(s<0?-1:1)*(f>.65?2.22:f<-.65?.94:1.52):2.22;
   $('overlay').hidden=true;$('inspection').hidden=false;
   document.body.classList.add('inspecting');
   $('pristine').disabled=!car.structure.version;
   layer(n);original(false);$(sectionButtons[n]).focus({preventScroll:true})
 }
 function exitInspection(){
   examining=false;compare=false;drag=null;redraw=true;
   $('inspection').hidden=true;$('overlay').hidden=false;
   document.body.classList.remove('inspecting');
   $('inspectCar').focus({preventScroll:true})
 }
 function pause(v=!paused){
   if(examining)exitInspection();
   if(!ready)return;
   if(finished&&!v){reset(car.s===0?0:END,false,car.s===0?1:-1);return}
   paused=v;wall=0;controlsOff();gradePrompt(false);carry=0;last=0;redraw=true;
   $('overlay').hidden=!v;$('hud').hidden=!hud||v;$('touch').hidden=v;telemetryPanel(false);
   $('notice').style.opacity=0;
   motor.update(car,gravel,.016,v,muted);
   if(!v)return;
   memory.flush();
   label('title',finished?(car.s===0?'Base reached':'Summit reached'):car.wrecked?'Car overturned':'Stage paused');
   label('resume',finished?(car.s===0?'Drive uphill':'Drive downhill'):'Resume');
   $('repair').disabled=finished;
   $('flip').disabled=finished||car.wrecked;
   label('flip',car.s<.25?'Go to summit':car.s>END-.25?'Go to base':'Turn around');
   label('summary',timeText(elapsed)+'  ·  '+txtDist(driven)+' km driven  ·  '+Math.round(100*car.damage)+'% damage');
   $('point').selectedIndex=Math.max(0,Array.from($('point').options).findLastIndex(opt=>+opt.value<=car.s+.01));
   $('startDir').value=String(finished?-car.direction:car.direction);
   pauseActions();$('resume').focus({preventScroll:true});$('panel').scrollTop=0
 }
 function reset(s,repair=false,dir=1){
   controlsOff();if(!repair){elapsed=0;driven=0;driving=false;document.body.classList.remove('driving')}
   if(s<=0)dir=1;if(s>=END)dir=-1;
   demo(false,true);car.reset(s,dir);settleRoad();started=false;finished=false;renderer.dust.clear();
   lensMode(cam.mode,true);pause(false);lastMeter=-1;redraw=true;drawTime=0;
   if(repair)msg('Car recovered and repaired')
 }
 function recover(){reset(car.s,true,car.direction)}
 function flip(){
   if(car.wrecked)return;
   if(car.s<.25||car.s>END-.25){
    const downhill=car.s<.25;
    reset(downhill?END:0,false,downhill?-1:1);
    msg(downhill?'Summit  ·  Downhill':'Start line  ·  Uphill');return
   }
   const x=car.x,damage=car.damage,structure=car.structure,chassisJ=car.chassisJ,dents=car.dents,wheels=car.wheels;
   reset(car.s,true,-car.direction);
   car.x=x;car.damage=damage;car.dents=dents;car.structure=structure;car.chassisJ=chassisJ;
   car.wheels.forEach((a,i)=>{a.set=wheels[i].set;a.pressure=wheels[i].pressure});
   settleRoad();msg(car.direction===1?'Facing uphill':'Facing downhill')
 }
 function toggleHUD(){hud=!hud;$('hud').hidden=!hud;document.body.classList.toggle('hudOff',!hud);lastMeter=-1;redraw=true}
 function drawMap(t){
   const dir=car.direction;
   if(!driving){
   let index=LANDMARKS.findLastIndex(p=>p[0]<=car.s+.02);
   if(dir===-1&&index<LANDMARKS.length-1&&car.s>LANDMARKS[index][0]+.02)index++;
   const progress=dir===1?car.s:END-car.s;
   label('place',LANDMARKS[Math.max(0,index)][1]);label('dist',txtDist(progress));label('alt',Math.round(t.p[1]).toLocaleString('en-US')+' m');
   label('bearing',dir===1?'Uphill':'Downhill');
   $('bar').firstElementChild.style.width=progress/END*100+'%';

   }
   const g=nav,turn=t.heading+car.yaw,c=Math.cos(turn),s=Math.sin(turn);
   const origin=at(t,car.x),px=1.02;
   g.save();g.clearRect(0,0,440,440);
   g.translate(220,220);g.beginPath();g.arc(0,0,202,0,tau);
   g.fillStyle='rgba(11,19,27,.55)';g.fill();g.lineWidth=3;g.strokeStyle='#ffffff90';g.stroke();g.clip();
   for(let j=0;j<48;j++){
    g.rotate(tau/48);g.fillStyle=j%6?'#ffffff4f':'#ffffffb0';g.fillRect(-1,183+(j%6?7:0),j%6?2:4,j%6?7:14)
   }
   g.translate(0,70);
   function segment(lo,hi,paint,line){
    g.beginPath();for(let pos=lo;pos<=hi;pos+=4){
     const v=road(lim(pos,0,END)).p,dx=v[0]-origin[0],dz=v[2]-origin[2];
     g.lineTo((dx*c+dz*s)*px,(dz*c-dx*s)*px)
    }
    g.strokeStyle=paint;g.lineWidth=line;g.lineJoin='round';g.lineCap='round';g.stroke()
   }
   const lo=car.s-(dir<0?525:330),hi=car.s+(dir<0?330:525);
   segment(lo,hi,'#070d15aa',24);
   segment(lo,car.s,dir>0?'#ff6239':'#ffffff',13);segment(car.s,hi,dir>0?'#ffffff':'#ff6239',13);
   g.beginPath();g.moveTo(0,-37);g.lineTo(26,25);g.lineTo(0,15);g.lineTo(-26,25);g.closePath();g.lineWidth=7;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fe4b14';g.fill();g.restore()
 }
 function display(now){
   if(!hud||paused)return;
   label('speed',Math.round(Math.abs(car.speed)*3.6));label('gear',car.gear===-1?'R':car.gear||'N');
   if(lastMeter<0||now-lastMeter>52){lastMeter=now;drawMap(road(car.s))}
 }
 // Read the paused state once. Driving never formats or draws telemetry.
 function readTelemetry(){
   const t=road(car.s);
   const row=(name,read)=>name.padEnd(9)+car.wheels.map(w=>String(read(w)).padStart(6)).join('');
   const gear=car.gear===-1?'R':car.gear||'N';
   label('telemetry',[
    (hasGPU?'WebGPU':'Lite')+'  '+screen.width+'×'+screen.height+'  '+hz+' FPS',
    'Simcade 120 Hz  ·  '+(gravel?'Gravel':'Tarmac'),
    (car.direction>0?'Uphill':'Downhill')+'  ·  Grade '+(t.grade*100*car.direction).toFixed(1)+'%  ·  '+Math.round(t.p[1])+' m',
    Math.round(Math.abs(car.speed)*3.6)+' km/h  ·  '+(auto?'Auto ':'Seq ')+gear+'  ·  '+Math.round(car.rpm)+' RPM',
    (car.ay/9.81).toFixed(2)+' g lateral  ·  Slip '+(100*car.slip).toFixed(1)+'%',
    'Slide '+deg(car.slide).toFixed(1)+'°  ·  Steer '+deg(car.steer).toFixed(1)+'°',
    'Front slip '+deg(car.frontSlip).toFixed(1)+'° / '+deg(car.slipPeak).toFixed(1)+'°',
    'Grip F '+(100*car.frontGrip).toFixed()+'%  ·  R '+(100*car.rearGrip).toFixed()+'%',
    'Tyres on ground '+(car.grounded??4)+' / 4',
    'Tyre         FL    FR    RL    RR',
    row('Rut mm',w=>(w.rut*1000).toFixed(1)),
    row('Grit %',w=>Math.round(w.grit*100)),
    row('Load kN',w=>(w.load*.001).toFixed(1)),
    row('Air kPa',w=>Math.round(w.pressure)),
    (stats.trees||0).toLocaleString('en-US')+' trees  ·  '+(stats.calls||0)+(hasGPU?' draws':' items')
   ].join('\n'))
 }
 const profiles={Grip:[100,60,86],Balance:[85,100,95],Drift:[75,145,100]};
 const sliders=['assist','flair','targetSlip','deadZone'];
 let deadZone=.08;
 function tune(preset,save=true){
   const values=sliders.map((name,i)=>{
    const v=$(name);
    if(preset&&Number.isFinite(preset[i]))v.value=String(preset[i]);
    if(name==='deadZone')deadZone=+v.value*.01;else car[name]=+v.value*.01;
    v.previousElementSibling.textContent=v.value+'%';
    return +v.value
   });
   const key=Object.keys(profiles).find(k=>profiles[k].every((n,i)=>n===values[i]))||'Custom';
   label('setupName',key);
   document.querySelectorAll('[data-tune]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tune===key));
   if(save)try{localStorage.setItem('peak-profile-04',JSON.stringify(values))}catch{}
 }
 let profile;
 try{profile=JSON.parse(localStorage.getItem('peak-profile-04'))}catch{}
 tune(Array.isArray(profile)?profile:profiles.Balance,false);
 document.querySelectorAll('[data-tune]').forEach(b=>b.onclick=()=>tune(profiles[b.dataset.tune]));
 for(let name of sliders)$(name).oninput=()=>tune();
 const deg=r=>r*180/Math.PI;
 const pad={last:[],gas:0,brake:0,x:0,hb:0,rear:false};
 // A momentary rear lens is independent of both the camera cycle and wheel toggle.
 function lookingBack(){return !paused&&(pad.rear||held.has('KeyX'))}
 function readPad(){
  let p=null;try{p=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard')}catch{}
  pad.gas=pad.brake=pad.x=pad.hb=0;
  const rear=!!(!paused&&p?.buttons[2]?.pressed);
  if(rear!==pad.rear){pad.rear=rear;redraw=true}
  if(!p){pad.last=[];return}
  const pressed=i=>p.buttons[i]?.pressed&&!pad.last[i],axis=p.axes[0]||0;
  if(pressed(9))pause();
  if(!paused){
   if(pressed(13))flip();if(pressed(3))surface();if(pressed(15))lensMode();if(pressed(1))recover();
   if(!auto)shift=pressed(5)?1:pressed(4)?-1:shift;
   pad.gas=p.buttons[7]?.value||0;pad.brake=p.buttons[6]?.value||0;
   pad.x=Math.sign(axis)*lim((Math.abs(axis)-deadZone)/(1-deadZone));pad.hb=p.buttons[0]?.pressed;
   if(pilot&&(pad.gas>.07||pad.brake>.07||Math.abs(pad.x)>.08||pad.hb))demo(false)
  }
  pad.last=p.buttons.map(b=>b.pressed)
 }
 const driveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight'];
 const functions={KeyU:flip,KeyC:lensMode,KeyV:()=>lensMode(cam.mode>=5?returnView:5),KeyR:recover,KeyP:demo,KeyH:toggleHUD,KeyM:audio,KeyT:tele,ControlLeft:surface,ControlRight:surface,KeyE:()=>{if(!auto)shift=1},KeyQ:()=>{if(!auto)shift=-1}};
 function wake(){if(!muted&&(!motor.ctx||motor.ctx.state==='suspended'))motor.start()}
 window.addEventListener('keydown',e=>{
   if(!ready||e.metaKey||e.altKey)return;
   if(!e.ctrlKey&&e.code==='KeyI'&&(!paused||$('confirmGrade').hidden)){
    e.preventDefault();if(!e.repeat){if(examining)pause(false);else inspect()}return
   }
   if(examining){
    if(e.repeat)return;
    if(e.code==='Escape'){e.preventDefault();exitInspection()}
    else if(e.code==='KeyB'&&!$('pristine').disabled)original();
    else if(e.code==='KeyR'&&!finished)recover();
    else if(/^Digit[123]$/.test(e.code))layer([0,2,1][+e.code.slice(-1)-1]);
    return
   }
   if(e.code==='Escape'){
    e.preventDefault();
    if(!e.repeat){if(paused&&!$('confirmGrade').hidden){gradePrompt(false);$('grade').focus()}else pause()}
    return
   }
   if(paused){
    if(!e.repeat&&$('confirmGrade').hidden&&!e.ctrlKey){
     if(e.code==='KeyT'){e.preventDefault();tele()}
     if(e.code==='KeyR'&&!finished){e.preventDefault();recover()}
    }
    return
   }
   if(e.code==='KeyX'){
    e.preventDefault();if(!e.repeat){held.add(e.code);redraw=true}return
   }
   if(e.ctrlKey&&!e.code.startsWith('Control'))return;
   wake();if(driveKeys.includes(e.code)){
    e.preventDefault();held.add(e.code);if(pilot)demo(false)
   }else if(Object.hasOwn(functions,e.code)){
    e.preventDefault();if(!e.repeat)functions[e.code]()
   }
 });
 window.addEventListener('keyup',e=>{if(held.delete(e.code)&&e.code==='KeyX')redraw=true});
 window.addEventListener('blur',()=>{controlsOff();if(ready&&started&&!paused)pause(true)});
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){if(ready&&!paused&&started)pause(true);memory.flush(true)}
   last=0;redraw=true
 });
 window.addEventListener('pagehide',()=>memory.flush(true));
 window.addEventListener('resize',()=>redraw=true);
 document.addEventListener('pointerdown',()=>{if(ready)wake()},{passive:true});
 function bindScreen(){
  const driveCam=cam;
  const orbitView=()=>!lookingBack()&&(cam.mode===0||cam.mode===3||cam.mode===4);
  screen.onpointerdown=e=>{
   if(!ready||(!examining&&(paused||!orbitView())))return;
   const cam=examining?inspection:driveCam;
   screen.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,orbit:cam.orbit,raise:cam.raise}
  };
  screen.onpointermove=e=>{if(drag&&drag.id===e.pointerId&&!lookingBack()){const cam=examining?inspection:driveCam;cam.orbit=drag.orbit+(drag.x-e.clientX)*.009;cam.raise=examining?lim(drag.raise+(e.clientY-drag.y)*.006,-.64,1.48):lim(drag.raise+(e.clientY-drag.y)*.016,-1.3,5);redraw=true}};
  screen.onpointerup=screen.onpointercancel=()=>{drag=null};
  screen.oncontextmenu=e=>e.preventDefault();
  screen.onwheel=e=>{if(examining||!paused&&orbitView()){e.preventDefault();const c=examining?inspection:cam;c.zoom=lim(c.zoom*Math.exp(e.deltaY*.00065),examining?.52:.78,1.83);redraw=true}}
 }
 document.querySelectorAll('[data-key]').forEach(el=>{
  el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);touch.set(e.pointerId,el.dataset.key);el.classList.add('active');if(pilot)demo(false)};
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{touch.delete(e.pointerId);el.classList.remove('active')}
 });
 for(const [id,action] of Object.entries({surface,cam:lensMode,demo,audio,menu:pause,tapPause:()=>pause(true),tele,repair:recover,
  inspectCar:inspect,leaveInspection:exitInspection,inspectionResume:()=>pause(false),pristine:original,
  outer:()=>layer(0),inside:()=>layer(2),bare:()=>layer(1),
  pauseSurface:()=>{surface(!gravel,true);pauseActions()},pauseAudio:()=>{audio();pauseActions()},
  pauseDemo:()=>{demo(!pilot,true);pause(false)},flip,restart:()=>reset(0),downhill:()=>reset(END,false,-1),resume:()=>pause(false),go:()=>reset(+$('point').value,false,+$('startDir').value)})){
  $(id).onclick=()=>{if(ready){$(id).blur();action()}}
 }
 for(let [s,name] of LANDMARKS)$('point').add(new Option(name+' · '+txtDist(s)+' km',name==='Summit'?END:s));
 $('point').onchange=()=>{if(+$('point').value===END)$('startDir').value='-1';else if(+$('point').value===0)$('startDir').value='1'};
 $('startDir').onchange=()=>{
  if(+$('startDir').value<0&&+$('point').value===0)$('point').value=String(END);
  else if(+$('startDir').value>0&&+$('point').value===END)$('point').value='0'
 };
 $('light').onchange=()=>{cam.light=$('light').selectedIndex;redraw=true};
 $('quality').onchange=()=>{scale=+$('quality').value;redraw=true};
 $('cameraMode').onchange=()=>lensMode($('cameraMode').selectedIndex,true);
 $('gearing').onchange=()=>{if(pilot)demo(false,true);auto=$('gearing').selectedIndex===0;pauseActions()};
 $('roadMenu').ontoggle=()=>{if(!$('roadMenu').open)gradePrompt(false)};
 $('backupRoad').onclick=()=>{gradePrompt(false);memory.backup()};
 $('mergeRoad').onclick=()=>{gradePrompt(false);$('roadFile').click()};
 $('roadFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  $('grade').disabled=$('mergeRoad').disabled=true;
  label('roadResult','Reading gravel…');
  try{
   await memory.merge(file);settleRoad();
   label('roadResult','Merged with your existing tracks.')
  }catch{label('roadResult','Could not merge. Choose a Pikes Peak gravel backup.')}
  finally{$('grade').disabled=$('mergeRoad').disabled=false}
 };
 $('grade').onclick=()=>{label('roadResult','');gradePrompt(true)};
 $('cancelGrade').onclick=()=>{gradePrompt(false);$('grade').focus()};
 $('eraseRoad').onclick=()=>{
  if(!paused||$('confirmGrade').hidden)return;
  memory.clear();settleRoad();gradePrompt(false);$('grade').focus();
  label('roadResult','Gravel graded. All tracks removed.')
 };
 $('routeData').onclick=()=>{
  const a=document.createElement('a');a.download='Pikes-Peak-ODbL.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({attribution:ROUTE_NOTE,license:'https://opendatacommons.org/licenses/odbl/1-0/',axes:'east, altitude, south in metres from 38.922517, -105.034385',route:ROUTE,markers:LANDMARKS})],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 };
 const down=(a,b)=>held.has(a)||held.has(b)||Array.from(touch.values()).some(k=>k===a);
 function sample(){
  const key=+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
  return {throttle:down('KeyW','ArrowUp')?1:pad.gas,brake:down('KeyS','ArrowDown')?1:pad.brake,
   steer:key||pad.x,analog:!key&&!!pad.x,
   handbrake:pad.hb||down('Space'),clutch:down('ShiftLeft','ShiftRight'),auto,shift}
 }
 function frame(now){
   if(failed)return;
   const delta=last?lim((now-last)*.001,0,.25):0;last=now;
   if(!hasGPU&&started&&!paused){
     slowFrames=lim(slowFrames+(delta>.068?1:-1),0,9);
     if(slowFrames>7&&liteCap>800){liteCap=Math.max(800,Math.floor(liteCap*.72));slowFrames=0}
   }
   if(now>noticeUntil)$('notice').style.opacity=0;
   readPad();
   if(!paused){
    const cmd=sample();
    if(cmd.throttle>.04||cmd.brake>.04||cmd.shift||cmd.handbrake)startDrive();
    sceneTime+=delta;drawTime+=delta;
    if(started)carry+=delta;
    while(carry>=dt){
     const input=pilot?autopilot(car,road,gravel,dt):cmd;
     const prev=car.s;
     car.step(dt,input,road,gravel);shift=cmd.shift=0;
     renderer.dust.tick(car,gravel,dt,elapsed);
     driven+=Math.abs(car.speed)*dt;
     if(gravel&&!car.wrecked&&car.grounded>0&&Math.abs(car.roll+car.tumbleRoll)<.3&&Math.abs(car.pitch+car.tumblePitch)<.3)imprint(car,dt);
     if(car.wrecked&&pilot)demo(false,true);
     elapsed+=dt;carry-=dt;
     if(!car.wrecked&&((prev<END&&car.s>=END&&car.direction>0)||(prev>0&&car.s<=0&&car.direction<0))){finished=true;pause(true);break}
    }
    if(!drag&&!lookingBack()){cam.orbit*=Math.exp(-delta*5.4);cam.raise*=Math.exp(-delta*5.4)}
    motor.update(car,gravel,delta,paused,muted)
   }
   memory.tick(now);
   const cadence=started||drag||Math.abs(cam.orbit)>.004?0:(hasGPU?40:230);
   if(!renderer.busy&&(redraw||(!paused&&now-prevDraw>=cadence))){
    const ratio=Math.min(devicePixelRatio||1,2)*scale,cap=hasGPU?4300:(started?liteCap:1440)*scale;
    const factor=Math.min(ratio,cap/Math.max(innerWidth,innerHeight));
    const w=Math.max(2,Math.floor(innerWidth*factor)),h=Math.max(2,Math.floor(innerHeight*factor));
    if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h}
    const lens=examining?{...inspection,zoom:inspection.zoom*Math.max(1,1.4*h/w)}:lookingBack()?{...cam,mode:2,rear:true}:cam;
    const model=examining&&compare?Object.assign(Object.create(car),{structure:stock,damage:0,
      wheels:car.wheels.map(a=>({...a,set:0,steer:a.steer-a.set}))}):car;
    try{stats=renderer.render(context?.getCurrentTexture().createView(),w,h,model,lens,gravel,sceneTime,paused?0:Math.min(drawTime,.15))}
    catch(e){if(hasGPU){fallback(e);return}throw e}
    drawTime=0;prevDraw=now;redraw=false;
    if(!paused){
     if(!wall){wall=now;counter=0}
     else if(++counter&&now-wall>650){hz=Math.round(counter*1000/(now-wall));counter=0;wall=now}
    }
    display(now)
   }
   requestAnimationFrame(frame)
 }
 const assets={};
 function describe(){
  $('liteTag').textContent=hasGPU?'':'  ·  Lite';
  label('engine',hasGPU?'WebGPU · Full lighting, shadows and surface relief.':'Lite renderer · '+reason+' Open on a hardware-accelerated browser with WebGPU for full lighting and surface relief.')
 }
 async function fallback(e){
  if(failed)return;
  failed=true;reason='WebGPU stopped responding.';console.warn(e);
  if(ready&&!paused)pause(true);ready=false;hasGPU=false;context=null;
  screen.replaceWith(screen=Object.assign(document.createElement('canvas'),{id:'scene'}));
  renderer=await makeLite(screen,assets,liteURL);bindScreen();describe();ready=true;failed=false;redraw=true;msg('Switched to Lite rendering');requestAnimationFrame(frame)
 }
 async function boot(){
  const saved=memory.load();
  await report('Loading the Virek and road materials',12);
  await Promise.all(Object.entries(packed).map(async ([k,v])=>{
    const bytes=Uint8Array.from(atob(v),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    assets[k]=new Uint8Array(await new Response(stream).arrayBuffer());delete packed[k]
  }));
  const forceLite=params.has('lite');
  try{
   const adapter=forceLite?null:await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
   if(!adapter)throw Error(forceLite?'Lite mode selected.':'No WebGPU adapter was available.');
   if((adapter.info?.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.description||''))&&!params.has('gpu'))throw Error('The browser offered a software GPU.');
   device=await adapter.requestDevice();
   await report('Compiling atmosphere and relief shaders',26);
   const format=navigator.gpu.getPreferredCanvasFormat();
   device.pushErrorScope('validation');
   renderer=await makeRenderer(device,shader,assets,format,report,false);
   const issue=await device.popErrorScope();if(issue)throw issue;
   context=screen.getContext('webgpu');context.configure({device,format,alphaMode:'opaque'});
   hasGPU=true;device.lost.then(e=>{if(hasGPU)fallback(e.message)});
   device.addEventListener('uncapturederror',e=>{if(hasGPU)fallback(e.error)})
  }catch(e){
   reason=(forceLite||!device)?e.message:'WebGPU initialization failed.';if(!forceLite)console.warn(e);
   if(context){context=null;screen.replaceWith(screen=Object.assign(document.createElement('canvas'),{id:'scene'}))}
   device?.destroy();await report('Preparing the Lite renderer',75);renderer=await makeLite(screen,assets,liteURL)
  }
  await report('Setting the starting grid',95);
  await saved;
  const downhill=params.has('downhill')||params.get('dir')==='down';
  const s=lim(params.has('s')?(Number(params.get('s'))||0):downhill?END:0,0,END);
  car.reset(s,s===END||s>0&&downhill?-1:1);
  bindScreen();describe();surface(params.has('gravel'),true);
  cam.light=$('light').selectedIndex=lim(Number(params.get('light'))|0,0,2);
  lensMode(lim(Number(params.get('cam'))|0,0,6),true);
  if(params.has('demo'))demo(true,true);
  ready=true;$('hud').hidden=false;
  if(params.has('inspect')){
   // Optional reproducible example. Use a normal approach against the actual
   // rail at Elk Park. All geometry still comes from the live contacts.
   const example=params.get('impact')==='rail';
   if(example){
    demo(false,true);surface(false,true);
    car.reset(10782.3,1);car.speed=31;car.gear=4;car.x=-1.2;
    car.course=car.yaw=-65*Math.PI/180;car.settle(false);
    startDrive();
    for(let i=0;i<80;i++){
     car.step(dt,{},road,false);elapsed+=dt;driven+=Math.abs(car.speed)*dt
    }
    sceneTime=elapsed
   }
   inspect(params.get('inspect')==='chassis'?1:params.get('inspect')==='cabin'?2:0);
   if(example){inspection.orbit=-2.16;inspection.raise=.24;inspection.zoom=.87}
  }
  frame(performance.now());
  if(hasGPU)await device.queue.onSubmittedWorkDone();
  if(driving)$('loader').hidden=true;
  $('progress').style.width='100%';$('loader').style.opacity=0;$('loader').style.pointerEvents='none';
  setTimeout(()=>$('loader').hidden=true,400)
 }
 try{await boot()}catch(e){console.error(e);label('status','Could not start. '+e.message);$('loader').style.opacity=1}
})();
