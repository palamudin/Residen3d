# Reuse one pair of switches in the two menus, with one source of truth.
patch('<div id="timedLine">','''<div id="driveFit"><section id="fitControls" aria-label="Drive options">
 <div class="fitCols">'''+''.join(f'''
  <div>
   <div class="fitLine"><label for="{id}Kit">{label}</label>
    <label class="fitAuto"><input type="checkbox" id="{id}Auto" aria-label="Automatic {label.lower()}" checked>Auto</label></div>
   <select id="{id}Kit" disabled></select>
  </div>''' for id,label in [('tyre','Tyres'),('suspension','Suspension')])+'''
 </div><p id="fitInfo" aria-live="polite"></p>
</section></div>
<div id="timedLine">''')
patch('<p id="tyreFit" aria-live="polite"></p>','<div id="settingsFit"></div>')
# Keep the existing live region ID for telemetry scripts.
patch('id="fitInfo"','id="tyreFit"')
patch('</head>','''<style>
#fitControls{border-top:1px solid var(--hair);padding-top:14px;margin:19px 0 0}
.fitCols{display:grid;grid-template-columns:1fr 1fr;gap:var(--g)}
.fitCols>div{min-width:0}
.fitLine,#panel .fitLine label{display:flex;align-items:center;justify-content:space-between;margin:0}
#panel .fitLine label{font:normal 19px Race,sans-serif;letter-spacing:.45px;color:white}
#panel .fitLine .fitAuto{font:600 14px Arial,sans-serif;gap:0;padding:6px 0;cursor:pointer;color:#bed3df}
#panel .fitAuto input{width:17px;height:17px;margin:0 7px 0 0;accent-color:#ff632e;cursor:pointer}
#panel #fitControls select{width:100%;margin-top:4px}
#panel #fitControls select:disabled{opacity:1;color:#a5c8cf;background-color:#14212b}
#panel #tyreFit{color:var(--cold);font-size:14px;margin:10px 0 0}
@media(max-width:550px){.fitCols{grid-template-columns:1fr;gap:10px}}
</style></head>''')
patch('   activePage=index;',"""   activePage=index;
   if(index<2){
    const place=$(index?'settingsFit':'driveFit');
    if($('fitControls').parentNode!==place)place.appendChild($('fitControls'));
    syncFit()
   }""")
a=s.index('   const k=fitment(gravel);')
b=s.index("   $('hud').classList.toggle('loose'",a)
s=s[:a]+'   syncFit();\n'+s[b:]
# In this part of the file all existing fitment reads now refer to the local subject.
patch('fitment(gravel).','fitment(gravel,coating.mode,car).',8)
patch('const kit=fitment(gravel),hub=project','const kit=fitment(gravel,coating.mode,car),hub=project')
patch(' function settleRoad(){',use('drive.js')+'\n function settleRoad(){')
# C.info.x formerly stored an unread impact value. One kit id for all passes,
# including peer shadows and cockpit mirrors. No additional uniform allocation.
patch('frame.set([car.impact,cam.exposure??1,...skySize],104);','frame.set([fitment(gravel,coating.mode,car).id,cam.exposure??1,...skySize],104);')
patch('b[180]=a.id;b[182]=a.tile;', 'b[104]=c.kit?.id??base[104];b[180]=a.id;b[182]=a.tile;')
