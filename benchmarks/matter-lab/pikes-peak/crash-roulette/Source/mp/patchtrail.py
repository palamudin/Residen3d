# A single solver patch feeds the wet layer, gravel bed, verge and wakes.
# Stock sweeps retain their exact arithmetic and their original tuning.
patch('const coating=(()=>{', '''// Contact coordinates are evaluated on the fixed tick. A bend or repair can
// change a hub's lateral position abruptly. Reproject the loaded patch onto
// the old chassis pose so a new contact cannot draw across that gap.
function trailOpen(w,p){
 return w.lost||!(w.load>0)||p&&(p.type==='air'||p.type==='lost'||!(p.gap<=.0005)||!Number.isFinite(p.s+p.across))
}
function trailOrigin(c,p,s,x,yaw){
 const dx=p.across-c.x,dz=p.s-c.s,a=yaw-c.yaw,co=Math.cos(a),si=Math.sin(a);
 return [x+dx*co+dz*si,s+dz*co-dx*si]
}
function trailSpan(p){
 if(!p)return 1;
 if(p.type==='rim')return .24;
 if(p.type==='sidewall')return .41;
 const l=p.lanes;
 const coverage=l?lim((l[0]+l[1]+l[2])/3):1;
 return Math.min(p.type==='edge' ? .67 : 1,.35+.65*coverage)
}
function trailShear(w,p){
 return p?lim(Math.max(w.slip||0,smooth(.4,9,Math.abs(w.scrub||0)))):lim(w.slip||0)
}
const coating=(()=>{''')
patch('''   if(!(w.load>0))continue;
   const a=x0+w.x*ca+w.z*sa,b=s0+w.z*ca-w.x*sa;
   const u=c.x+w.x*cb+w.z*sb-a,v=c.s+w.z*cb-w.x*sb-b;
   const ds=Math.hypot(u,v),slip=lim(w.slip||0);''','''   const patch=w.contact?.active?w.contact:null;
   if(trailOpen(w,patch))continue;
   const from=patch?trailOrigin(c,patch,s0,x0,t0):null;
   const a=patch?from[0]:x0+w.x*ca+w.z*sa,b=patch?from[1]:s0+w.z*ca-w.x*sa;
   const u=(patch?patch.across:c.x+w.x*cb+w.z*sb)-a,v=(patch?patch.s:c.s+w.z*cb-w.x*sb)-b;
   const ds=Math.hypot(u,v),slip=trailShear(w,patch);''')
patch('rad=.5*(c.kit?.width||.22)+.023+.048*Math.abs(ratio)+.018*slip;', 'rad=(.5*(c.kit?.width||.22)+.023+.048*Math.abs(ratio)+.018*slip)*trailSpan(patch);')
patch('lim(w.load/3200,.18,1.8)', 'lim(w.load/3200,patch?0:.18,1.8)')
patch('''  if(w.lost)continue;
  const s=car.s+w.z*y-w.x*q,x=car.x+w.x*y+w.z*q;
  const x0=px0+w.x*y0+w.z*q0,s0=ps0+w.z*y0-w.x*q0;''','''  const patch=w.contact?.active?w.contact:null;
  if(trailOpen(w,patch))continue;
  const from=patch?trailOrigin(car,patch,ps0,px0,yaw-turn):null;
  const s=patch?patch.s:car.s+w.z*y-w.x*q,x=patch?patch.across:car.x+w.x*y+w.z*q;
  const x0=patch?from[0]:px0+w.x*y0+w.z*q0,s0=patch?from[1]:ps0+w.z*y0-w.x*q0;''')
patch('const strength=lim(w.slip||0),load=lim(w.load/3250,.38,1.9);', 'const strength=trailShear(w,patch),load=lim(w.load/3250,.38,1.9);')
patch('radius=.034+.5*(car.kit?.width||.22)+.022*strength+.012*(load-1),length=.181+.032*load;', '''span=trailSpan(patch);
  const radius=(.034+.5*(car.kit?.width||.22)+.022*strength+.012*(load-1))*span,length=(.181+.032*load)*Math.sqrt(span);''')
# Keep the rut's independent bed variation from overwhelming narrow gouges.
patch('rim=width+bedWidth[j]+.023*(soft-1);','rim=width+span*bedWidth[j]+span*.023*(soft-1);')
patch('''  const points=car.wheels.map((w,j)=>{
   const k=3*j,across=''','''  const points=car.wheels.map((w,j)=>{
   if(w.contact?.active){
    const a=w.contact;
    if(trailOpen(w,a))return null;
    const [sx,ss]=s===car.s&&x===car.x&&yaw===car.yaw?[a.across,a.s]:trailOrigin(car,a,s,x,yaw);
    const t=car.off?fallLane(car,car.runout+ss-car.s):road(ss);
    const pos=at(t,sx,a.y??edgeSupport(ss,sx,w.road,t));
    pos.push(sx);return pos
   }
   const k=3*j,across=''')
patch('''   const w=car.wheels[j];if(!(w.load>60))continue;
   const [ax,,az,x0]=prev.points[j],[bx,by,bz,x]=here.points[j];''','''   const w=car.wheels[j];if(w.lost||!(w.load>60)||!prev.points[j]||!here.points[j])continue;
   const [ax,,az,x0]=prev.points[j],[bx,by,bz,x]=here.points[j];''')
patch('const width=.094+.026*load+.022*slip+.025*Math.abs(shear);','const width=(.094+.026*load+.022*slip+.025*Math.abs(shear))*trailSpan(w.contact?.active?w.contact:null);')
patch('''    let w=car.wheels[i];if(w.load<1)continue;
    const sx=car.x+w.x*co+w.z*si,ss=car.s+w.z*co-w.x*si;''','''    let w=car.wheels[i];const patch=w.contact?.active?w.contact:null;
    if(w.load<1||trailOpen(w,patch))continue;
    const sx=patch?patch.across:car.x+w.x*co+w.z*si,ss=patch?patch.s:car.s+w.z*co-w.x*si;''')
patch('smoke=gravel||wxMode?0:',"smoke=gravel||wxMode||patch?.type==='rim'?0:")
patch('const strength=kind===2?smoke:source;', 'const strength=(kind===2?smoke:source)*Math.sqrt(trailSpan(patch));')
patch('''      const p=at(station,sx,car.off?0:.095+edgeSupport(ss,sx,w.road,station));
      if(car.off)p[1]=ground(p[0],p[2])+.095;''','''      const p=at(station,sx,patch?.y!=null ? .095+patch.y : car.off?0:.095+edgeSupport(ss,sx,w.road,station));
      if(car.off&&patch?.y==null)p[1]=ground(p[0],p[2])+.095;''')
