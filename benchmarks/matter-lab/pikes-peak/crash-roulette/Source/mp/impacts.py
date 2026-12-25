"""Extend the shipped deformed hull solver to visible finishers & named P2P."""
from pathlib import Path

def apply(s):
    def edit(old,new):
        nonlocal s
        assert s.count(old)==1,(old[:50],s.count(old))
        s=s.replace(old,new)
    def part(file):
        return Path(__file__).with_name('impacts-'+file+'.js').read_text()

    edit('function peakContacts(cars,tick,hit=()=>{},laneAt=road){',
         'function peakContacts(cars,tick,hit=()=>{},laneAt=road,display=false,owner=null){')
    edit('    if(dot3(d,d)>5.25**2)continue;', '''    if(owner&&owner!==a.c&&owner!==b.c)continue;
    if(dot3(d,d)>5.25**2)continue;''')
    # Presentation-only separation on receipt of delayed packets. Do not
    # mutate authoritative velocities, emit hits or solve damage twice.
    edit('    const delta=max(-h.j,(h.target-dot3(relative(h),n))*h.mass);',
         '    const delta=display?0:max(-h.j,(h.target-dot3(relative(h),n))*h.mass);')
    edit('    c.x+=dx;b.y+=dy;', '''    c.x+=dx;
    if(display)continue;
    b.y+=dy;''')
    edit('    const at=local(p.axes,r);', '''    if(owner&&owner!==c)return;
    const at=local(p.axes,r);''')
    edit('    finishPatches(c,b,!!c.patchGravel)', '    if(!owner||owner===c)finishPatches(c,b,!!c.patchGravel)')

    edit('   d.hitTime=r.time;d.grudge=o.netId;if(v>1.6)signal(d,\'hit\')',"""   d.hitTime=r.time;d.grudge=o.netId;d.until=Math.min(d.until,r.time);
   r.contactTick=r.tick;
   if(v>1.6)signal(d,'hit')""")
    edit('  const smooth=prior&&prior.off===b.off',
         '  const smooth=r.time-b.hitTime>.11&&prior&&prior.off===b.off')
    edit('   if(clock%4)continue;','''   const bang=r.contactTick===r.tick;
   if(clock%4&&!bang)continue;''')
    edit('   if(clock%12===0){\n    damage(p,cache??=[]);','''   if(bang||clock%12===0)damage(p,cache??=[]);
   if(clock%12===0){''')
    edit('  r.tick=stamp+age;r.time=r.tick/120;if(advance)age++', '''  r.tick=stamp+age;r.time=r.tick/120;
  if(age)Car.pair(grid.map(d=>d.c),r.tick,undefined,road,true);
  if(advance)age++''')
    edit('     const margin=4.65+1.9*p.care+v*(.09+.16*p.care);',
         '     const margin=4.65+1.9*p.care+v*(.09+.16*p.care)-lim((risk-.7)/.3)*Math.min(1.92,v*.085);')
    edit('lim((2.65-.32*risk-dx)/.68)','lim((2.65-.32*risk-.29*lim((risk-.7)/.3)-dx)/.68)')
    # One damage encoding for both transports. In free drive the physical
    # sender is the owner, so the receiving slot never comes from the wire.
    code=s[s.index(' const offset=2+2*(12+8+4*6+4+3+8*4);'):s.index(' function damage(p,cache){')]
    crush=s[s.index(' function crush(a){'):s.index(' // Keep presenting for 100 ms')]
    shared=code+crush.replace('function crush(a){\n  const c=grid[a[1]-1]?.c;if(!c)return;',
                              'function crush(a,c){')
    edit(code,'')
    edit(crush,'')
    edit('active?shape(d):new Uint8Array([67,d.id])','active?peakWire.shape(d):new Uint8Array([67,d.id])')
    edit('if(a[0]===67&&sample)return crush(a);','if(a[0]===67&&sample){const c=grid[a[1]-1]?.c;if(c)peakWire.crush(a,c);return}')
    edit(' return {frame,read,fields,wheel,size,setup,select,fall,damage}',shared+' return {frame,read,fields,wheel,size,setup,select,fall,damage,shape,crush}')
    # Free drive. One owner per car, independent predictions, no remote force API.
    edit('net=peakMesh(room,{status,error:status})', 'net=peakMesh(room,{status,error:status,grid:true})')
    edit(' function mark(){coating.mark(car,gravel)}',part('peer')+' function mark(){coating.mark(car,gravel)}')
    edit('  car.step(dt,input,road,gravel);\n  if(car.off||turnAtRoadEnd', '  car.step(dt,input,road,gravel);\n  solveNearby();\n  if(car.off||turnAtRoadEnd')
    edit('  if(a[0]===82)return inputRoad(a,p);', '''  if(a[0]===82)return inputRoad(a,p);
  if(a[0]===67&&p.state){
   if(t-(p.crushTime??-Infinity)<35)return;
   peakWire.crush(a,p.c);p.crushTime=t;return
  }''')
    edit('  let frame;\n  for(const p of peers.values()){','  let frame,crush;\n  for(const p of peers.values()){')
    edit('   if(t-p.lastRoad>=50&&(p.live.size||p.sync||p.batch.size)){', '''   const k=car.structure;
   if(t-(p.shaped??-Infinity)>=115&&(p.k!==k||p.ver!==k.version||p.damaged!==car.damage)){
    const active=!!(k.version||car.damage||car.partMask||car.hubMask);
    if(!(active||p.dirty)||link.send(p.id,crush??=(active?peakWire.shape({id:1,c:car}):new Uint8Array([67,1])))){
     p.shaped=t;p.k=k;p.ver=k.version;p.damaged=car.damage;p.dirty=active
    }
   }
   if(t-p.lastRoad>=50&&(p.live.size||p.sync||p.batch.size)){''')
    edit('   const overlap=o=>!!o.off===c.off', '''   if(p.ghost&&t<p.contactView){c.s=p.ghost.s;c.x=p.ghost.x}
   const overlap=o=>!!o.off===c.off''')
    edit('Cars pass through each other. Everyone can change conditions.', 'Live contact between drivers. Everyone can change conditions.')
    return s
