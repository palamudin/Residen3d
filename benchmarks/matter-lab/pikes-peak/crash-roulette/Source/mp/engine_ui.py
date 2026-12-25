"""Engine selection, transmission setup, torque display and dashboard."""

VOICES = (
    ("i4", "2.0 L inline-four · Naturally aspirated"),
    ("i4t", "2.0 L inline-four · Turbo"),
    ("i6", "3.2 L inline-six · Naturally aspirated"),
    ("i6t", "3.0 L inline-six · Turbo"),
    ("v8", "5.0 L V8 · Naturally aspirated"),
    ("v8t", "4.4 L V8 · Turbo"),
    ("v8sc", "6.2 L V8 · Supercharged"),
)

def apply(s):
    def edit(key, replacement):
        nonlocal s
        assert s.count(key) == 1, key
        s = s.replace(key, replacement)

    options = ''.join(f'<option value="{key}">{title}</option>' for key, title in VOICES)
    anchor = 'to catch the slide.</p>'
    edit(anchor, anchor + f"""
   <section id="engineChoice">
    <h2 id="engineTitle" class="kicker">Engine</h2>
    <select id="engineTone" aria-labelledby="engineTitle" aria-describedby="engineStats engineTip" aria-keyshortcuts="J">{options}</select>
    <div id="engineStats" aria-live="polite"></div>
    <svg id="torqueCurve" role="img" aria-label="Full throttle torque by engine speed" viewBox="0 0 360 60" preserveAspectRatio="none"></svg>
    <div id="torqueAxis" aria-hidden="true"><span>0</span><span>3k</span><span>6k</span><span>9k</span></div>
    <p id="engineTip">Press <kbd>J</kbd> or <kbd>D-pad ↑</kbd> to switch engines while driving.</p>
   </section>""")
    edit('<label>Gearbox<select id="gearing">','<label>Shift mode<select id="gearing">')
    anchor='  <div class="row"><label>Shift mode<select id="gearing">'
    edit(anchor, """
    <div id="boxSetup">
     <div class="fitLine">
      <label for="boxType">Gearbox</label>
      <label class="fitAuto"><input type="checkbox" id="boxSound" checked>Gearbox sound</label>
     </div>
     <select id="boxType" aria-describedby="boxHint boxSpeeds"><option value="city">City</option><option value="sport" selected>Sport</option><option value="race">Race</option><option value="rally">Rally</option></select>
     <div id="boxHint">Nominal km/h at redline <span id="boxShift"></span></div>
     <div id="boxSpeeds" aria-live="polite"></div>
    </div>
""" + anchor)
    edit('<div id="cluster">','<div id="cluster"><div id="boostGauge" hidden>BOOST <span id="boostValue"></span> bar</div>')
    edit('</style></head>', """
#engineChoice{border-top:1px solid var(--hair);margin-top:21px;padding-top:17px}
#engineTone{margin:0;font-size:16px}
#engineTip kbd{white-space:nowrap}
#engineStats,#torqueAxis{display:flex;justify-content:space-between;font-variant-numeric:tabular-nums;gap:4px;flex-wrap:wrap}
#engineStats{margin:12px 0 7px;font-size:14px}
#engineStats span:first-child{color:#ff956e}
#torqueCurve{display:block;width:100%;height:60px;background:#080e16a6;stroke:none}
#torqueAxis{font-size:12px;color:var(--cold);margin-top:2px}
#boostGauge{margin:0 0 6px auto;width:fit-content;background:#0b131dc7;border-left:3px solid var(--fire);padding:3px 8px;font:14px Bar,sans-serif;font-variant-numeric:tabular-nums}
#boostValue{margin-left:7px}
#gear.shiftNow{background:#fff;color:#db3013}
#boxSetup{border-top:1px solid var(--hair);padding-top:10px;margin-bottom:16px}
#boxType{margin-top:4px}
#boxHint{display:flex;flex-wrap:wrap;justify-content:space-between;gap:3px 9px;color:var(--cold);font-size:13px;margin:11px 0 7px}
#boxSpeeds{display:grid;grid-template-columns:repeat(6,1fr);gap:2px;font-variant-numeric:tabular-nums}
#boxSpeeds div{text-align:center;background:#080e16a6;padding:6px 0;font-size:15px}
#boxSpeeds small{display:block;color:#ff926d;font:12px Bar,sans-serif;margin-bottom:2px}
#notice.tone{display:block;max-width:92vw;width:max-content;background:#0b141fea;border-left:3px solid var(--fire)}
.driving #notice.tone{top:5vh;bottom:auto}
.driving.inRace #notice.tone{top:17vh}
</style></head>""")
    edit('M toggles audio.', 'M toggles audio. J changes the engine.')
    edit('D-pad left cycles weather.', 'D-pad left cycles weather. D-pad up changes the engine.')

    anchor = " const params=new URLSearchParams(location.search),pace=drivePacing();"
    edit(anchor, anchor + """
 function savedTone(k){try{return localStorage.getItem(k)}catch{}}
 function saveTone(k,v){try{localStorage.setItem(k,v)}catch{}}
 function driveChoice(id,key,fallback,change){
  const el=$(id),ids=Array.from(el.options,o=>o.value),store='peak-'+key+'-1';
  let i=ids.indexOf(params.get(key)?.toLowerCase());
  if(i<0)i=ids.indexOf(savedTone(store));
  change(el.selectedIndex=i<0?fallback:i);
  el.onchange=()=>{change(el.selectedIndex);saveTone(store,ids[el.selectedIndex])};
  return el
 }
 const boxSound=$('boxSound'),gearMuteKey='peak-gear-muted-1';
 globalThis.peakGearMuted=savedTone(gearMuteKey)==='1';
 boxSound.onchange=()=>{
  globalThis.peakGearMuted=!boxSound.checked;
  saveTone(gearMuteKey,globalThis.peakGearMuted?'1':'0')
 };
 function syncBox(){
  boxSound.checked=!globalThis.peakGearMuted;
  $('boxType').selectedIndex=car.box;
  const box=Car.boxes[car.box];
  label('boxShift',Math.round(box.shift*1000)+' ms shift');
  $('boxSpeeds').innerHTML=box.ceiling.slice(1).map((v,i)=>'<div><small>G'+(i+1)+'</small>'+Math.round(v*3.6*car.redlineScale)+'</div>').join('')
 }
 function chooseEngine(i){
  car.engine=globalThis.peakEngine=i;
  const e=car.motorSpec,x=r=>r/25,y=n=>58-52*n/Math.max(...Car.engines.map(a=>a.peakNm));
  const curve=e.curve.map(([r,n])=>x(r)+','+y(n)).join(' ');
  const peak=e.curve.find(v=>v[1]===e.peakNm);
  $('engineStats').innerHTML='<span>'+e.peakNm+' Nm at '+peak[0]+' rpm</span><span>'+e.peakKw+' kW</span><span>Limit '+e.limit+' rpm</span>';
  $('torqueCurve').innerHTML='<path d="M120 0V60M240 0V60M0 32H360" stroke="#ffffff22" stroke-width="1"/><path d="M'+x(e.limit)+' 0V60" stroke="#ff6b62" stroke-dasharray="3 3"/><path d="M'+x(e.idle)+' 60L'+curve+'V60Z" fill="#ff67331f"/><polyline points="'+curve+'" stroke="#ff926d"/><circle cx="'+x(peak[0])+'" cy="'+y(e.peakNm)+'" r="3" fill="white"/>';
  $('boostGauge').hidden=!e.boostBar;
  syncBox()
 }
 driveChoice('boxType','box',1,i=>{car.box=i;syncBox()});
 const tone=driveChoice('engineTone','engine',3,chooseEngine);
 function nextTone(){
  tone.selectedIndex=(tone.selectedIndex+1)%tone.options.length;
  tone.onchange();
  msg(tone.options[tone.selectedIndex].textContent+(muted?' · Muted':''),true)
 }""")
    edit("   activePage=index;","   activePage=index;\n   if(index===1)syncBox();")
    # Both the regular HUD and the paused telemetry use live simulation state.
    edit("lastMeter=now;drawMap(", """lastMeter=now;
    $('gear').classList.toggle('shiftNow',car.rpm>=.94*car.motorSpec.limit);
    if(car.motorSpec.boostBar)label('boostValue',(car.boost*car.motorSpec.boostBar).toFixed(2));
    drawMap(""")
    edit('width(car.rpm/7200)', 'width(car.rpm/(car.motorSpec?.limit||7140))')
    edit('  <dl class="tmPairs">','''  <dl class="tmPairs">
   ${car.motorSpec?pair('Torque',fixed(car.torque)+' Nm')+pair('Boost',car.motorSpec.boostBar?fixed(car.boost*car.motorSpec.boostBar,2)+' bar':'—'):''}''')

    # WebGPU uses the w component beside the up vector for the redline. All
    # normal transforms use xyz. The old damage value here had no consumers.
    edit('...x,car.rpm,...y,car.damage,', '...x,car.rpm,...y,car.motorSpec.limit,')
    edit('...x,c.rpm,...y,c.damage,', '...x,c.rpm,...y,c.motorSpec?.limit??7140,')
    edit('select(7.,8.,tach)', 'select(7.,9.,tach)')
    edit('sat(rpm/8000.)', 'sat(rpm/9000.)')
    edit('tach&&t>=.90', 'tach&&t*9000.>=C.by.w')
    edit('tach&&major==8.', 'tach&&major*1000.>=C.by.w')
    edit('smoothstep(5180.,5300.,rpm-bulb*410.)', 'smoothstep(.72,.735,rpm/C.by.w-bulb*.057)')
    edit('rpm>6760.', 'rpm>.94*C.by.w')
    # The Lite dial is a cached image, so paint the redline with the needle.
    edit('// 0–8000 rpm. The red sector starts at the 7200 rpm cut.', '// Fixed dial for all engines.')
    edit('4.47*value/8000', '4.47*value/9000')
    edit('i<=40;i++){\n  const a=angle(i*200)', 'i<=45;i++){\n  const a=angle(i*200)')
    edit("const hot=i>=36?'#ff5037':major?", "const hot=major?")
    arc="g.beginPath();g.arc(0,0,73,angle(7200),angle(8000));g.lineWidth=4;g.strokeStyle='#e93626';g.stroke();"
    edit(arc,'')
    edit('const rpm=lim(car.rpm||0,0,8000);','const rpm=lim(car.rpm||0,0,9000),limit=car.motorSpec.limit;')
    edit('rpm<2970+337*i','rpm<limit*(.413+.047*i)')
    edit('g.translate(dx,dy);g.rotate(angle(rpm));',
         'g.translate(dx,dy);'+arc.replace('7200','limit').replace('8000','9000')+'g.rotate(angle(rpm));')
    # Only show the short-lived engine notice in the minimal driving HUD.
    edit("function msg(t){if(driving||paused)return;label('notice',t);",
         "function msg(t,sound=false){if(driving&&!sound||paused)return;$('notice').classList.toggle('tone',sound);label('notice',t);")
    edit("if(pressed(14))cycleWeather();", "if(pressed(12))nextTone();if(pressed(14))cycleWeather();")
    anchor = "   if(!e.ctrlKey&&hasGPU&&e.code==='KeyN'){"
    edit(anchor, """   if(!e.ctrlKey&&!cam.drone&&e.code==='KeyJ'&&!e.isComposing&&!e.target?.isContentEditable&&!e.target?.matches?.('input,textarea,select')){
    e.preventDefault();if(!e.repeat)nextTone();return
   }
""" + anchor)
    return s
