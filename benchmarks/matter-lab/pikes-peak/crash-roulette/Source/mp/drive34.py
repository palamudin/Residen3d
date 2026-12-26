"""Pin the aerial lens in world space. Keep the two player pickups independent."""
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(s.count(a),a[:97])
        s=s.replace(a,b)
    i=s.index(' function overhead33(')
    j=s.index('const rr=(()=>',i)
    s=s[:i]+''' function sideAngle34(){
  if(sky33.angle==null){
   const line=Vsub(road(rr.start+58).p,road(rr.start).p);
   sky33.angle=Math.atan2(line[2],line[0])
  }
  return sky33.angle+sky33.turn
 }
 function overhead33(c,dt){
  const t=c.off?fallLane(c):road(c.s),p=at(t,c.x,0);
  const h=sideAngle34(),co=Math.cos(h),si=Math.sin(h);
  const bias=36*Math.tan(sky33.fov*Math.PI/360)*.18;
  return {eye:[p[0]+si*bias,p[1]+36+Math.max(0,(c.lift||0)-2),p[2]-co*bias],
    aim:[0,-1,0],right:[co,0,si],fov:sky33.fov}
 }
''' + s[j:]
    edit('const ang=(sky33.angle??Math.atan2(p.f[0],-p.f[2]))+sky33.turn;', 'const ang=sideAngle34();')
    edit('if(top||wide)drone.along=Vnorm(Vsub(road(s+22).p,road(s-22).p));', '''if(top)drone.along=Vsub(road((rr.start??688)+58).p,road(rr.start??688).p);
   else if(wide)drone.along=Vnorm(Vsub(road(s+22).p,road(s-22).p));''')
    edit('top:calc(64.5% + 1vh);transform:translate(-50%,var(--nose33))','top:59%;transform:translate(-50%,calc(-100% - var(--nose33)))')
    edit('top:-6px;border-width:0 6px 7px;border-style:solid;border-color:transparent transparent #ff5326','bottom:-6px;border-width:7px 6px 0;border-style:solid;border-color:#ff5326 transparent transparent')
    edit("3.95/Math.tan(sky33.fov*Math.PI/360)", "2.85/Math.tan(sky33.fov*Math.PI/360)")
    # The authoritative simulation owns both slots. AI banks and spends like a human driver.
    edit('kit:d.bot<0?0:rrCast[d.bot].kit,held:-1,done:false', 'kit:d.bot<0?0:rrCast[d.bot].kit,held:-1,heldKit:-1,useKit:false,token34:0,kitReady34:0,done:false')
    edit('d.until=r.time+1.2;d.held=-1;','d.until=r.time+1.2;d.held=d.heldKit=-1;d.useKit=false;d.token34=0;')
    edit("   }else{equip(d,o.value);signal(d,'car')}", """   }else{
    if(d.heldKit>=0)continue;
    d.heldKit=o.value;d.token34=0;d.kitReady34=r.tick+34+7*(d.id%5);signal(d,'load')
   }""")
    edit('}else if(n!==d.kit){','}else if(n!==d.kit&&!(d.heldKit>=0)){')
    edit('   d.use=false;d.before=c.s;', """   if(!meter?.planned&&d.heldKit>=0&&d.heldKit<spec.length&&t>=d.until){
    const kit=d.heldKit;
    if(d.bot>=0&&r.tick>=d.kitReady34){
     const target=r.warning>=0?r.warning:(d.surface22??r.surface);
     d.useKit=Car.affinity(kit,target)>=Car.affinity(d.kit,target)
    }
    if(d.useKit){d.heldKit=-1;d.token34=0;equip(d,kit);signal(d,'car')}
   }
   d.useKit=false;d.use=false;d.before=c.s;""")
    edit('d.c.throttle=0;d.pitting=false;d.use=d.recover=false;', 'd.c.throttle=0;d.pitting=false;d.useKit=d.use=d.recover=false;')
    edit("  }else if(k==='KeyB')r.local.use=true;", """  }else if(k==='KeyQ'||k==='KeyB'){
   if(r.local.held>=0)r.local.use=true
  }else if(k==='KeyE'){
   if(r.local.heldKit>=0)r.local.useKit=true
  }""")
    edit("...driveKeys,'KeyX','KeyQ','KeyE','KeyC'", "...driveKeys,'KeyX','KeyC'")
    edit("if(pressed(14)||pressed(3))action('KeyB');", "if(pressed(14)||pressed(3))action('KeyQ');if(pressed(12))action('KeyE');")
    edit(" $('rrPower').onclick=()=>action('KeyB');",""" $('rrPower').onclick=()=>action('KeyQ');
 $('rrKit34').onclick=()=>action('KeyE');""")
    edit('<button id="rrPower"></button>', '''<span id="rrAlert34"></span><button id="rrPower" aria-keyshortcuts="Q B"></button><button id="rrKit34" aria-keyshortcuts="E"></button>''')
    edit('#rrPower:enabled{cursor:pointer}', '''#rrAlert34:empty{display:none}
#rrAlert34{font-size:.91em}
#rrPickup button{display:flex;align-items:center;justify-content:space-between;gap:14px;pointer-events:auto;min-height:0;height:auto;padding:0;border:0;background:none;font:normal 1.26em/1.1 Race,sans-serif;text-transform:uppercase;letter-spacing:.02em;opacity:1}
#rrPickup button:enabled{cursor:pointer}
#rrPickup button:before{content:"Q";font:600 .72em/1.46 Bar,sans-serif;color:#061420;background:#dce8ef;min-width:1.5em;text-align:center;border-radius:3px}
#rrPickup #rrKit34:before{content:"E"}
#rrPickup button:disabled:before{background:#415465;color:#d8e0e5}
.rrWatch #rrPickup button:before{display:none}
.rrWatch #rrPickup button{justify-content:flex-end}
#rrPickup #rrNext{margin-top:3px;font-size:.79em}
@media(max-width:650px){#rrPickup{max-width:44%;padding:8px}#rrPickup button{font-size:1.17em;gap:6px}}''')
    i=s.index('  const status=r.warning>=0?')
    j=s.index('  const soon=items.filter',i)
    s=s[:i]+'''  const wait=r.lockUntil-t,bank=d.heldKit??-1;
  const status=r.warning>=0?roads[r.warning]+' in '+Math.max(0,r.pendingAt-t).toFixed(1)+' s':d.pitting?(d.c.damage>0||d.repaired>0&&d.repaired<1?'Repair   '+Math.round(100*d.repaired)+'%':'Pit   /   Clear'):
    t<0?'Starting grid':d.until>t?'Rejoining':wait>0&&load>=0?'Road ready in '+wait.toFixed(1)+' s':'';
  label('rrAlert34',status);$('rrAlert34').style.color=colors[r.warning]||'#ffc777';
  label('rrPower',load<0?'◇   Road empty':'◆   '+roads[load]);
  label('rrKit34',bank<0?'⬡   Car empty':'⬢   '+packs[bank]);
  $('rrPower').style.color=colors[load]||'#b6c6d1';
  $('rrKit34').style.color=colors[bank]||'#b6c6d1';
  $('rrPower').disabled=r.view||load<0||r.warning>=0||wait>0||d.until>t;
  $('rrKit34').disabled=r.view||bank<0||d.until>t;
'''+s[j:]
    edit('Bank a road change. Press B or D-pad left to switch it for everyone after a 1.5 s warning.', 'Q or D-pad left deploys your stored road change. Everyone gets a 1.5 s warning.')
    edit('Change the whole car kit. Match its colour to the road for maximum grip. Damage stays.', 'E or D-pad up fits your stored car kit. Match it to the road for grip. Damage stays.')
    edit('B deploys your road change.', 'Q deploys your road change. E fits your car kit.')
    edit('Press T for the overhead drone, C to cycle views. Scroll to zoom.', 'T toggles the fixed overhead view. C cycles views. Scroll to zoom, drag to rotate and double-click to reset.')
    edit('A hexagon changes your kit immediately.', 'A hexagon stores a kit. Press E to fit it.')
    return s
