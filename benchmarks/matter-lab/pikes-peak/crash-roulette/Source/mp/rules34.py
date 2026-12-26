"""Live heats spend inventory. The beam retires one driver at a time."""
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(s.count(a),a[:120])
        s=s.replace(a,b)
    edit('recover(){if(r.local)r.local.recover=true}', 'recover(){if(!r.view)r.local.recover=true}')
    edit('get view(){return !r.local||r.local.done}', 'get view(){return !r.local||r.local.done||!!r.again}')
    edit('if(d.done||r.time<0||d.until>r.time)return;', 'if(d.done||r.again||r.time<0||d.until>r.time)return;')
    edit(' function switchTo(n,remote22=false){',' function switchTo(n,remote22=false){\n  if(!remote22&&r.again)return;')
    edit('coating.setWave22(r.wave22,r.time)','coating.setWave22(r.wave22,r.again?r.again-6:r.time)')
    edit('const r=cam.roulette;time=r.time;event=e;', 'const r=cam.roulette;time=r.again?r.again-6:r.time;event=e;')
    edit(' function collect(d,from){', ''' function retire34(d){
  d.held=d.heldKit=-1;d.token34=0;d.kitReady34=0;d.remote=null;
  d.pitting=d.useKit=d.use=d.recover=false;d.c.throttle=0;
  if(d===r.local)controlsOff();
  if(r.warning>=0&&r.author===d.id){
   r.warning=-1;r.author=r.pendingAt=r.lockUntil=0
  }
  r.contactTick=r.tick
 }
 function collect(d,from){
  if(d.done||r.again)return;''')
    i=s.index('  if(meter?.planned)meter.script(r);')
    j=s.index('   if(!o.active&&t<o.wake)',i)
    s=s[:i]+'''  // A deployed road lasts until another live racer replaces it.
  if(!r.again){
   if(meter?.planned)meter.script(r);
   else if(r.warning>=0&&t>=r.pendingAt){
    const author=r.drivers.find(d=>d.id===r.author);
    if(author&&!author.done){switchTo(r.warning);signal(author,'road')}
    r.warning=-1;r.pendingAt=0
   }
  }
  sync22();
  if(!r.again)for(const [j,o] of items.entries()){
'''+s[j:]
    edit('   if(d.done){\n    // The timing beam','   if(d.done||r.again){\n    // The timing beam')
    edit('    d.recover=d.use=false;\n    c.step(h,','    d.recover=d.use=d.useKit=false;\n    c.step(h,')
    edit('   if(d.done){\n    if(!c.off&&!c.wrecked)', '   if(d.done||r.again){\n    if(!c.off&&!c.wrecked)')
    edit('d.c.throttle=0;d.pitting=false;d.useKit=d.use=d.recover=false;if(!r.first)r.first=t', 'retire34(d);if(!r.first)r.first=t')
    edit('if(r.first&&!r.again&&(order.at(-1).done||t-r.first>50))r.again=t+6','''if(r.first&&!r.again&&(order.at(-1).done||t-r.first>50)){
   r.again=t+6;r.warning=-1;r.author=r.pendingAt=r.expiry=r.lockUntil=0;
   for(const d of r.drivers)if(!d.done)retire34(d)
  }''')
    edit("roads[here22]+(here22===r.surface&&r.expiry>t&&t>0?'   '+(r.expiry-t).toFixed(1)+'s':'')","roads[here22]")
    edit('Q or D-pad left deploys your stored road change. Everyone gets a 1.5 s warning.', 'Q or D-pad left deploys your stored road change. Cross the finish during the 1.5 s warning and it cancels.')
    return s
