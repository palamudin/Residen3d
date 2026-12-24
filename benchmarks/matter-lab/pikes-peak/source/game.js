(async function run(){
 const $=id=>document.getElementById(id),label=(id,v)=>{v=String(v);if($(id).textContent!==v)$(id).textContent=v};
 const memory=createMemory(status=>label('savedRoad',status));
 let screen=$('scene'),renderer,context=null,device=null,hasGPU=false,failed=false,reason='';
 const car=new Car(),motor=new MotorAudio(),cam={mode:0,light:0,air:1,zoom:1,orbit:0,raise:0,exposure:1};
 const held=new Set(),touch=new Map(),dt=1/120,nav=$('map').getContext('2d');
 let liteCap=1440,slowFrames=0,returnView=0,exterior=0;
 let elapsed=0,sceneTime=0,started=false,finished=false,paused=false,pilot=false,muted=false,auto=true;
 let driving=false,hud=true,gravel=false,ready=false,shift=0,noticeUntil=0,scale=1,drag=null,driven=0;
 let redraw=true,last=0,carry=0,prevDraw=-1,drawTime=0,stats={},lastMeter=-1;
 const params=new URLSearchParams(location.search),pace=drivePacing();
 let matched=false;
 function finishComparison(){
  if(matched&&memory.endComparison())settleRoad()
 }
 const report=async(str,p)=>{label('status',str);$('progress').style.width=(p|| (str.startsWith('Building')?48:78))+'%';await new Promise(ok=>setTimeout(ok,20))};
 // Map selection is a preview. Nothing on the car or the road changes until
 // the driver accepts. Pausing at an arbitrary station keeps exact precision.
 let home=false,homeItem=0;
 const items=['quick','course','settings','bench','meters'];
 function focusHome(i){
  homeItem=(i+items.length)%items.length;
  $(items[homeItem]).focus({preventScroll:true})
 }
 function titleScreen(){
  if(cam.drone)flight(false);
  if(!paused)pause(true);
  gradePrompt(false);home=true;
  $('overlay').classList.add('atHome');
  $('panel').hidden=$('explore').hidden=$('resume').hidden=true;
  $('homeBack').hidden=$('launch').hidden=false;
  focusHome(homeItem)
 }
 function homeAction(i){
  homeItem=i;
  if(i===0){
   freeDrive=true;demo(false,true);
   if(started||finished||car.wrecked){road.resetObstacles?.();reset(0,false,1)}else pause(false);
   startDrive();return
  }
  $('launch').hidden=true;
  if(i===1){openCourse();return}
  $('panel').hidden=false;pauseActions();
  showPage([0,0,1,3,4][i],true)
 }
 for(const [i,id] of items.entries()){
  $(id).onclick=()=>{wake();homeAction(i)};
  $(id).onkeydown=e=>{
   const n={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
   if(n!==undefined){e.preventDefault();focusHome(n)}
  }
 }
 $('homeBack').onclick=titleScreen;
 $('mainMenu').onclick=()=>{homeItem=0;titleScreen()};
 let freeDrive=params.has('free'),selecting=false,drawCourse=null;
 let targetS=0,targetDir=1,backToPause=false;
 const landmarkStation=i=>i===LANDMARKS.length-1?END:LANDMARKS[i][0];
 const driveHere=()=>targetS===car.s&&targetDir===car.direction&&!finished&&!car.wrecked;
 function locate(station,dir=targetDir){
  targetS=lim(station,0,END);
  targetDir=targetS===0?1:targetS===END?-1:dir;
  $('distance').value=String(Math.round(targetS));
  const km=(targetS*.001).toFixed(3)+' km',alt=Math.round(road(targetS).p[1]).toLocaleString('en-US')+' m';
  label('stationKm',km);label('stationAlt',alt+' elevation');
  $('distance').setAttribute('aria-valuetext',km+' from base');
  const i=LANDMARKS.findIndex((_,i)=>Math.abs(landmarkStation(i)-targetS)<.5);
  $('freePoint').selectedIndex=i+1;
  $('freeDir').value=String(targetDir);
  for(const [name,s] of [['fromBase',0],['fromCar',car.s],['fromTop',END]]){
   $(name).setAttribute('aria-pressed',s===targetS&&(name!=='fromCar'||(s>0&&s<END)))
  }
  label('courseNote',$('courseMode').selectedIndex===1?'Drive to the finish in the selected direction. Starting a timed stage resets the car.':
   driveHere()&&started?'Continue here with your current car and damage, or choose a new starting point.':'Drive both ways without a finish screen. The car stops and turns back at either end.');
  drawCourse(targetS,targetDir,car.s)
 }
 function openCourse(){
  if(!ready||examining||selecting||!$('confirmGrade').hidden)return;
  backToPause=paused;
  if(!paused)pause(true);
  selecting=true;$('launch').hidden=true;
  $('panel').hidden=true;$('explore').hidden=false;
  if(!drawCourse){
   drawCourse=makeCourseMap($('courseMap'),s=>locate(s));
   $('freePoint').add(new Option('Custom position',''));
   $('freePoint').options[0].disabled=true;
   LANDMARKS.forEach(([s,name],i)=>$('freePoint').add(new Option(name+' · '+txtDist(s)+' km',landmarkStation(i))))
  }
  $('courseMode').selectedIndex=0;$('courseLight').selectedIndex=cam.light;
  $('freeRoad').selectedIndex=+gravel;
  locate(car.s,car.direction);
  $('explore').scrollTop=0;$('startFree').focus({preventScroll:true})
 }
 function leaveCourse(){
  selecting=false;$('panel').hidden=false;$('explore').hidden=true;
 }
 function cancelCourse(){
  leaveCourse();
  if(home)titleScreen();
  else if(!backToPause)pause(false);
  else $(activePage?menuTabs[activePage]:'chooseFree').focus({preventScroll:true})
 }
 function launchFree(){
  if(!selecting)return;
  if(cam.drone)flight(false);
  leaveCourse();freeDrive=$('courseMode').selectedIndex!==1;
  cam.light=$('light').selectedIndex=$('courseLight').selectedIndex;
  const loose=$('freeRoad').selectedIndex===1;
  if(loose!==gravel)surface(loose,true);
  if(freeDrive&&driveHere()){
   demo(false,true);
   pause(false)
  }else reset(targetS,false,targetDir);
  lastMeter=-1;startDrive()
 }
 function launchStage(s,dir){
  freeDrive=false;reset(s,false,dir)
 }
 $('free').onclick=$('chooseFree').onclick=openCourse;
 $('closeRoute').onclick=cancelCourse;$('startFree').onclick=launchFree;
 $('fromBase').onclick=()=>locate(0);
 $('fromCar').onclick=()=>locate(car.s,car.direction);
 $('fromTop').onclick=()=>locate(END);
 $('courseMode').onchange=()=>locate(targetS);
 $('freePoint').onchange=()=>locate(+$('freePoint').value);
 $('distance').oninput=()=>{
  const s=+$('distance').value;locate(s>=Math.floor(END)?END:s)
 };
 $('freeDir').onchange=()=>{
  const d=+$('freeDir').value;
  locate(d===1&&targetS===END?0:d===-1&&targetS===0?END:targetS,d)
 };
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
 // A zero entry keeps each view's original lens and speed response.
 const lenses=Array(8).fill(0);
 try{
   const stored=JSON.parse(localStorage.getItem('peak-fov-07'));
   if(Array.isArray(stored))lenses.forEach((_,i)=>{
    if(Number.isInteger(stored[i])&&stored[i]>=30&&stored[i]<=90)lenses[i]=stored[i]
   })
 }catch{}
 function syncFov(){
   const n=cam.mode;
   cam.fov=lenses[n];
   const base=drivingLens(n,car.speed);
   const value=cam.fov||Math.round(Math.atan(base)*360/Math.PI);
   $('fov').value=String(value);
   $('fov').setAttribute('aria-valuetext',value+' degrees'+(cam.fov?'':' automatic'));
   label('fovLabel',(cam.fov?'':'Auto · ')+value+'°');
   $('autoFov').setAttribute('aria-pressed',!cam.fov)
 }
 function setFov(value,persist=true){
   lenses[cam.mode]=value?lim(Math.round(value),30,90):0;
   syncFov();redraw=true;
   if(persist)try{localStorage.setItem('peak-fov-07',JSON.stringify(lenses))}catch{}
 }
 $('fov').oninput=()=>setFov(+$('fov').value);
 $('autoFov').onclick=()=>setFov(0);
 function lensMode(n=(cam.mode+1)%8,silent=false){
   if(cam.drone)flight(false);
   if(n<5||n===7)returnView=n;
   if(n<5)exterior=n;
   cam.mode=n;cam.orbit=0;cam.raise=0;cam.zoom=1;drag=null;
   $('cameraMode').selectedIndex=n;syncFov();
   lastMeter=-1;redraw=true;
   if(!silent)msg($('cameraMode').value)
 }
 // Keep the lens, chase orbit and input state independent of the drone.
 let lookX=0,lookY=0,guideUntil=0;
 function flightUI(){
   const active=!!cam.drone&&!paused;
   $('hud').hidden=paused||!hud||active;
   $('touch').hidden=paused||active;
   $('droneReturn').hidden=$('droneGuide').hidden=!active||!guideUntil;
   label('droneLabel',cam.drone?'Return to car':'Fly drone');
   if(active)label('marks',cam.drone.shot?'Playing · 3 stop':
    '1 '+(cam.drone.marks?.[0]?'start saved':'set start')+' · 2 '+(cam.drone.marks?.[1]?'end saved':'set end')+' · 3 fly shot (10 s)');
   if(active)label('droneState','Drone · '+Math.round(cam.drone.fov)+'° · '+(cam.drone.lock?'Tracking car':'Free look')+' · '+(pilot?'Demo':'Car paused'))
 }
 function flight(on){
   if(!!cam.drone===on||on&&(!hasGPU||!ready||examining||finished||pace.running))return;
   controlsOff();pace.reset();carry=0;redraw=true;lastMeter=-1;
   cam.drone=on?initDrone(car,cam,gravel,sceneTime):null;
   document.body.classList.toggle('flying',on);
   guideUntil=on?performance.now()+4000:0;
   flightUI()
 }
 function droneZoom(step){
   cam.drone.shot=null;cam.drone.fov=lim(cam.drone.fov+step,24,90);redraw=true;
   flightUI()
 }
 function fly(delta){
   const axis=(pos,neg)=>+held.has(pos)-held.has(neg);
   const shot=cam.drone.shot;
   stepDrone(cam.drone,delta,{
    forward:axis('KeyW','KeyS'),right:axis('KeyD','KeyA'),up:axis('KeyE','KeyQ'),
    yaw:axis('ArrowRight','ArrowLeft'),pitch:axis('ArrowUp','ArrowDown'),
    fast:held.has('ShiftLeft')||held.has('ShiftRight'),dx:lookX,dy:lookY,back:lookingBack()
   });
   lookX=lookY=0;
   if(shot&&!cam.drone.shot)flightUI()
 }
 function demo(v=!pilot,silent=false){
   if(v&&car.wrecked)return;
   if(!v&&pace.running)pace.stop();
   if(!v)finishComparison();
   pilot=v;$('demo').classList.toggle('active',v);$('demo').setAttribute('aria-pressed',v);
   $('demo').querySelector('use').setAttribute('href',v?'#wheel':'#play');
   $('demo').querySelector('span').textContent=v?'Take over':'Demo drive';
   if(!silent)msg(v?'Demo on  ·  Steer to take over':'Manual control');
   if(v){startDrive();held.clear();touch.clear();auto=true;$('gearing').selectedIndex=0;shift=0}
   if(cam.drone)flightUI()
 }
 let volumeStep=0;
 function audio(){
   muted=!muted;$('soundSetting').selectedIndex=muted?4:volumeStep;
   if(!muted)wake();
   $('speaker').setAttribute('href',muted?'#quiet':'#sound');$('audio').setAttribute('aria-pressed',muted);msg(muted?'Sound off':'Sound on');updateMotor(.016)}
 function updateMotor(delta){
   motor.update(car,gravel,delta,paused||!!cam.drone&&!pilot,muted,!cam.drone&&cam.mode===7&&!lookingBack())
 }
 function grassSample(row){
   if(!Number.isFinite(row?.grassTilesBuilt)||!Number.isFinite(row.grassTilesHit)||!Number.isFinite(row.grassRootsBuilt))return '';
   return 'Last cache sample · '+row.grassTilesBuilt.toLocaleString('en-US')+' tiles built · '+row.grassTilesHit.toLocaleString('en-US')+' hits · '+row.grassRootsBuilt.toLocaleString('en-US')+' new roots'+(row.grassUncached?' · '+row.grassUncached.toLocaleString('en-US')+' uncached tiles':'')
 }
 function readPacing(){
   const a=pace.report(),fixed=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
   label('runWindow',a.count?(a.done?'Test   ·   ':'')+fixed(a.seconds,1)+' s   ·   '+a.count.toLocaleString('en-US')+(a.count===1?' frame':' frames'):'No samples');
   label('deviceLabel',a.scenario||[(hasGPU?'WebGPU':'Lite'),screen.width+'×'+screen.height,' · ',gravel?'Gravel':'Tarmac'].join(' '));
   label('paceRate',fixed(a.fps,1));label('paceLow',fixed(a.slow,1));label('pace99',fixed(a.p99));
   $('sampleRun').disabled=false;
   label('benchQuality',cam.preset+' · '+cam.scale+'%');
   $('benchCompare').hidden=!hasGPU;
   if(hasGPU){
    const {scores,id,saved}=pace.compare(a,matched);
    for(const scale of [100,150,200]){
     for(const preset of ['Ultra','Field','Apex','Resident']){
      const slot=preset+scale,r=scores[slot];
      $('link'+slot).classList.toggle('lastRun',slot===id);
      label('score'+slot,r?r.w+'×'+r.h+' · '+fixed(r.fps,1)+' FPS · '+fixed(r.raf,1)+' RAF/s\n'+
       (r.timed?'GPU P95 '+fixed(r.p95)+' ms'+(r.timed<r.count?' · partial':''):'GPU timing unavailable'):'')
     }
     const diffs=[];
     for(const [prefix,base,name] of [['Apex','Ultra','Apex'],['Field','Ultra','Grass only'],['Resident','Apex','Resident vs Rebuild']]){
      const p=scores[prefix+scale],u=scores[base+scale];
      if(!u||!p)continue;
      if(u.w!==p.w||u.h!==p.h){diffs.push(name+' · size mismatch');continue}
      if(Number.isFinite(u.p95)&&Number.isFinite(p.p95)){
       const diff=p.p95-u.p95;
       diffs.push(name+' P95 '+(diff>0?'+':'')+fixed(diff)+' ms'+(u.timed<u.count||p.timed<p.count?' · partial':''))
      }
     }
     label('delta'+scale,diffs.join('\n'))
    }
    label('compareNote','Forest · 688 m · 56° FOV · Morning. Runs use fresh gravel and preserve saved tracks. Resident compares against Apex Rebuild. Other deltas use Ultra. Save CSV before switching runs. '+
     (saved?'Latest results stay in this tab.':'Tab storage unavailable.'))
   }
   $('gpuBudget').hidden=!a.gpu;
   for(const b of a.budgets||[]){
    const k=b.hz;
    $('left'+k).classList.toggle('exceeded',b.margin<0);
    label('left'+k,fixed(Math.abs(b.margin))+' ms '+(b.margin<0?'over':'left'));
    label('over'+k,'at P95 · '+b.over+' over budget')
   }
   $('legResults').hidden=!a.count||!a.mixed;
   if(a.count&&a.mixed){
    const legs=Array.from({length:4},()=>({ms:0,n:0,road:''}));
    for(const row of a.list){
     const l=legs[row.phase-1];l.ms+=row.interval;l.n++;l.road=row.surface
    }
    $('legResults').innerHTML=legs.map((l,i)=>'<span class="'+(l.road==='Gravel'?'dirt':'')+'">'+i*5+'–'+(i+1)*5+' s &nbsp; '+l.road+'<b>'+(l.n?fixed(1000*l.n/l.ms,1)+' FPS':'—')+'</b></span>').join('')
   }
   $('exportRun').disabled=!a.count;
   const c=$('pacingGraph'),ctx=c.getContext('2d');
   c.hidden=!a.count;
   if(!a.count){
    label('paceNumbers','Drive for a few seconds or start a timed run.');
    label('renderNumbers','');label('passSummary',hasGPU?'Pass timings appear after a run on devices that support timestamps.':'GPU timings unavailable in Lite mode');return
   }
   label('paceNumbers',[
    'Median '+fixed(a.p50)+'   ·   P95 '+fixed(a.p95)+'   ·   Max '+fixed(a.worst)+' ms',
    a.stalls+' over 12.5 ms   ·   '+a.held+' callbacks skipped while busy',
    'CPU P95 '+fixed(a.cpu)+' ms   ·   Submit interval P95 '+fixed(a.submit)+' ms'
   ].join('\n'));
   const stamps=a.gpu;
   const extra=['Browser callbacks '+fixed(a.rafHz,1)+'/s  ·  Display presentation is unmeasured'];
   if(a.completed)extra.push('Completion callback P95 '+fixed(a.callback)+' ms  ·  Includes browser delay');
   if(a.shadow){
    const s=a.shadow;
    extra.push('Static shadows  ·  '+(s.cached?fixed(100*s.reuse,1)+'% reused  ·  '+fixed(100*s.redrawn,2)+'% mean area redrawn':'Full redraw every frame'))
   }
   const plants=a.list.at(-1);
   if(Number.isFinite(plants?.blades)&&Number.isFinite(plants.shrubs)){
    extra.push('Last grass sample · '+plants.blades.toLocaleString('en-US')+' blades · '+(plants.blooms||0).toLocaleString('en-US')+' blooms · '+plants.shrubs.toLocaleString('en-US')+' shrubs and saplings'+(plants.grassOverflow?' · '+plants.grassOverflow+' culled at limit':''))
   }
   if(a.settings.resident){
    extra.push('Grass draw list reused · '+a.list.reduce((n,r)=>n+r.grassReused,0)+' of '+a.count+' frames');
    const sample=grassSample(plants);if(sample)extra.push(sample)
   }
   label('renderNumbers',extra.join('\n'));
   if(stamps){
     const names={span:'Frame span',scene:'Scene',probe:'Canopy probe',bounce:'GI and shafts',meadow:'Grass cull',shadows:'Shadows',mirror:'Mirrors',road:'Road relief',volume:'Dust field',march:'Ray march',post:'Post'+(a.settings.reflections?' + SSR':'')+(a.settings.aa?' + AA':''),sky:'Sky bake',deform:'Car damage'};
     const timing=(k)=>names[k].padEnd(13)+stamps[k].map(n=>fixed(n).padStart(8)).join('');
     label('passSummary',['GPU ms'.padEnd(13)+'     P50     P95',...Object.keys(names).filter(k=>stamps[k]?.[1]>0).map(timing),
      a.timed+' of '+a.count+' frames timed'].join('\n'))
   }else label('passSummary',!hasGPU?'GPU timings unavailable in Lite mode':device.features.has('timestamp-query')?'No GPU timestamps returned':'GPU timestamps unavailable');
   // Keep spikes even when several draws fall inside one column.
   ctx.clearRect(0,0,800,148);
   const ceiling=Math.max(16.67,a.worst*1.07),y=ms=>141-130*ms/ceiling;
   const bins=new Float32Array(Math.min(400,a.count));
   a.list.forEach((s,i)=>{const j=Math.floor(i*bins.length/a.count);bins[j]=Math.max(s.interval,bins[j])});
   const dx=800/bins.length;
   bins.forEach((v,i)=>{ctx.fillStyle=v>12.5?'#ff7849':'#62c2ce';ctx.fillRect(dx*i,y(v),Math.ceil(dx),141-y(v))});
   const cut=y(1000/120);
   ctx.fillStyle='#ffe2b2';ctx.fillRect(0,cut-1,800,2);
   ctx.fillStyle='#111720f5';ctx.fillRect(0,cut-30,194,29);
   ctx.fillStyle='#ffe2b2';ctx.font='bold 21px sans-serif';ctx.fillText('120 Hz  ·  8.33 ms',7,cut-8);
 }
 function sampleRun(mixed=false){
   if(!ready)return;
   if(cam.drone)flight(false);
   $('benchCompare').open=params.has('compare');
   if(paused)pause(false);
   freeDrive=true;
   demo(true,true);pace.reset(true,mixed)
 }
 $('benchPlan').onchange=()=>label('timingNote',$('benchPlan').selectedIndex<2?
   '2.5 s warm-up, then four 5 s legs. Steer or brake to take over.':
   '2.5 s warm-up, then one 20 s run. Steer or brake to take over.');
 $('sampleRun').onclick=()=>{
   if(!ready)return;
   wake();matched=false;
   const plan=$('benchPlan').selectedIndex||0;
   const station=[688,5930,10700,car.s][$('benchStartAt').selectedIndex||0];
   const dir=station===0?1:station===END?-1:$('benchDir').selectedIndex===1?-1:1;
   if($('benchLight').selectedIndex>0)cam.light=$('light').selectedIndex=$('benchLight').selectedIndex-1;
   if($('benchCamera').selectedIndex>0)lensMode($('benchCamera').selectedIndex-1,true);
   road.resetObstacles?.();reset(station,false,dir);surface(!!(plan%2),true);
   sampleRun(plan<2)
 };
 $('exportRun').onclick=()=>{
   const url=URL.createObjectURL(new Blob([pace.csv()],{type:'text/csv'})),a=document.createElement('a');
   a.href=url;a.download='Pikes-Peak-17-'+Date.now()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 };
 // Menu changes are event-driven. Driving frames never build tables or charts.
 const menuTabs=['tabDrive','tabSetup','tabGraphics','tele','tabTelemetry'];
 const pages=['drivePage','setupPage','graphicsPage','timings','telemetryPage'];
 let activePage=0,chartReady=false;
 function lapCard(){
   const s=lim(car.s,0,END),up=car.direction>0,t=road(s);
   const i=LANDMARKS.findLastIndex(v=>v[0]<=s+.02);
   const near=!up&&i>=0&&s>LANDMARKS[i][0]+.02?i+1:i;
   label('lapPlace',LANDMARKS[Math.max(0,Math.min(LANDMARKS.length-1,near))][1]);
   label('lapEnv',(up?'Uphill':'Downhill')+'  /  '+(gravel?'Gravel':'Tarmac'));
   label('lapKind',freeDrive?'Free Drive':'Timed stage');
   label('lapDistance',txtDist(s)+' km');
   label('lapHeight',Math.round(t.p[1]).toLocaleString('en-US')+' m');
   label('lapGrade',(up?1:-1)*t.grade>0?'+'+Math.abs(t.grade*100).toFixed(1)+'%':((up?1:-1)*t.grade*100).toFixed(1)+'%');
   const y=h=>lim(46-(h-2862)*.027,5,47);
   if(!chartReady){
    let path='';
    for(let i=0;i<=110;i++)path+=(i?'L':'M')+(5+i*2)+' '+y(road(END*i/110).p[1]).toFixed(2);
    $('profileEdge').setAttribute('d',path);$('profileFill').setAttribute('d',path+'L225 52H5Z');
    chartReady=true
   }
   const x=5+220*s/END;
   $('lapPin').setAttribute('d','M'+x+' 1V51');
   $('lapDot').setAttribute('cx',x);$('lapDot').setAttribute('cy',y(t.p[1]));
   label('menuRenderer',(hasGPU?'WebGPU':'Lite')+'  /  '+(hasGPU?cam.preset+'  /  ':'')+screen.width+' × '+screen.height)
 }
 function showPage(index,focus=false){
   if(index!==activePage&&!$('confirmGrade').hidden)gradePrompt(false);
   if(home&&index===0){titleScreen();return}
   activePage=index;
   if(home){
    label('title',index<3?'Settings':index===3?'Benchmark':'Telemetry');
    label('summary',index<3?'Virek 218 HT15  ·  Driver and display':index===3?'Pikes Peak  /  Frame pacing':'Virek 218 HT15  /  Live readings')
   }
   // One copy of all renderer controls keeps benchmark and setup in sync.
   const target=$(index===3?'benchGraphics':'graphicsPage');
   if($('graphics').parentNode!==target)target.appendChild($('graphics'));
   for(let i=0;i<pages.length;i++){
    const tab=$(menuTabs[i]);
    tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;
    $(pages[i]).hidden=i!==index
   }
   $('menuBody').scrollTop=0;
   $('graphics').open=index===2||index===3;
   $('telemetry').hidden=index!==4;
   if(index===2){redraw=true}
   if(index===3){
    readPacing();readTelemetry();
    if(hasGPU)setTimeout(()=>{if(paused&&activePage===3)readPacing()},350)
   }
   if(index===4){
    readTelemetry();
    $('telemetryVisual').innerHTML=telemetryMarkup(car,cam,road,stats,hasGPU,screen,gravel,auto,steeringRotation)
   }
   if(focus)$(menuTabs[index]).focus({preventScroll:true})
 }
 for(const [i,id] of menuTabs.entries()){
   $(id).onclick=()=>showPage(i,true);
   $(id).onkeydown=e=>{
    const to={ArrowLeft:(i+4)%5,ArrowRight:(i+1)%5,Home:0,End:4}[e.key];
    if(to!==undefined){e.preventDefault();showPage(home&&to===0?(e.key==='ArrowLeft'?4:1):to,true)}
   }
 }
 function tele(){
   if(!paused)pause(true);
   showPage(activePage===3?0:3,true)
 }
 function pauseActions(){
   if(paused)lapCard();
   label('surfaceText',gravel?'Use tarmac':'Use gravel');
   label('demoText',pilot?'Take over':'Demo drive');
   label('soundText',muted?'Unmute':'Mute sound');
   $('pauseDemo').disabled=finished||car.wrecked;
   $('droneButton').disabled=finished;
   if(!$('telemetry').hidden)readTelemetry()
 }
 function controlsOff(){held.clear();pad.rear=false;touch.clear();shift=0;drag=null;lookX=lookY=0;document.querySelectorAll('#touch button').forEach(b=>b.classList.remove('active'))}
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
   inspection.light=cam.light;inspection.graphics=cam.graphics;inspection.zoom=1;inspection.raise=.26;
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
   if(selecting)leaveCourse();
   if(examining)exitInspection();
   if(!ready)return;
   if(finished&&!v){road.resetObstacles?.();reset(car.s===0?0:END,false,car.s===0?1:-1);return}
   if(!v&&home){
    home=false;$('overlay').classList.remove('atHome');
    $('launch').hidden=$('homeBack').hidden=true;
    $('panel').hidden=$('resume').hidden=false
   }
   if(v&&!pace.running)pace.pause();else pace.stop();
   if(v)finishComparison();
   paused=v;if(v)syncFov();controlsOff();gradePrompt(false);carry=0;last=0;redraw=true;
   $('overlay').hidden=!v;flightUI();showPage(0);
   $('notice').style.opacity=0;
   updateMotor(.016);
   if(!v)return;
   memory.flush();
   label('title',finished?(car.s===0?'Base reached':'Summit reached'):car.wrecked?'Car overturned':freeDrive?'Free Drive paused':'Stage paused');
   label('resumeText',finished?(car.s===0?'Drive uphill':'Drive downhill'):'Resume');
   $('repair').disabled=finished;
   $('flip').disabled=finished||car.wrecked||(freeDrive&&(car.s<.25||car.s>END-.25));
   label('flipText',freeDrive?'Turn around':car.s<.25?'Go to summit':car.s>END-.25?'Go to base':'Turn around');
   label('summary',(freeDrive?txtDist(car.s)+' km from base':timeText(elapsed))+'  ·  '+txtDist(driven)+' km driven  ·  '+Math.round(100*car.damage)+'% damage');
   $('point').selectedIndex=Math.max(0,Array.from($('point').options).findLastIndex(opt=>+opt.value<=car.s+.01));
   $('startDir').value=String(finished?-car.direction:car.direction);
   pauseActions();$('resume').focus({preventScroll:true});$('panel').scrollTop=0
 }
 function reset(s,repair=false,dir=1){
   pace.reset();controlsOff();if(!repair){elapsed=0;driven=0;driving=false;document.body.classList.remove('driving')}
   if(s<=0)dir=1;if(s>=END)dir=-1;
   demo(false,true);car.reset(s,dir);settleRoad();started=false;finished=false;renderer.dust.clear();
   lensMode(cam.mode,true);pause(false);lastMeter=-1;redraw=true;drawTime=0;
   if(repair)msg('Car recovered and repaired')
 }
 function recover(){reset(car.s,true,car.direction)}
 function flip(){
   if(car.wrecked)return;
   if(car.s<.25||car.s>END-.25){
    if(freeDrive)return;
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
 function toggleHUD(){hud=!hud;$('hudSetting').selectedIndex=+!hud;flightUI();document.body.classList.toggle('hudOff',!hud);lastMeter=-1;redraw=true}
 function drawMap(t){
   const dir=car.direction;
   if(!driving){
   let index=LANDMARKS.findLastIndex(p=>p[0]<=car.s+.02);
   if(dir===-1&&index<LANDMARKS.length-1&&car.s>LANDMARKS[index][0]+.02)index++;
   const progress=dir===1?car.s:END-car.s;
   label('place',LANDMARKS[Math.max(0,index)][1]);label('dist',txtDist(progress));label('alt',Math.round(t.p[1]).toLocaleString('en-US')+' m');
   label('bearing',(freeDrive?'Free Drive · ':'')+(dir===1?'Uphill':'Downhill'));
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
   if(!hud||paused||cam.drone)return;
   label('speed',Math.round(Math.abs(car.speed)*3.6));label('gear',car.gear===-1?'R':car.gear||'N');
   if(lastMeter<0||now-lastMeter>52){lastMeter=now;drawMap(road(car.s))}
 }
 // Read the paused state once. Driving never formats or draws telemetry.
 function readTelemetry(){
   const t=road(car.s);
   const row=(name,read)=>name.padEnd(9)+car.wheels.map(w=>String(read(w)).padStart(6)).join('');
   const gear=car.gear===-1?'R':car.gear||'N';
   label('telemetry',[
    (hasGPU?'WebGPU':'Lite')+'  '+screen.width+'×'+screen.height,
    'Simcade 120 Hz  ·  '+(gravel?'Gravel':'Tarmac'),
    (car.direction>0?'Uphill':'Downhill')+'  ·  Grade '+(t.grade*100*car.direction).toFixed(1)+'%  ·  '+Math.round(t.p[1])+' m',
    Math.round(Math.abs(car.speed)*3.6)+' km/h  ·  '+(auto?'Auto ':'Seq ')+gear+'  ·  '+Math.round(car.rpm)+' RPM',
    (car.ay/9.81).toFixed(2)+' g lateral  ·  Slip '+(100*car.slip).toFixed(1)+'%',
    'Slide '+deg(car.slide).toFixed(1)+'°  ·  Steer '+deg(car.steer).toFixed(1)+'°',
    'Roll '+deg(car.roll+car.tumbleRoll).toFixed(2)+'°  ·  Wheel '+deg(steeringRotation(car)).toFixed(1)+'°',
    'Front slip '+deg(car.frontSlip).toFixed(1)+'° / '+deg(car.slipPeak).toFixed(1)+'°',
    'Grip F '+(100*car.frontGrip).toFixed()+'%  ·  R '+(100*car.rearGrip).toFixed()+'%',
    'Tyres on ground '+(car.grounded??4)+' / 4',
    'Tyre         FL    FR    RL    RR',
    row('Rut mm',w=>(w.rut*1000).toFixed(1)),
    row('Grit %',w=>Math.round(w.grit*100)),
    row('Strut mm',w=>(w.travel*1000).toFixed(1)),
    row('Load kN',w=>(w.load*.001).toFixed(1)),
    row('Air kPa',w=>Math.round(w.pressure)),
    (stats.trees||0).toLocaleString('en-US')+' trees  ·  '+(hasGPU?(stats.nearTrees||0)+' SDF  ·  ':'')+(stats.calls||0)+(hasGPU?' draws':' items'),
    ...(hasGPU&&stats.grassDraws?[stats.grassDraws+' vegetation draws'+(Number.isFinite(stats.blades)?'  ·  '+stats.blades.toLocaleString('en-US')+' blades  ·  '+stats.blooms.toLocaleString('en-US')+' blooms  ·  '+stats.shrubs.toLocaleString('en-US')+' woody plants (sample)':'')]:[]),
    ...(hasGPU&&cam.graphics.resident&&stats.grassDraws?['Grass draw list · '+(stats.grassReused?'Reused':'Updated'),grassSample(stats)].filter(Boolean):[]),
    ...(hasGPU&&Number.isFinite(stats.pineParts)?[stats.pineParts.toLocaleString('en-US')+' pine parts submitted']:[]),
    ...(hasGPU&&Number.isFinite(stats.shadowArea)?['Static shadows  ·  '+['Reused','Rebuilt',(100*stats.shadowArea).toFixed(2)+'% updated','Uncached'][stats.shadowUpdate]]:[])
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
  if(selecting){
   if(pressed(9)||pressed(0))launchFree();
   else if(pressed(1))cancelCourse();
   else if(pressed(14)||pressed(15)){
    const s=targetS+(pressed(15)?1:-1)*100;locate(s)
   }
   pad.last=p.buttons.map(b=>b.pressed);return
  }
  if(home){
   if(!$('confirmGrade').hidden){if(pressed(1))gradePrompt(false)}
   else if(!$('launch').hidden){
    if(pressed(12)||pressed(13))focusHome(homeItem+(pressed(13)?1:-1));
    if(pressed(0)||pressed(9))homeAction(homeItem);
    else if(pressed(8))homeAction(1)
   }else if(pressed(1)||pressed(9))titleScreen();
   else if(pressed(0)&&activePage===3)$('sampleRun').onclick();
   pad.last=p.buttons.map(b=>b.pressed);return
  }
  if(pressed(9))pause();
  if(pressed(8)&&!examining&&$('confirmGrade').hidden)openCourse();
  if(!paused&&!cam.drone){
   if(pressed(13))flip();if(pressed(3))surface();if(pressed(15))lensMode();if(pressed(1))recover();
   if(!auto)shift=pressed(5)?1:pressed(4)?-1:shift;
   pad.gas=p.buttons[7]?.value||0;pad.brake=p.buttons[6]?.value||0;
   pad.x=Math.sign(axis)*lim((Math.abs(axis)-deadZone)/(1-deadZone));pad.hb=p.buttons[0]?.pressed;
   if(pilot&&(pad.gas>.07||pad.brake>.07||Math.abs(pad.x)>.08||pad.hb))demo(false)
  }
  pad.last=p.buttons.map(b=>b.pressed)
 }
 const driveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight'];
 function strike(){
   if(cam.mode===7&&!lookingBack()&&!car.crashing&&!car.wrecked){car.structure.stone();redraw=true}
 }
 const functions={KeyU:flip,KeyC:lensMode,KeyZ:()=>lensMode(cam.mode===7?exterior:7),KeyG:strike,KeyV:()=>lensMode(cam.mode===5||cam.mode===6?returnView:5),KeyR:recover,KeyP:demo,KeyH:toggleHUD,KeyM:audio,KeyT:tele,ControlLeft:surface,ControlRight:surface,KeyE:()=>{if(!auto)shift=1},KeyQ:()=>{if(!auto)shift=-1}};
 function wake(){if(!muted&&(!motor.ctx||motor.ctx.state==='suspended'))motor.start()}
 window.addEventListener('keydown',e=>{
   if(!ready||e.metaKey||e.altKey)return;
   if(selecting){
    if(e.code==='Escape'||(e.code==='KeyF'&&!e.ctrlKey)){
     e.preventDefault();if(!e.repeat)cancelCourse()
    }
    return
   }
   if(home&&!$('confirmGrade').hidden&&e.code==='Escape'){e.preventDefault();gradePrompt(false);$('grade').focus();return}
   if(home&&$('confirmGrade').hidden&&!e.ctrlKey){
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)titleScreen();return}
    if(e.code==='KeyF'||e.code==='KeyT'){e.preventDefault();if(!e.repeat)homeAction(e.code==='KeyF'?1:3);return}
    return
   }
   if(!e.ctrlKey&&e.code==='KeyF'&&!examining&&$('confirmGrade').hidden){
    e.preventDefault();if(!e.repeat)openCourse();return
   }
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
   if(!e.ctrlKey&&hasGPU&&e.code==='KeyN'){
    e.preventDefault();if(!e.repeat)flight(!cam.drone);return
   }
   if(cam.drone&&!e.ctrlKey){
    if(/^Digit[456]$/.test(e.code)){
     e.preventDefault();if(e.repeat)return;
     controlsOff();lookX=lookY=guideUntil=0;
     overlook(cam.drone,+e.code.slice(-1)-4);
     redraw=true;flightUI();return
    }
    if(/^Digit[123]$/.test(e.code)){
     e.preventDefault();if(e.repeat)return;
     const d=cam.drone;
     if(e.code==='Digit3'){
      controlsOff();lookX=lookY=0;
      if(playDrone(d))guideUntil=0;
      else guideUntil=performance.now()+4000
     }else{
      markDrone(d,+e.code.slice(-1)-1);
      if(guideUntil!==Infinity)guideUntil=performance.now()+1700
     }
     redraw=true;flightUI();return
    }
    if(e.code==='KeyH'||e.code==='KeyL'){
     e.preventDefault();
     if(!e.repeat){
      if(e.code==='KeyH')guideUntil=guideUntil?0:Infinity;
      else cam.drone.lock=!cam.drone.lock;
      flightUI()
     }
     return
    }
    if(e.code==='BracketLeft'||e.code==='BracketRight'){
     e.preventDefault();droneZoom(e.code==='BracketLeft'?-1:1);return
    }
    if(driveKeys.includes(e.code)||e.code==='KeyQ'||e.code==='KeyE'){
     e.preventDefault();if(!e.repeat)held.add(e.code);return
    }
   }
   if(!e.ctrlKey&&(e.code==='BracketLeft'||e.code==='BracketRight')){
    e.preventDefault();syncFov();setFov(+$('fov').value+(e.code==='BracketLeft'?-1:1));return
   }
   if(e.code==='KeyX'){
    e.preventDefault();if(!e.repeat){held.add(e.code);redraw=true}return
   }
   if(e.ctrlKey&&!e.code.startsWith('Control'))return;
   // Held flight controls may continue to auto-repeat after returning to the car.
   if(e.repeat&&driveKeys.includes(e.code)&&!held.has(e.code))return;
   wake();if(driveKeys.includes(e.code)){
    e.preventDefault();held.add(e.code);if(pilot)demo(false)
   }else if(Object.hasOwn(functions,e.code)){
    e.preventDefault();if(!e.repeat)functions[e.code]()
   }
 });
 window.addEventListener('keyup',e=>{if(held.delete(e.code)&&e.code==='KeyX')redraw=true});
 window.addEventListener('blur',()=>{controlsOff();if(ready&&(started||cam.drone)&&!paused)pause(true)});
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){if(ready&&!paused&&(started||cam.drone))pause(true);memory.flush(true)}
   last=0;redraw=true
 });
 window.addEventListener('pagehide',()=>memory.flush(true));
 window.addEventListener('resize',()=>redraw=true);
 document.addEventListener('pointerdown',()=>{if(ready)wake()},{passive:true});
 function bindScreen(){
  const driveCam=cam;
  const orbitView=()=>!lookingBack()&&(cam.mode===0||cam.mode===3||cam.mode===4);
  screen.onpointerdown=e=>{
   if(!ready||(!examining&&(paused||!driveCam.drone&&!orbitView())))return;
   if(!examining&&driveCam.drone&&e.pointerType==='touch'){guideUntil=performance.now()+4000;flightUI()}
   const cam=examining?inspection:driveCam;
   screen.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,orbit:cam.orbit,raise:cam.raise}
  };
  screen.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(driveCam.drone&&!examining){
    if(!lookingBack()){lookX+=e.clientX-drag.x;lookY+=e.clientY-drag.y}
    drag.x=e.clientX;drag.y=e.clientY;return
   }
   if(lookingBack())return;
   const cam=examining?inspection:driveCam;
   cam.orbit=drag.orbit+(drag.x-e.clientX)*.009;
   cam.raise=examining?lim(drag.raise+(e.clientY-drag.y)*.006,-.64,1.48):lim(drag.raise+(e.clientY-drag.y)*.016,-1.3,5);redraw=true
  };
  screen.onpointerup=screen.onpointercancel=()=>{drag=null};
  screen.oncontextmenu=e=>e.preventDefault();
  screen.onwheel=e=>{
   if(!paused&&cam.drone){e.preventDefault();droneZoom(e.deltaY*(e.deltaMode?1:.025));return}
   if(examining||!paused&&orbitView()){e.preventDefault();const c=examining?inspection:cam;c.zoom=lim(c.zoom*Math.exp(e.deltaY*.00065),examining?.52:.78,1.83);redraw=true}
  }
 }
 document.querySelectorAll('[data-key]').forEach(el=>{
  el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);touch.set(e.pointerId,el.dataset.key);el.classList.add('active');if(pilot)demo(false)};
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{touch.delete(e.pointerId);el.classList.remove('active')}
 });
 for(const [id,action] of Object.entries({surface,cam:lensMode,demo,audio,menu:pause,tapPause:()=>pause(true),repair:recover,
  droneButton:()=>{flight(!cam.drone);pause(false)},droneReturn:()=>flight(false),
  inspectCar:inspect,leaveInspection:exitInspection,inspectionResume:()=>pause(false),pristine:original,
  outer:()=>layer(0),inside:()=>layer(2),bare:()=>layer(1),
  pauseSurface:()=>{surface(!gravel,true);pauseActions()},pauseAudio:()=>{audio();pauseActions()},
  pauseDemo:()=>{demo(!pilot,true);pause(false)},flip,restart:()=>launchStage(0,1),downhill:()=>launchStage(END,-1),resume:()=>pause(false),go:()=>launchStage(+$('point').value,+$('startDir').value)})){
  $(id).onclick=()=>{if(ready){$(id).blur();action()}}
 }
 for(let [s,name] of LANDMARKS)$('point').add(new Option(name+' · '+txtDist(s)+' km',name==='Summit'?END:s));
 $('point').onchange=()=>{if(+$('point').value===END)$('startDir').value='-1';else if(+$('point').value===0)$('startDir').value='1'};
 $('startDir').onchange=()=>{
  if(+$('startDir').value<0&&+$('point').value===0)$('point').value=String(END);
  else if(+$('startDir').value>0&&+$('point').value===END)$('point').value='0'
 };
 // Presets keep output scale independent for comparisons at the same resolution.
 const choices={shadow:'shadowSize',trees:'treeDetail',sky:'skySize',road:'roadDetail',light:'lightSamples',
   post:'postSamples',fog:'fogSteps',mirror:'mirrorSize',air:'airQuality',scale:'quality',cache:'shadowCache',rich:'richDetail'};
 choices.grade='colourGrade';choices.sss='leafLight';choices.resident='grassUpdate';
 const effects={meadow:'groundDensity',forest:'branchDensity',material:'mineralDetail',weather:'skyLighting',indirect:'horizonLight',reflections:'reflectionMode',multibounce:'bounceCount',aa:'edgeMode'};
 Object.assign(choices,effects);
 const tiers=[0,1,2,3],allowed={shadow:[1024,2048,4096,8192],air:[0,1,2],scale:[67,83,100,125,150,175,200],cache:[0,1],rich:[0,1],grade:[0,1],sss:[0,1],resident:[0,1]};
 for(const key in effects)allowed[key]=key==='meadow'?tiers:[0,1];
 const modes=['Low','07','High','Ultra'].map((name,i)=>({
  name,values:{shadow:allowed.shadow[i],trees:i===1?0:i,sky:i,road:i,light:i,post:i,fog:i,mirror:i,air:i===3?2:1,cache:1,rich:+(i>=2),grade:1,sss:1}
 }));
 for(const [i,m] of modes.entries()){
  for(const key in effects)m.values[key]=0;
  m.values.meadow=Math.min(i,2)
 }
 modes.push({name:'Apex',values:{...modes[3].values,...Object.fromEntries(Object.keys(effects).map(k=>[k,k==='meadow'?3:1]))}});
 function refreshSettings(){
   pace.reset();redraw=true;
   if(!$('timings').hidden)readPacing()
 }
 function graphics(config,save){
   const values={};
   const maxSize=device?.limits?.maxTextureDimension2D??8192;
   for(const [key,id] of Object.entries(choices)){
    const options=allowed[key]||tiers;
    let n=options.includes(config?.[key])?config[key]:key==='scale'?100:key==='resident'?+(hasGPU&&!params.has('compare')&&(config?.light??2)>=2):modes[2].values[key];
    if(key==='shadow')n=options.filter(v=>v<=maxSize&&v<=n).at(-1)||1024;
    if(key==='air'&&!hasGPU)n=Math.min(1,n);
    $(id).value=String(n);values[key]=n
   }
   const {air,scale:percent,...detail}=values;
   const active=modes.find(m=>Object.keys(m.values).every(k=>values[k]===m.values[k]));
   const grassOnly=values.meadow===3&&Object.entries(modes[3].values).every(([key,v])=>key==='meadow'||values[key]===v);
   cam.preset=hasGPU?(active?.name||(grassOnly?'Ultra + grass':'Custom')):'Lite';
   cam.graphics=detail;cam.scale=percent;scale=percent*.01;cam.air=air;
   $('benchRoutes').hidden=$('graphicsPresets').hidden=$('gpuOptions').hidden=!hasGPU;
   for(const mode of modes)$('preset'+mode.name).setAttribute('aria-pressed',mode===active);
   for(const option of $('shadowSize').options)option.disabled=+option.value>maxSize;
   if($('airQuality').options[2])$('airQuality').options[2].disabled=!hasGPU;
   $('fogSteps').disabled=air===0;
   $('horizonLight').disabled=!detail.rich;
   $('bounceCount').disabled=!(detail.rich&&detail.indirect||detail.reflections);
   $('branchDensity').disabled=!detail.trees;
   label('graphicsName',cam.preset+' · '+percent+'%'+(hasGPU?' · '+detail.shadow+'²':''));
   label('graphicsNote',hasGPU?
    'Presets keep render scale and grass update mode. Resident reuses grass roots across frames. Rebuild generates them every frame. Enhanced lighting enables Horizon GI. Double bounces apply to Horizon GI and screen reflections.'+
     (detail.shadow===8192?' The 8K shadow map uses 256 MiB.':''):
    'Lite uses adaptive resolution. WebGPU enables the shadow map, procedural pines, volumetric dust and shader controls.');
   if(save){
    try{localStorage.setItem(hasGPU?'peak-graphics-16':'peak-lite-11',JSON.stringify(values))}catch{}
    refreshSettings()
   }
 }
 function restoreGraphics(){
   let stored;
   try{
    const key=hasGPU?'peak-graphics-':'peak-lite-';
    const current=hasGPU?localStorage.getItem(key+'16')??localStorage.getItem(key+'15'):null;
    stored=JSON.parse(current??localStorage.getItem(key+'11')??localStorage.getItem(key+'10')??localStorage.getItem(key+'09')??localStorage.getItem(key+'08'));
    // Old clump-only profiles map by quality instead of forcing the
    // lightest setting on an existing High or Ultra installation.
    if(stored&&hasGPU&&current===null){
     stored.meadow=stored.meadow===2?3:Math.min(2,stored.meadow===1?2:stored.light??2)
    }
    if(stored&&stored.rich==null&&stored.light<=1)stored.rich=0
   }catch{}
   const preset=modes.find(m=>m.name.toLowerCase()===params.get('preset')?.toLowerCase());
   // An explicit preset URL starts from a reproducible 100% scale.
   const values=preset?{...preset.values,scale:100}:{...stored};
   for(const key of Object.keys(choices)){
    const raw=params.get(key==='light'?'lighting':key==='air'?'dust':key);
    if(raw&&(allowed[key]||tiers).includes(+raw))values[key]=+raw
   }
   if(params.has('clear'))values.air=0;
   else if(params.has('fullDust'))values.air=2;
   graphics(values,false)
 }
 for(const mode of modes)$('preset'+mode.name).onclick=()=>graphics({...mode.values,scale:cam.scale,resident:cam.graphics.resident},true);
 $('graphics').ontoggle=()=>{if($('graphics').open)redraw=true};
 for(const [key,id] of Object.entries(choices))$(id).onchange=()=>{
  graphics({...cam.graphics,scale:cam.scale,air:cam.air,[key]:+$(id).value},true)
 };
 $('soundSetting').onchange=()=>{
  const level=$('soundSetting').selectedIndex;
  if(level<4){volumeStep=level;motor.volume=1-level*.25}
  if((level===4)!==muted)audio();
  pauseActions()
 };
 $('hudSetting').onchange=()=>{if(!!$('hudSetting').selectedIndex===hud)toggleHUD()};
 $('light').onchange=()=>{cam.light=$('light').selectedIndex;refreshSettings()};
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
   const frameBegin=performance.now();let ticks=0;
   const delta=last?lim((now-last)*.001,0,.25):0;last=now;
   if(!hasGPU&&started&&!paused){
     slowFrames=lim(slowFrames+(delta>.068?1:-1),0,9);
     if(slowFrames>7&&liteCap>800){liteCap=Math.max(800,Math.floor(liteCap*.72));slowFrames=0}
   }
   if(now>noticeUntil)$('notice').style.opacity=0;
   if(guideUntil&&now>guideUntil){guideUntil=0;flightUI()}
   readPad();
   if(!paused){
    const nextRoad=pace.mixedSurface(now);
    if(nextRoad!==null&&nextRoad!==gravel)surface(nextRoad,true);
    if(cam.drone)fly(delta);
    const cmd=cam.drone?{}:sample();
    if(cmd.throttle>.04||cmd.brake>.04||cmd.shift||cmd.handbrake)startDrive();
    sceneTime+=delta;drawTime+=delta;
    if(cam.drone&&!pilot)carry=0;
    else if(started)carry+=delta;
    else if(car.structure.fractures?.[7]){
     // The car stays parked while a test strike travels through the laminate.
     const cage=car.structure;
     if(cage.time<cage.fractures[7].end){cage.time+=delta;redraw=true}
    }
    while(carry>=dt&&(!cam.drone||pilot)){
     ticks++;
     let input=pilot?autopilot(car,road,gravel,dt):cmd;
     if(freeDrive&&pilot)input=approachRoadEnd(car,road,gravel,input);
     const prev=car.s;
     car.step(dt,input,road,gravel);shift=cmd.shift=0;
     if(freeDrive&&turnAtRoadEnd(car,road,gravel))lastMeter=-1;
     renderer.dust.tick(car,gravel,dt,elapsed);
     driven+=Math.abs(car.speed)*dt;
     if(gravel&&!car.wrecked&&car.grounded>0&&Math.abs(car.roll+car.tumbleRoll)<.3&&Math.abs(car.pitch+car.tumblePitch)<.3)imprint(car,dt);
     if(car.wrecked&&pilot)demo(false,true);
     elapsed+=dt;carry-=dt;
     if(!freeDrive&&!car.wrecked&&((prev<END&&car.s>=END&&car.direction>0)||(prev>0&&car.s<=0&&car.direction<0))){finished=true;pause(true);break}
    }
    if(!cam.drone&&!drag&&!lookingBack()){cam.orbit*=Math.exp(-delta*5.4);cam.raise*=Math.exp(-delta*5.4)}
    updateMotor(delta)
   }
   memory.tick(now);
   const cadence=started||cam.drone||drag||Math.abs(cam.orbit)>.004?0:(hasGPU?40:230);
   const busy=renderer.busy;
   const row=(started||cam.drone)&&!paused?pace.next(now,performance.now()-frameBegin,ticks,busy):null;
   if(row)row.rafOffset=frameBegin-now;
   if(!busy&&(redraw||(!paused&&now-prevDraw>=cadence))){
    const submitStart=performance.now();
    const ratio=Math.min(devicePixelRatio||1,2)*scale;
    const cap=hasGPU?Math.min(8192,device.limits?.maxTextureDimension2D??8192):(started?liteCap:1440)*scale;
    const factor=Math.min(ratio,cap/Math.max(innerWidth,innerHeight),Math.sqrt(33554432/(innerWidth*innerHeight)));
    const w=Math.max(2,Math.floor(innerWidth*factor)),h=Math.max(2,Math.floor(innerHeight*factor));
    if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h}
    if(paused&&$('graphics').open){label('menuRenderer',(hasGPU?'WebGPU':'Lite')+'  /  '+(hasGPU?cam.preset+'  /  ':'')+w+' × '+h);label('outputSize',w+' × '+h+' px'+(factor<ratio?' · '+(hasGPU?'output limit':'adaptive limit'):''));}
    const lens=examining?{...inspection,zoom:inspection.zoom*Math.max(1,1.4*h/w)}:!cam.drone&&lookingBack()?{...cam,mode:2,rear:true}:cam;
    const model=examining&&compare?Object.assign(Object.create(car),{structure:stock,damage:0,
      wheels:car.wheels.map(a=>({...a,set:0,steer:a.steer-a.set}))}):car;
    try{stats=renderer.render(context?.getCurrentTexture().createView(),w,h,model,lens,gravel,sceneTime,paused?0:Math.min(drawTime,.15),row)}
    catch(e){if(hasGPU){fallback(e);return}throw e}
    drawTime=0;prevDraw=now;redraw=false;
    display(now);
    if(row&&pace.record(row,submitStart,model,lens,hasGPU,gravel,w,h,stats,renderer.dust.air.length)){
     demo(false,true);pause(true);showPage(3,true);$('panel').scrollTop=0
    }
   }
   requestAnimationFrame(frame)
 }
 const assets={};
 function diagnostic(e){
  const text=String(e?.message||e||'No reason returned').replace(/\s+/g,' ').trim();
  return text.length>195?text.slice(0,194)+'…':text
 }
 function describe(){
  label('backendReason',hasGPU?'':reason);$('backendReason').hidden=hasGPU;
  $('droneButton').hidden=$('droneHelp').hidden=!hasGPU;

  restoreGraphics();
  $('liteTag').textContent=hasGPU?'':'  ·  Lite';
  label('engine',hasGPU?'WebGPU · Full lighting, shadows and surface relief.':'Lite renderer · '+reason+' Open on a hardware-accelerated browser with WebGPU for full lighting and surface relief.')
 }
 async function fallback(e){
  if(failed)return;
  failed=true;reason='WebGPU runtime failure · '+diagnostic(e);pace.reset();console.warn(e);
  if(cam.drone)flight(false);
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
  if(typeof prepareDriveAssets==='function')await prepareDriveAssets(assets,report);
  const forceLite=params.has('lite');
  let phase='';
  try{
   if(forceLite)throw Error('Lite mode selected.');
   if(!navigator.gpu)throw Error(window.isSecureContext===false?'WebGPU requires a secure page or localhost.':'This browser did not expose WebGPU.');
   const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})||await navigator.gpu.requestAdapter();
   if(!adapter)throw Error('WebGPU returned no adapter.');
   if((adapter.info?.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.description||''))&&!params.has('gpu'))throw Error('The browser offered a software GPU.');
   phase='WebGPU device';
   if(adapter.features.has('timestamp-query')){
    try{device=await adapter.requestDevice({requiredFeatures:['timestamp-query']})}
    catch{device=await (await navigator.gpu.requestAdapter({powerPreference:'high-performance'})).requestDevice()}
   }else device=await adapter.requestDevice();
   phase='WebGPU setup';
   await report('Compiling atmosphere and relief shaders',26);
   const format=navigator.gpu.getPreferredCanvasFormat();
   device.pushErrorScope('validation');
   renderer=await makeRenderer(device,shader,assets,format,report,false);
   const issue=await device.popErrorScope();if(issue)throw issue;
   context=screen.getContext('webgpu');context.configure({device,format,alphaMode:'opaque'});
   hasGPU=true;device.lost.then(e=>{if(hasGPU)fallback(e.message)});
   device.addEventListener('uncapturederror',e=>{if(hasGPU)fallback(e.error)})
  }catch(e){
   reason=(phase?phase+' · ':'')+diagnostic(e);if(!forceLite)console.warn(e);
   if(context){context=null;screen.replaceWith(screen=Object.assign(document.createElement('canvas'),{id:'scene'}))}
   device?.destroy();await report('Preparing the Lite renderer',75);renderer=await makeLite(screen,assets,liteURL)
  }
  await report('Setting the starting grid',95);
  await saved;
  const downhill=params.has('downhill')||params.get('dir')==='down';
  const s=lim(params.has('s')?(Number(params.get('s'))||0):params.has('bench')?10700:downhill?END:0,0,END);
  car.reset(s,s===END||s>0&&downhill?-1:1);
  bindScreen();describe();surface(params.has('gravel')||params.has('bench')&&!params.has('tarmac'),true);
  cam.light=$('light').selectedIndex=lim(Number(params.get('light'))|0,0,2);
  lensMode(lim(Number(params.get('cam'))|0,0,7),true);
  if(+params.get('fov')>0)setFov(+params.get('fov'),false);
  if(params.has('demo'))demo(true,true);
  else if(freeDrive)startDrive();
  ready=true;$('hud').hidden=false;
  if(params.has('drone')&&!params.has('bench')&&!params.has('inspect')&&!params.has('menu'))flight(true);
  if(params.has('bench')&&!params.has('inspect')){
   matched=hasGPU&&params.has('mixed')&&params.has('compare');
   if(matched)memory.beginComparison();
   sampleRun(params.has('mixed'))
  }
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
  if(!location.search||params.has('menu')&&!params.has('bench')&&!params.has('inspect'))titleScreen();
  if(hasGPU)await device.queue.onSubmittedWorkDone();
  if(driving)$('loader').hidden=true;
  $('progress').style.width='100%';$('loader').style.opacity=0;$('loader').style.pointerEvents='none';
  setTimeout(()=>$('loader').hidden=true,400)
 }
 try{await boot()}catch(e){console.error(e);label('status','Could not start. '+e.message);$('loader').style.opacity=1}
})();
