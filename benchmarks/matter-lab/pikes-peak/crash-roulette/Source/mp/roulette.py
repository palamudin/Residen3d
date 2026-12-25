"""Add the optional Crash Roulette layer without touching normal driving."""
from pathlib import Path
import base64,re,hashlib
def apply(s):
    root=Path(__file__).parent
    def use(k): return (root/('roulette'+k)).read_text()
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:90],s.count(a))
        s=s.replace(a,b)
    # Same 2048x3072 RGBA pixels in a smaller, lossless fallback atlas.
    atlas=re.search('const liteURL="data:image/png;base64,([^"]+)"',s)
    assert hashlib.sha256(base64.b64decode(atlas.group(1))).hexdigest()=='def09fff8d1b25e0af1044bf91c559e5c54d876f70976a2ff434280e6295350b'
    edit(atlas[0],'const liteURL="data:image/webp;base64,'+base64.b64encode((root/'roulette-lite.webp').read_bytes()).decode()+'"')
    edit('<div id="overlay" hidden>',use('.html')+'\n<div id="overlay" hidden>')
    edit('</head>','<style>\n'+use('.css')+'</style>\n</head>')
    nav='<button id="npMenu"><span>Multiplayer</span></button>'
    edit(nav,nav+'\n   <button id="rrEntry"><span>Crash Roulette</span></button>')
    edit(' const race=peerDefault?', ' let race=peerDefault?')
    edit(" const items=['quick','course','npMenu','settings','bench','meters'];",
      '\n'.join(use(tag+'.js') for tag in ('-director','-bots','-repair','-sectors','-link',''))+
      "\n const items=['quick','course','npMenu','rrEntry','settings','bench','meters'];")
    edit('  if(i===2){race.open();return}', '  if(i===3){rr.open();return}\n  if(i>3)i--;\n  if(i===2){race.open();return}')
    edit("homeAction(e.code==='KeyF'?1:4)","homeAction(e.code==='KeyF'?1:5)")
    edit('   if(race.menu&&peerDefault){','   if(rr.key(e))return;\n   if(race.menu&&peerDefault){')
    edit(' function readPad(){\n  if(race.menu)return;', ' function readPad(){\n  if(race.menu&&!rr.active)return;')
    edit('  const pressed=i=>p.buttons[i]?.pressed&&!pad.last[i],axis=p.axes[0]||0;', '''  const pressed=i=>p.buttons[i]?.pressed&&!pad.last[i],axis=p.axes[0]||0;
  if(rr.active||rr.menu){
   rr.padInput(pressed);
   if(rr.active&&!rr.view&&!rr.getPause()){
    pad.gas=p.buttons[7]?.value||0;pad.brake=p.buttons[6]?.value||0;
    pad.x=Math.sign(axis)*lim((Math.abs(axis)-deadZone)/(1-deadZone));pad.hb=p.buttons[0]?.pressed;
    if(!auto)shift=pressed(5)?1:pressed(4)?-1:shift
   }
   pad.last=p.buttons.map(b=>b.pressed);return
  }''')
    edit(' function pause(v=!paused){\n   race.pause(v);',''' function pause(v=!paused){
   if(rr.active){if(rr.getPause()!==v)rr.action('Escape');return}
   race.pause(v);''')
    edit("if(ready&&(started||cam.drone)&&!paused)pause(true)","if(ready&&(started||cam.drone)&&!paused&&!rr.net&&!rr.active)pause(true)")
    edit("if(ready&&!paused&&(started||cam.drone))pause(true)","if(ready&&!paused&&(started||cam.drone)&&!rr.net)pause(true)")
    edit('const prev=car.s;motionView.capture();','const prev=car.s;motionView.capture();if(rr.active)rr.capture();')
    edit('    const lens=examining?' , '    let lens=examining?')
    edit('    const model=examining&&compare?', '    let model=examining&&compare?')
    edit('    try{stats=renderer.render(context?.getCurrentTexture()', '''    if(rr.active){
     if(rr.view){model=rr.pose(rr.focus);lens={...cam,...rr.director.camera}}
     lens={...lens,roulette:rr,opponents:globalThis.peakRivals.map(rr.pose)}
    }
    try{stats=renderer.render(context?.getCurrentTexture()''')
    edit('  globalThis.MotorAudio=MotorAudio;', use('-audio.js')+'\n  globalThis.MotorAudio=MotorAudio;')
    edit('   motor.update(car,gravel,delta,paused||!!cam.drone&&!pilot,muted,!cam.drone&&cam.mode===7&&!lookingBack())',
      '   if(rr.active)rr.sound(delta);\n   motor.update(rr.active?rr.focus:car,gravel,delta,paused||!!cam.drone&&!pilot,muted,!(rr.active&&rr.view)&&!cam.drone&&cam.mode===7&&!lookingBack())')
    edit('     renderer.dust.tick(car,gravel,dt,elapsed);','     renderer.dust.tick(rr.active?rr.focus:car,gravel,dt,elapsed);')
    anchor=' const params=new URLSearchParams(location.search),pace=drivePacing();'
    edit(anchor,anchor+'\n'+use('-start.js'))
    edit('  frame(performance.now());\n  if(params.has(\'promo\')', '''  frame(performance.now());
  if(rrLaunch.page==='watch'||rrLaunch.page==='race')rr.run(rrLaunch.page==='watch');
  else if(rrLaunch.page==='roulette'){
   titleScreen();if(rrLaunch.room)$('rrRoom').value=rrLaunch.room.slice(0,36);rr.open()
  }
  else if(params.has('promo')''')
    edit("""  if(!location.search||params.has('menu')&&!params.has('bench')&&!params.has('inspect'))titleScreen();""",
         "  if(rrLaunch.page==='home')titleScreen();")
    edit("  if((params.has('room')||new URLSearchParams((location.hash||'').slice(1)).has('room'))",
         "  if(rrLaunch.page==='peer'")
    # Repeat the entry where a returning driver expects to find multiplayer.
    for existing,new in [('peerBack','rrPeer'),('npBack','rrLobby')]:
        key='<button id="'+existing+'">'
        edit(key,'<button class="rrShortcut" id="'+new+'">Crash Roulette</button>'+key)
    key='<details><summary>Build &amp; course data</summary>'
    edit(key,'<button class="rrShortcut" id="rrStage">Crash Roulette</button>'+key)
    edit('<div class="loadState"><div class="track">','<div class="loadState"><strong class="rrBuild">Crash Roulette &nbsp; / &nbsp; R15</strong><div class="track">')
    edit('async function makeRenderer(d,shader,assets,format,report,small=false){',
      use('-markers.js')+'\nasync function makeRenderer(d,shader,assets,format,report,small=false){\n let markers;')
    edit("  pass=begin(color.createView(),depth,'scene');\n  drawSet(pass);skyg.use(pass);pass.draw(3);",
      """  pass=begin(color.createView(),depth,'scene');
  drawSet(pass);skyg.use(pass);pass.draw(3);
  if(cam.roulette)drawCount+=(markers??=rrGeometry(d))(pass,cam.roulette,car.s,vp);""")
    edit('  soft.putImageData(image,0,0);ctx.drawImage(layer,0,0);',
      '  soft.putImageData(image,0,0);ctx.drawImage(layer,0,0);\n  if(cam.roulette)rrLite(ctx,cam.roulette,car.s,project,zs,W,H);')
    # Desk controls stay in the canvas input path after a renderer fallback.
    edit('  screen.onpointerdown=e=>{','''  screen.onpointerdown=e=>{
   if(rr.active&&rr.view){
    if(rr.director.orbit&&!rr.getPause()){
     screen.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,desk:true}
    }
    return
   }''')
    edit('   if(!drag||drag.id!==e.pointerId)return;','''   if(!drag||drag.id!==e.pointerId)return;
   if(drag.desk){
    if(rr.active&&rr.view&&!rr.getPause())rr.director.orbitBy(e.clientX-drag.x,e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;redraw=true;return
   }''')
    edit('  screen.ondblclick=()=>{','''  screen.ondblclick=()=>{
   if(rr.active&&rr.view){rr.director.resetLens();redraw=true;return}''')
    edit('  screen.onwheel=e=>{','''  screen.onwheel=e=>{
   const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?320:1);
   if(rr.active&&rr.view){
    if(!rr.getPause()){e.preventDefault();rr.director.zoom(pixels);redraw=true}
    return
   }
   if(!paused&&!cam.drone&&!examining&&!orbitView()){
    e.preventDefault();
    if(lookingBack()){
     cam.backFov=lim((cam.backFov||52.5)*Math.exp(pixels*.001),20,94);redraw=true
    }else setFov((cam.fov||Math.atan(drivingLens(cam.mode,0))*360/PI)*Math.exp(pixels*.001));
    return
   }''')
    edit(' const right=Vnorm(cross3(aim,[0,1,0]));\n return {eye:dr.eye.slice()', ''' const right=dr.right||Vnorm(cross3(aim,[0,1,0]));
 return {eye:dr.eye.slice()''')
    edit('  aim=Vnorm(Vadd(Vmul(fr,-1),Vmul(up,-.145)));angle=.493','  aim=Vnorm(Vadd(Vmul(fr,-1),Vmul(up,-.145)));angle=cam.backFov?Math.tan(cam.backFov*PI/360):.493')
    edit('const v=lim(Math.abs(speed)/55);\n switch(mode){','switch(mode){')
    for dynamic,fixed in [('.577+v*.056','.577'),('.337+v*.044','.337'),('.423+v*.052','.423')]:
        edit('return '+dynamic,'return '+fixed)
    return s
