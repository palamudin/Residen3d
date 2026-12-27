"""Redeem a banked pickup on the first live tick. Keep the scripted replay clock."""
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(a[:97],s.count(a))
        s=s.replace(a,b)
    edit('Q or D-pad left deploys your stored road change. Cross the finish during the 1.5 s warning and it cancels.', 'Q or D-pad left sends your stored road change out from your car instantly.')
    edit('If a switch is coming, the pickup hint rates it for the next surface.', 'The pickup hint rates it for the surface under your wheels.')
    edit('  const wait=r.lockUntil-t,bank=d.heldKit??-1;', '  const bank=d.heldKit??-1;')
    edit("const status=r.warning>=0?roads[r.warning]+' in '+Math.max(0,r.pendingAt-t).toFixed(1)+' s':d.pitting?",'const status=d.pitting?')
    edit("wait>0&&load>=0?'Road ready in '+wait.toFixed(1)+' s':''","''")
    edit("colors[r.warning]||'#ffc777'", "'#ffc777'")
    edit('r.view||load<0||r.warning>=0||wait>0||d.until>t','r.view||load<0||d.until>t')
    edit('Car.affinity(o.value,r.warning>=0?r.warning:here22)', 'Car.affinity(o.value,here22)')
    edit('  if(r.warning>=0&&r.author===d.id){\n   r.warning=-1;r.author=r.pendingAt=r.lockUntil=0\n  }\n','')
    edit('tick:-360,lockUntil:0,warning:-1,pendingAt:0,expiry:0,event:null','tick:-360,author:0,lockUntil:0,warning:-1,pendingAt:0,expiry:0,event:null')
    i=s.index('  // A deployed road lasts')
    j=s.index('  sync22();',i)
    s=s[:i]+'''  if(!r.again&&meter?.planned)meter.script(r);
'''+s[j:]
    edit('''   if(!meter?.planned&&d.use&&d.held>=0&&r.warning<0&&t>=r.lockUntil&&t>=d.until){
    r.warning=d.held;r.pendingAt=t+1.5;r.lockUntil=t+5;r.author=d.id;d.held=-1
   }''','''   if(!meter?.planned&&d.use&&d.held>=0&&d.held<roadSet.length&&t>=d.until){
    const road35=d.held;d.held=-1;r.author=d.id;
    switchTo(road35);signal(d,'road')
   }''')
    edit('const target=r.warning>=0?r.warning:(d.surface22??r.surface);','const target=d.surface22??r.surface;')
    edit('else if(n!==r.surface){\n    const prev=r.wave22;', 'else if(n!==r.surface||!r.probe?.planned){\n    const prev=r.wave22;')
    edit('old:keys22[r.surface],p,start:r.time,prev}', 'old:keys22[r.surface],p,start:r.time,prev,live35:!r.probe?.planned}')
    edit('return {key,old,start:start/120,p}', 'return {key,old,start:start/120,p,live35:true}')
    # Include all four contact patches immediately. The shader reads the same radius.
    edit('w.radius=radius22(Math.max(0,t-w.start));','w.radius=radius22(Math.max(0,t-w.start))+(w.live35?1.5:0);')
    edit('c.vinyl={at:r.time,from:c.rrKit}', 'c.vinyl={at:r.time,from:c.rrKit,live35:!r.probe?.planned}')
    edit('const dt=kitClock-c.vinyl.at;', 'const dt=(kitClock-c.vinyl.at)*(c.vinyl.live35?2.3:1)+(c.vinyl.live35?.1:0);')
    edit('rr.time-o.c.vinyl.at<1.92', 'rr.time-o.c.vinyl.at<(o.c.vinyl.live35?1.82/2.3:1.92)')
    # Never rely on a single Q frame. A retry carries its original server tick,
    # so the authority can reject late requests for a newly banked road.
    edit("peakLink('crash-roulette-arcade34:'","peakLink('crash-roulette-arcade35:'")
    edit('Number(!!r.sectors),22,34]);','Number(!!r.sectors),22,35]);')
    edit('if(m[5]===34&&p.born===undefined', 'if(m[5]===35&&p.born===undefined')
    edit('  const e={time:r.time,id:d.id,kind};',"""  if(kind==='load'||kind==='road'||kind==='car')r.contactTick=r.tick;
  const e={time:r.time,id:d.id,kind};""")
    edit("d.held=o.value;signal(d,'load')", "d.held=o.value;d.picked35=r.tick;signal(d,'load')")
    edit('held:-1,heldKit:-1,useKit:false,token34:0','held:-1,picked35:0,heldKit:-1,useKit:false,token34:0')
    edit('let owner=me,pending34=0;', 'let owner=me,pending34=0,pending35=0;')
    edit('pending34=shift=0;', 'pending35=pending34=shift=0;',3)
    edit('p.cages=[];p.input=null;p.last=-999}', 'p.cages=[];p.input=null;p.last=-999;p.road35=-1}',2)
    edit('  if(pressed)pending34=d.token34||0;', '''  if(d.held<0||stamp-pending35>120)pending35=0;
  if(d.use&&d.held>=0)pending35=stamp+1;
  if(pressed)pending34=d.token34||0;''')
    edit('16*!!d.use+32*!!d.recover;', '16*!!pending35+32*!!d.recover;')
    edit('  if(pending34)msg.push(pending34);', '  if(pending35||pending34)msg.push(pending34,pending35);')
    edit('(m.length!==7&&m.length!==8)','(m.length!==7&&m.length!==9)')
    edit('   if(f&16)d.use=true;if(f&32)d.recover=true;', '''   if(f&16&&d.held>=0&&Number.isInteger(m[8])&&m[8]>(p.road35??-1)&&m[8]>(d.picked35||0)&&m[8]<=r.tick+1){
    p.road35=m[8];d.use=true
   }
   if(f&32)d.recover=true;''')
    return s
