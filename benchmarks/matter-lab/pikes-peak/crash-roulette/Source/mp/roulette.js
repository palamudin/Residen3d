// One clock for the whole grid. Only the room owner advances Car and the road.
const rrStandard=race;
const rr=(()=>{
 const spec=[[0,0,4,2],[2,2,1,3],[1,1,3,1],[8,8,6,3],[7,7,2,3],[6,6,0,1]];
 const roadSet=[[0,false],[0,true],[1,false],[4,true],[5,false],[6,false]];
 const roads=['Tarmac','Gravel','Rain','Mud','Deep snow','Ice'];
 const packs=['V8 / Race','Turbo / Rally','I6T / Wet','Blower / Mud','I6 / Chains','I4 / Studs'];
 const colors=['#ff4a29','#ffbd34','#2898ff','#bbf045','#f0ffff','#bd8aff'];
 const timing=[762,884,1020,1230,1380,1526,1660,1836];
 const pit=[{s:1048,end:1116,x:2.45},{s:1755,end:1812,x:2.45}];
 const items=timing.flatMap((s,i)=>['car','road'].map((kind,j)=>({s,kind,x:(i+j)%2?1.96:-1.96,value:0,active:true})));
 const listen=Object.assign(s=>road(s),road,{stepObstacles:null});
 const r={active:false,drivers:[],start:688,finish:1950,items,pit,colors,round:1,
  step,show,draw,stop,key,open,run,capture,pose,sound,paint:paintHUD,change:()=>true,pause(){},recover(){if(r.local)r.local.recover=true},
  switchTo,equip,reset:rescue,get view(){return !r.local||r.local.done},get menu(){return !$('rrMenu').hidden},
  get director(){return director},get net(){return net},get focus(){return r.view&&director?.driver?.c||car}};
 r.sectors=rrSectors(r);
 let tiles,director,net,saved,watch=false,clean=false,menuPause=false,ever=0,lastInfo=0;
 // Blend every rolling body on the same display clock. Camera tracking
 // samples the blended pose, while AI and contacts always use fixed ticks.
 const samples=new WeakMap();
 function capture(){
  if(!blendFrames)return;
  for(const {c} of r.drivers)if(c!==car){
   if(!samples.has(c))samples.set(c,makeMotionView(c));
   samples.get(c).capture()
  }
 }
 function pose(c){
  if(!blendFrames||paused||c.wrecked)return c;
  return (c===car?motionView:samples.get(c))?.view(carry*120)??c
 }
 const fitLevel=q=>q===100?2:q>=54?1:0;
 const fitNames=['Poor','Usable','Best'],fitInk=['#ffa18e','#ffdb86','#75ebbc'];
 const number=i=>i===1?218:209+i;
 const hudRoot=$('rrLive'),rivals=globalThis.peakRivals??=[];
 function equip(d,k){
  const c=d.c,[tyre,susp,m,b]=spec[k];d.kit=k;
  c.tyreChoice=tyre;c.suspensionChoice=susp;c.engine=m;c.box=b;c.settle(gravel);c.refit()
 }
 function switchTo(n){
  const [m,b]=roadSet[n];r.surface=n;r.base=b;r.cover=m;
  renderer.dust.clear();coating.set(m);applyRoad(b,true);
  for(const d of r.drivers)if(d.c!==car)d.c.settle(b)
 }
 function place(d,s,x){
  const c=d.c;c.reset(s,1);c.x=x;c.netId=d.id;equip(d,d.kit);
  c.prevS=c.s;c.prevX=x;c.prevYaw=c.yaw;c.rigid=new Car.Body(c);d.ai=null;d.repaired=0
 }
 function rescue(d){
  if(d.done||r.time<0||d.until>r.time)return;
  // Rejoin behind the incident. Never materialise on top of another driver.
  let s=lim(d.c.s||r.start,r.start-30,r.finish)-16,x=d.id%2?1.8:-1.8;
  for(let i=0;i<10&&r.drivers.some(o=>o!==d&&Math.abs(o.c.s-s)<6&&Math.abs(o.c.x-x)<2.4);i++)s-=7;
  // Tow out of the ravine. Preserve yielded metal, seals and glass.
  // The tow fits rolling spares only when a hub can no longer turn.
  const c=d.c,old={};
  for(const key of ['structure','chassisJ','damage','dents','partMask','fragments','seams','breakDir'])old[key]=c[key];
  const w=c.wheels,progress=d.repaired;
  place(d,s,x);Object.assign(c,old);d.repaired=progress;
  for(let i=0;i<4;i++){
   const a=w[i],b=c.wheels[i];
   if(a.lost||a.shaft<.1){
    c.structure.hubs.fill(0,i*3,i*3+3);
    if(c.fragments)c.fragments[10+i]=null;
    continue
   }
   for(const key of ['pressure','heldLoss','set','toeBias','camberBias','hubDamage','shaft','knuckle','bendAngle','bendForce'])b[key]=a[key]
  }
  c.rigid.hull=Car.fittedShell(c);c.sampleRoad(gravel);d.until=r.time+1.2;d.held=-1;d.pitting=false;d.recover=false;d.use=false;
  if(d===r.local)motionView.clear()
 }
 function remember(){
  for(const d of r.drivers)if(d.boundCar!==d.c){d.release?.();d.release=null;d.boundCar=null}
  for(const d of r.drivers)if(!d.boundCar){d.boundCar=d.c;d.release=rrRemember(d)}
 }
 function grid(){
  Object.assign(r,{time:-3,tick:-360,lockUntil:0,warning:-1,pendingAt:0,expiry:0,event:null,first:0,again:0});
  road.resetObstacles?.();tiles.reset();switchTo(0);
  // Rotate grid position between heats. The same driver keeps their speciality.
  for(const d of r.drivers){
   const i=(d.id-1+3*(r.round-1))%r.drivers.length;
   Object.assign(d,{kit:d.bot<0?0:rrCast[d.bot].kit,held:-1,done:false,rank:i+1,result:0,
    grudge:0,hitTime:-99,pitting:false,use:false,recover:false,until:0,flash:null});
   place(d,r.start-6.2*Math.floor(i/2)-(i%2)*.86,i%2?1.67:-1.67)
  }
  for(const [j,o] of items.entries())Object.assign(o,{active:true,value:(j+r.round)%6,wake:0});
  r.sectors.reset();director??=rrDirector(r);motionView.clear();lastMeter=-1;ever=r.round
 }
 function signal(d,kind){
  const e={time:r.time,id:d.id,kind};
  d.flash=e;r.event=e
 }
 function hit(a,b,v){
  if(v<.62)return;
  for(const [c,o] of [[a,b],[b,a]]){
   const d=r.drivers.find(d=>d.c===c);if(!d)continue;
   d.hitTime=r.time;d.grudge=o.netId;if(v>1.6)signal(d,'hit')
  }
 }
 function collect(d,from){
  const c=d.c;d.pitting=false;
  if(c.off||c.crashing||c.wrecked||!c.grounded||c.s<from)return;
  for(const p of pit)if(c.s>=p.s&&c.s<p.end&&Math.abs(c.x-p.x)<1.7&&c.longSpeed>1){
   d.pitting=true;const before=d.repaired;
   rrRepair(d,1/120);
   if(!before&&d.repaired>0&&d.repaired<1)signal(d,'repair')
  }
  for(const o of items){
   if(!o.active||from>o.s+.48||c.s<o.s-.48||Math.abs(c.x-o.x)>1.12)continue;
   if(o.kind==='road'){
    if(d.held>=0)continue;
    d.held=o.value;signal(d,'load')
   }else{equip(d,o.value);signal(d,'car')}
   o.active=false;o.wake=r.time+2.35
  }
 }
 function step(cmd){
  const h=1/120;
  if(menuPause)cmd={auto:true,brake:.6,throttle:0,steer:0};
  if(net&&!net.tick(cmd)){remember();return}
  const t=r.time=++r.tick/120;
  if(t<0)return;
  if(r.again&&t>=r.again){r.round++;grid();return}
  if(r.warning>=0&&t>=r.pendingAt){
   switchTo(r.warning);r.warning=-1;r.expiry=t+8;
   signal(r.drivers.find(d=>d.id===r.author)||r.drivers[0],'road')
  }else if(r.expiry&&t>=r.expiry&&r.warning<0){r.expiry=0;if(r.surface)switchTo(0)}
  for(const [j,o] of items.entries()){
   if(!o.active&&t<o.wake)continue;o.active=true;
   o.value=(Math.floor((t+.41*j)/3.6)+r.round*5+Math.floor(j/2)*5+(j%2)*2)%6
  }
  const moving=[],finishers=[];listen.looseOnRoad=road.looseOnRoad;
  for(const d of r.drivers){
   if(d.done){
    // The timing beam cuts controls, never momentum. Let steering unwind
    // while the driver lifts, then apply the service brakes in neutral.
    const c=d.c,elapsed=t-d.result,was=c.crashing,before=c.chassisJ;
    d.recover=d.use=false;
    c.step(h,{auto:false,clutch:true,pilot:true,steer:0,wheelAngle:c.steer*Math.exp(-5*h),
     throttle:0,brake:Math.max(.72*smooth(.22,.76,elapsed),.81*(1-smooth(1,4,Math.abs(c.speed))))},listen,r.base);
    if(!was&&c.crashing||c.chassisJ-before>21000){signal(d,'hit');r.contactTick=r.tick}
    moving.push(c);
    continue
   }
   const c=d.c;
   if(d.recover){d.recover=false;rescue(d)}
   const input=d.bot>=0?rrBot(d,r,h):d===r.local?cmd:d.remote||{brake:1,auto:true};
   if(d.use&&d.held>=0&&r.warning<0&&t>=r.lockUntil&&t>=d.until){
    r.warning=d.held;r.pendingAt=t+1.5;r.lockUntil=t+5;r.author=d.id;d.held=-1
   }
   d.use=false;d.before=c.s;
   const crash=c.crashing,work=c.chassisJ;
   if(t>=d.until)c.step(h,input,listen,r.base);
   if(!crash&&c.crashing||c.chassisJ-work>21000)signal(d,'hit');
   moving.push(c)
  }
  Car.pair(moving,r.tick,hit);
  road.stepObstacles(h);coating.tick(h);
  for(const d of r.drivers){
   const c=d.c;
   if(d.done){
    if(!c.off&&!c.wrecked){coating.mark(c,gravel);if(gravel&&coating.mode<2&&c.grounded&&Math.abs(c.roll+c.tumbleRoll)<.3&&Math.abs(c.pitch+c.tumblePitch)<.3)imprint(c,h)}
    continue
   }
   if(!Number.isFinite(c.s+c.x+c.speed+c.yaw+(c.runout??0))){rescue(d);continue}
   if(c.off){d.pitting=false;continue}
   coating.mark(c,gravel);
   if(gravel&&coating.mode<2&&!c.wrecked&&c.grounded&&Math.abs(c.roll+c.tumbleRoll)<.3&&Math.abs(c.pitch+c.tumblePitch)<.3)imprint(c,h);
   collect(d,d.before);
   if(c.s>=r.finish)finishers.push(d)
  }
  for(const d of finishers){
   d.done=true;d.result=t-h*lim((d.c.s-r.finish)/Math.max(.001,d.c.s-d.before));signal(d,'finish');
   d.c.throttle=0;d.pitting=false;d.use=d.recover=false;if(!r.first)r.first=t
  }
  const order=r.drivers.slice().sort((a,b)=>a.done?b.done?a.result-b.result:-1:b.done?1:b.c.s-a.c.s);
  order.forEach((d,i)=>d.rank=i+1);r.sectors.tick();
  if(r.first&&!r.again&&(order.at(-1).done||t-r.first>50))r.again=t+6
 }
 function run(view,name=''){
  if(r.active)return;
  $('overlay').inert=false;wake();name=name.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ').slice(0,36);$('rrMenu').hidden=true;watch=view;clean=view;
  saved={tyreChoice:car.tyreChoice,suspensionChoice:car.suspensionChoice,engine:car.engine,box:car.box,
    road:gravel,cover:coating.mode,mode:cam.mode,free:freeDrive};
  demo(false,true);freeDrive=true;reset(r.start,false,1);startDrive();
  tiles=peakTiles();tiles.enter(memory);race=r;r.active=true;r.round=1;
  r.drivers=rrCast.map((p,i)=>({id:i+1,bot:!i&&!watch?-1:i,name:!i&&!watch?'You':p.name,c:i?new Car():car}));
  r.local=watch?null:r.drivers[0];r.framing=null;remember();grid();
  $('rrLens').innerHTML=['Director',...director.names].map(n=>'<option>'+n+'</option>').join('');
  net=name?rrLink(r,name,watch,tiles):null;
  document.body.classList.toggle('rrClean',clean);menuPause=false;lastInfo=-1;show(performance.now(),0);redraw=true
 }
 let voiceTime=0;
 function sound(dt){
  if(!motor.ctx)return;
  voiceTime+=dt;
  if(voiceTime<.014||paused||muted)return;
  const camCar=r.focus,p=rig(camCar,{poseOnly:true},gravel,0);
  const camShot=r.view?director?.camera.drone:null;
  const eye=camShot?.eye??p.center;
  const side=camShot?Vnorm(cross3(camShot.aim,[0,1,0])):p.x;
  const sources=[];
  for(const c of rivals){
   if(c===camCar||Math.abs(c.s-camCar.s)>106)continue;
   const a=Vsub(rig(c,{poseOnly:true},gravel,0).center,eye);
   const range=Math.hypot(...a);
   if(range>67)continue;
   sources.push({id:c.netId,engine:c.engine,range,pan:lim(dot3(a,side)/Math.max(2,range),-.96,.96),
    load:lim(c.throttle||0),rpm:c.rpm,cut:camShot?director.cut:0})
  }
  motor.gridMix(sources,voiceTime);voiceTime=0
 }
 function stop(){
  if(!r.active)return;
  motor.gridMix(null,0);net?.close();net=null;
  for(const d of r.drivers)d.release?.();
  rivals.length=0;r.drivers=[];r.active=false;race=rrStandard;director=null;
  document.body.classList.remove('rrWatch','rrPlaying','rrClean');hudRoot.hidden=$('rrPause').hidden=true;
  menuPause=false;tiles.leave(memory);freeDrive=saved.free;
  car.tyreChoice=saved.tyreChoice;car.suspensionChoice=saved.suspensionChoice;car.engine=saved.engine;car.box=saved.box;car.netId=0;$('boostGauge').hidden=!car.motorSpec.boostBar;
  coating.set(saved.cover);applyRoad(saved.road,true);cam.mode=saved.mode;
  reset(0,false,1);titleScreen()
 }
 function escape(){
  if(!r.active)return;
  menuPause=!menuPause;controlsOff();$('rrPause').hidden=!menuPause;
  if(!net){paused=menuPause;carry=0;last=0;redraw=true;updateMotor(.016)}
  label('rrPauseTitle',net?'Room still running':'Race paused');
  if(menuPause){
   $('rrDeck').hidden=!r.view;
   if(r.view){
    const choice=$('rrLens');
    choice.selectedIndex=director.autoMode?0:director.index+1;
    $('rrSubject').innerHTML=r.drivers.map(d=>'<option>'+d.name+'</option>').join('');
    $('rrSubject').selectedIndex=r.drivers.indexOf(director.driver);
   }
   $('rrResume').focus()
  }
 }
 function show(now,dt){
  if(!r.active)return;
  $('boostGauge').hidden=!car.motorSpec.boostBar;
  if(ever!==r.round){ever=r.round;motionView.clear()}
  r.sectors.show(r.time);
  document.body.classList.toggle('rrWatch',r.view);document.body.classList.add('rrPlaying');
  if(r.view&&!paused)director.update(dt);
  const focus=r.focus;
  rivals.length=0;
  for(const d of r.drivers)if(d.c!==focus)rivals.push(d.c);
  hudRoot.hidden=clean||menuPause;
  if(!hudRoot.hidden&&(now-lastInfo>55||lastInfo<0)){lastInfo=now;paintHUD()}
 }
 function draw(g,origin,c,s,px){
  for(const d of r.drivers)if(d!==r.local){
   const a=d.c,p=at(a.off?fallLane(a):road(a.s),a.x),dx=p[0]-origin[0],dz=p[2]-origin[2];
   g.beginPath();g.arc((dx*c+dz*s)*px,(dz*c-dx*s)*px,10,0,tau);g.fillStyle=rrCast[d.id-1].color;g.fill();g.lineWidth=3;g.strokeStyle='white';g.stroke()
  }
 }
 function paintHUD(){
  const d=r.view?director?.driver:r.local;if(!d)return;
  $('rrRun').style.borderColor=rrCast[d.id-1].color;
  const t=r.time,rank=[...r.drivers].sort((a,b)=>a.rank-b.rank);
  label('rrPlace',d.rank+' / '+rank.length+'   '+d.name+'   #'+number(d.id));
  const best=r.sectors.latest,record=best&&best.age<=4&&r.drivers.find(o=>o.id===best.id);
  label('rrFast',record?'Best S'+best.sector+'   '+record.name+'   '+best.time.toFixed(3)+' s'+(best.gap?'   −'+best.gap.toFixed(3):''):'');
  label('rrCall',r.view?(director.autoMode?'Director   /   '+director.reason:'Manual')+'    ·    '+Math.round(director.camera.drone.fov)+'°':'');
  label('rrHeat','Heat '+String(r.round).padStart(2,'0')+'   ·   '+(r.view?director.label:Math.max(0,Math.ceil(r.finish-d.c.s))+' m'));
  label('rrRoad',roads[r.surface]+(r.expiry>t&&t>0?'   '+(r.expiry-t).toFixed(1)+'s':''));
  const fit=fitLevel(Car.affinity(d.kit,r.surface));
  label('rrMatch',packs[d.kit]+'   /   '+fitNames[fit]+' grip');
  $('rrMatch').style.borderColor=colors[d.kit];
  $('rrMatch').style.color=fitInk[fit];
  $('rrRoad').style.borderColor=colors[r.surface];
  const load=d.held;
  const status=r.warning>=0?roads[r.warning]+' in '+(r.pendingAt-t).toFixed(1)+' s':d.pitting?(d.c.damage>0||d.repaired>0&&d.repaired<1?'Repair   '+Math.round(100*d.repaired)+'%':'Pit   /   Clear'):
    d.until>t?'Rejoining':load<0?'◇   Road slot empty':'◆   '+roads[load]+(r.lockUntil>t?'  ·  '+(r.lockUntil-t).toFixed(1)+'s':r.view?'':'   [ B ]');
  label('rrPower',status);$('rrPower').style.color=colors[r.warning>=0?r.warning:load]||'#f1f5fa';
  $('rrPower').disabled=r.view||load<0;
  const soon=items.filter(o=>o.active&&o.s>d.c.s&&o.s<d.c.s+95).sort((a,b)=>a.s-b.s||a.x-b.x);
  const fitHint=o=>{
   const score=o.kind==='road'?Car.affinity(d.kit,o.value):Car.affinity(o.value,r.warning>=0?r.warning:r.surface);
   return ['−','•','★'][fitLevel(score)]
  };
  const next=soon.filter(o=>o.s===soon[0]?.s).map(o=>(o.x<0?'L  ':'R  ')+(o.kind==='road'?'◆ '+roads[o.value]:'⬡ '+packs[o.value])+' '+fitHint(o));
  const service=pit.find(p=>p.s-d.c.s<85&&p.s>d.c.s);
  label('rrNext',service?'Pit right    +    '+Math.ceil(service.s-d.c.s)+' m':next.join('     /     '));
  label('rrPeers',net?net.status:'');
  label('rrGo',t<0?String(Math.ceil(-t)):t<.58?'GO':d.done&&t-d.result<1.8?'P'+d.rank:'');
  const results=r.again>0||r.view&&rank.some(a=>a.done);
  label('rrOrder',results?rank.map(o=>o.rank+'   '+o.name+'    '+(o.done?timeText(o.result):r.again?'DNF':Math.ceil(r.finish-o.c.s)+' m')).join('\n')+
   (r.again?'\n\nNext heat  ·  '+Math.max(0,Math.ceil(r.again-t))+' s':''):'');
  $('rrOrder').hidden=!results
 }
 function open(){
  if(pilot)demo(false,true);
  $('overlay').inert=true;$('rrMenu').hidden=false;$('rrRace').focus()
 }
 function back(){$('overlay').inert=false;$('rrMenu').hidden=true;focusHome(3)}
 function action(k){
  if(k==='Escape'){escape();return}
  if(menuPause)return;
  if(k==='KeyH'){clean=!clean;document.body.classList.toggle('rrClean',clean);return}
  if(k==='KeyM'){if(!muted&&motor.ctx?.state!=='running')wake();else audio();return}
  if(r.view){
   if(k==='BracketRight'||k==='BracketLeft')director.target(k==='BracketLeft'?-1:1);
   if(k==='KeyC')director.shot(1);
   if(/^Digit[0-9]$/.test(k))director.select((Number(k[5])+9)%10);
   if(k==='KeyO')director.select(7);
   if(k==='Backspace')director.resetLens();
   if(k==='KeyA')director.auto()
  }else if(k==='KeyB')r.local.use=true;
  else if(k==='KeyR')r.recover()
 }
 function key(e){
  if(r.menu){
   if(e.code==='Escape'){e.preventDefault();back()}
   if(e.code==='Enter'&&e.target===$('rrRoom')&&!e.repeat){e.preventDefault();$('rrRace').click()}
   return true
  }
  if(!r.active||e.altKey||e.metaKey)return false;
  if(menuPause&&e.code!=='Escape')return true;
  const k=e.code;
  if(!menuPause&&!r.view&&([...driveKeys,'KeyX','KeyQ','KeyE','KeyC','KeyZ','KeyV'].includes(k)))return false;
  if(/^F[0-9]+$/.test(k)||k==='Tab'||k==='Enter'&&menuPause)return true;
  e.preventDefault();if(!e.repeat)action(k);return true
 }
 function padInput(pressed){
  if(r.menu){
   if(pressed(1))back();
   else if(pressed(0)||pressed(9))$('rrRace').click();
   else if(pressed(3))$('rrWatch').click();return
  }
  if(pressed(9))action('Escape');
  else if(menuPause){if(pressed(1))stop();else if(pressed(0))escape()}
  else if(r.view){
   if(pressed(14)||pressed(15))action(pressed(14)?'BracketLeft':'BracketRight');
   if(pressed(3))action('KeyC');if(pressed(0))action('KeyA');if(pressed(8))action('KeyH')
  }else{
   if(pressed(14)||pressed(3))action('KeyB');if(pressed(1))r.recover();
   if(pressed(15))lensMode()
  }
 }
 Object.assign(r,{padInput,action,getPause:()=>menuPause});
 $('rrRoster').innerHTML=rrCast.map((p,i)=>'<article style="--ink:'+colors[p.kit]+'"><b>#'+number(i+1)+' &nbsp; '+p.name+'</b><em>'+p.tag+'</em><p>'+p.story+'</p></article>').join('');
 function guide(kits){
  $('rrPeople').setAttribute('aria-pressed',String(!kits));$('rrKits').setAttribute('aria-pressed',String(kits));
  $('rrRoster').hidden=kits;$('rrChart').hidden=!kits;
  if(!kits||$('rrChart').innerHTML)return;
  const titles=['Race','Rally','Wet','Crawler','Chains','Studs'];
  const row=titles.map((name,k)=>'<tr><th scope="row" style="color:'+colors[k]+'">'+name+'</th>'+roads.map((road,s)=>{
   const q=Car.affinity(k,s);
   return '<td data-fit="'+fitLevel(q)+'" title="'+name+' on '+road+'">'+q+'</td>'
  }).join('')+'</tr>').join('');
  $('rrChart').innerHTML='<h3>Kit rating &nbsp; / &nbsp; 100 max</h3><table><thead><tr><th>Kit</th>'+
   ['Dry','Gravel','Rain','Mud','Snow','Ice'].map((road,i)=>'<th scope="col" style="color:'+colors[i]+'">'+road+'</th>').join('')+
   '</tr></thead><tbody>'+row+'</tbody></table><div class="rrKey">'+fitNames.map((word,i)=>'<b style="color:'+fitInk[i]+'">'+['−','•','★'][i]+' '+word+'</b>').reverse().join('')+'</div>'+
   '<p class="rrBrief"><strong>◆ Road</strong> &nbsp; Read across. Bank a surface where your kit has an edge over the car ahead.</p>'+
   '<p class="rrBrief"><strong>⬡ Car</strong> &nbsp; Read down. A hexagon changes your kit immediately. If a switch is coming, the pickup hint rates it for the next surface.</p>'+
   '<p class="rrBrief">Ratings compare setups on each surface. Camber, speed, damage and the line you take still count.</p>';
 }
 $('rrPeople').onclick=()=>guide(false);$('rrKits').onclick=()=>guide(true);
 // No need to leave the active menu and look for a separate game file.
 $('rrPeer').onclick=$('rrLobby').onclick=$('rrStage').onclick=()=>{
  if(race.active)return;
  if(race.menu)$(peerDefault?'peerBack':'npBack').click();else titleScreen();
  open()
 };
 $('rrLens').onchange=()=>{
  const k=$('rrLens').selectedIndex-1;
  if(k<0)director.auto();else director.select(k);
  $('rrSubject').selectedIndex=r.drivers.indexOf(director.driver);redraw=true
 };
 $('rrSubject').onchange=()=>{
  director.target($('rrSubject').selectedIndex-r.drivers.indexOf(director.driver));
  $('rrLens').selectedIndex=director.index+1;redraw=true
 };
 $('rrResume').onclick=escape;$('rrQuit').onclick=stop;$('rrBack').onclick=back;
 $('rrRace').onclick=()=>run(false,$('rrRoom').value.trim().toLowerCase());
 $('rrWatch').onclick=()=>run(true,$('rrRoom').value.trim().toLowerCase());
 $('rrPower').onclick=()=>action('KeyB');
 return r
})();
