"""Build only the Roulette landing and race controls. Keep the R32 menu release separate."""
import re
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(a[:85],s.count(a))
        s=s.replace(a,b)
    def before(a,b):edit(a,b+a)
    edit(" / &nbsp; R32<"," / &nbsp; R33<",2)
    edit("book={build:'R32'","book={build:'R33'")
    edit("'wake31','wake32']","'wake31','wake32','wake33']")
    edit('Pikes Peak &nbsp; / &nbsp; Multiplayer &nbsp; / &nbsp; R33', 'Pikes Peak &nbsp; / &nbsp; Arcade &nbsp; / &nbsp; R33')
    edit('<i></i>Surface Shift<i></i></div></div>\n <div class="loadState">','<i></i>Crash Roulette<i></i></div></div>\n <div class="loadState">')
    edit('id="rrBack">Back &nbsp; Esc','id="rrBack">Graphics')
    edit('Watch starts with a clean feed. Press H for timing, Esc for cameras, [ ] to follow a driver or A for Director. Scroll to frame. Drag in Orbit.',
         'Drive with WASD or arrows. More throttle gives you more grip. Press T for the overhead drone, C to cycle views. Scroll to zoom. In Watch, H shows timing and Esc opens cameras.')
    edit('R recovers the car with a distance penalty. M toggles sound.</p>', 'R recovers the car. T toggles the overhead drone. C cycles views. M toggles sound.</p>\n <button id="gfxPause33">Graphics</button>')
    i=s.index(' function paintTitle(){')
    j=s.index(' function stageShot(session)',i)
    s=s[:i]+" function paintTitle(){}\n"+s[j:]
    edit("   if($('graphics').parentNode!==target)target.appendChild($('graphics'));","")
    edit("   if(!silent)msg($('cameraMode').value)","   if(!silent)msg(high33()?'Overhead drone':$('cameraMode').value)")
    # Reuse the native graphics controls. Never expose the old launch page or course picker.
    a=s.index('<div id="graphics">')
    b=s.index('</section>',a)
    controls=s[a:b]
    s=s[:a]+s[b:]
    before('<section id="rrLive"', '''<section id="gfx33" class="rrBackdrop" hidden role="dialog" aria-modal="true" aria-label="Graphics">
<div class="rrSheet"><header><span>Crash Roulette &nbsp; / &nbsp; Graphics</span><button id="gfxExit33">Back &nbsp; Esc</button></header>'''+controls+'''</div></section>
''')
    before('</head>', '''<style>
#overlay.atHome #launch,#overlay.atHome #homeBack,#overlay.atHome #panel,#overlay.atHome #explore,#overlay.atHome .rrShortcut{display:none!important}
#rrMenu{background:linear-gradient(100deg,#050f1cd9,#06132170),var(--poster) center/cover}
#gfx33 [hidden]{display:none!important}
#gfx33 #graphics>.kicker{font-size:17px;letter-spacing:.13em;margin:0}
#graphicsName{color:#81ddeb}
#gfx33{z-index:125;background:#040b14ed}
#gfx33 #graphics{display:grid;grid-template-columns:repeat(auto-fit,minmax(203px,1fr));gap:16px}
#gfx33 .graphicsGrid{display:contents}
#gfx33 label{margin:0;letter-spacing:.08em}
#gfx33 select{display:block;background:#081623;border:1px solid #577080;border-radius:3px;color:white;width:100%;padding:6px;font:16px Bar,sans-serif}
#gfx33 #graphicsPresets{display:grid;margin:0}
#gfx33 #graphicsPresets button{padding:3px}
#gfx33 button[aria-pressed=true]{background:#f74c21}
#gfxPause33{margin:18px 0 8px;width:100%;text-align:left}
</style>''')
    i=s.index(' const direct=[',s.index('function rrRoute('))
    j=s.index('\n}',i)
    s=s[:i]+" return {page:'roulette',room}"+s[j:]
    edit(" function back(){$('overlay').inert=false;$('rrMenu').hidden=true;focusHome(3)}", """ function back(){if(!$('gfx33').hidden)gfx33(false)}
 function gfx33(v){
  $('gfx33').hidden=!v;
  const from=r.active?'rrPause':'rrMenu';
  $(from).inert=v;$('graphics').open=v;
  $(v?'gfxExit33':r.active?'gfxPause33':'rrBack').focus();redraw=true
 }
 $('gfxExit33').onclick=()=>gfx33(false);
 $('gfxPause33').onclick=()=>gfx33(true);""")
    edit("$('rrBack').onclick=back;","$('rrBack').onclick=()=>gfx33(true);")
    edit(" function key(e){\n  if(r.menu){", """ function key(e){
  if(!$('gfx33').hidden){if(e.code==='Escape'){e.preventDefault();back()}return true}
  if(r.menu){""")
    edit(" function padInput(pressed){\n  if(r.menu){",""" function padInput(pressed){
  if(!$('gfx33').hidden){if(pressed(1)||pressed(9))back();return}
  if(r.menu){""")
    edit('  reset(0,false,1);titleScreen()\n }\n function escape()', '  reset(0,false,1);titleScreen();open()\n }\n function escape()')
    # Separate editions so every peer uses the same handling rules.
    edit("peakLink('crash-roulette:'+room", "peakLink('crash-roulette-arcade:'+room")
    # Do not inherit full-menu graphics, especially its close-range relief.
    edit("hasGPU?'peak-graphics-18':'peak-lite-11'", "hasGPU?'rr33-graphics-18':'rr33-lite-11'")
    edit("const key=hasGPU?'peak-graphics-':'peak-lite-';","const key=hasGPU?'rr33-graphics-':'rr33-lite-';")
    edit('const values=preset?{...preset.values,scale:100}:{...stored};','const values=preset?{...preset.values,scale:100}:{road:1,bed:0,material:0,...stored};')
    edit('R28 · Grouped wake','Grouped wake',2)
    # The driver camera is a render-only lens, never the independent free-flight controller.
    before('const rr=(()=>{', '''const sky33={on:true,angle:null,turn:0,fov:56};
 function high33(){return rr.active&&!rr.view&&sky33.on&&!lookingBack()&&!examining}
 function overhead33(c,dt){
  const t=c.off?fallLane(c):road(c.s);
  const p=at(t,c.x,0),u=c.off?t.d:Vsub(road(c.s+18).p,road(c.s-5).p);
  const a=Math.atan2(u[0],-u[2]);
  const old=sky33.angle??a,da=a-old;
  sky33.angle=old+Math.atan2(Math.sin(da),Math.cos(da))*(1-Math.exp(-7*dt));
  const h=sky33.angle+sky33.turn,co=Math.cos(h),si=Math.sin(h);
  const lead=36*Math.tan(sky33.fov*Math.PI/360)*.29;
  return {eye:[p[0]+si*lead,p[1]+36+Math.max(0,(c.lift||0)-2),p[2]-co*lead],
    aim:[0,-1,0],right:[co,0,si],fov:sky33.fov}
 }
''')
    edit('tiles.enter(memory);race=r;r.active=true;r.round=1;', '''tiles.enter(memory);race=r;r.active=true;r.round=1;
  Object.assign(sky33,{on:!view,angle:null,turn:0,fov:56});if(!view)lensMode(0,true);''')
    edit("  }else if(k==='KeyB')r.local.use=true;", """  }else if(k==='KeyT'){
   sky33.on=!sky33.on;sky33.angle=null;lensMode(0,true)
  }else if(k==='KeyB')r.local.use=true;""")
    before('   if(cam.drone)flight(false);\n   if(wetTest)waterView=0;',"""   if(rr.active&&!rr.view&&!silent){
    const was=sky33.on;sky33.on=arguments.length===0&&!sky33.on&&cam.mode===7;
    if(arguments.length===0&&n===1&&cam.mode===0&&was)n=0;
    sky33.angle=null
   }
""")
    before("     lens={...lens,roulette:rr,opponents:", """     else if(high33()&&(!rr.probe||rr.probe.live))lens={...cam,mode:0,orbit:0,rear:false,drone:overhead33(model,Math.min(drawTime,.15))};
""")
    before('   if(!ready||(!examining&&(paused||!driveCam.drone&&!orbitView())))return;',"""   if(high33()&&!rr.getPause()){
    screen.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,turn:sky33.turn,aerial:true};return
   }
""")
    before('   if(drag.desk){',"""   if(drag.aerial){sky33.turn=drag.turn+(drag.x-e.clientX)*.007;redraw=true;return}
""")
    before('   if(rr.active&&rr.view){rr.director.resetLens();',"""   if(high33()){sky33.turn=0;sky33.fov=56;redraw=true;return}
""")
    before('   if(!paused&&!cam.drone&&!examining&&!orbitView()){',"""   if(high33()&&!rr.getPause()){e.preventDefault();sky33.fov=lim(sky33.fov*Math.exp(pixels*.001),26,84);redraw=true;return}
""")
    # One local ID on the starting grid. It disappears at lights out.
    before('<div id="rrGo">','<div id="grid33" hidden>YOU</div>')
    before('#gfxPause33{margin:',"""#grid33{position:fixed;left:50%;top:calc(64.5% + 1vh);transform:translate(-50%,var(--nose33));background:#ff5326;color:white;font:17px Race,sans-serif;letter-spacing:.06em;padding:1px 8px 3px;border-radius:2px}
#grid33:before{content:"";position:absolute;left:calc(50% - 6px);top:-6px;border-width:0 6px 7px;border-style:solid;border-color:transparent transparent #ff5326}
""")
    before("  label('rrGo',t<0?", """  const grid33=$('grid33');
  grid33.hidden=t>=0||!high33();
  if(!grid33.hidden)grid33.style.setProperty('--nose33',3.95/Math.tan(sky33.fov*Math.PI/360)+'vh');
""")
    edit("    d.until>t?'Rejoining':","    t<0?'Starting grid':d.until>t?'Rejoining':")
    # Drop verbose, non-executable comments from the standalone JS only.
    i=s.index('function rig(car,cam,gravel,time){')
    j=s.index('const rrLanding=',i)
    s=s[:i]+re.sub(r'(?m)^ +// [^\n]{48,}\n','',s[i:j])+s[j:]
    return s
