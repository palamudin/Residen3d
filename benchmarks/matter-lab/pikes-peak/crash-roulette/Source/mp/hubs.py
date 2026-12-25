patch('  class Car {',use('hubs.js')+'  class Car {')
patch('this.dents=[0,0,0,0];','this.hubMask=0;this.hubDirty=false;this.dents=[0,0,0,0];')
patch('pressure:225, load:3250, grip:1,','''lost:false, hubDamage:0, shaft:1, toeBias:0, camberBias:0, knuckle:[0,0,0],
        pressure:225, load:3250, grip:1,''')
patch('      // Interpolate between the four crush zones.', '''      strikeHubs(this,point,energy,normal);
      // Interpolate between the four crush zones.''')
patch('w.steer=w.set+(w.z>0?atan(2.73/(radius-w.x)):0);','w.steer=w.lost?w.steer:w.set+w.toeBias+(w.z>0?atan(2.73/(radius-w.x))*(1-.69*smooth(.23,.98,w.hubDamage)):0);')
patch('w.grip=p.grip*(.7+.3*w.pressure/kit.kPa);','w.grip=w.lost?0:p.grip*(.7+.3*w.pressure/kit.kPa)*(1-.72*abs(w.camberBias));')
patch('this.hull=c.structure.version?contactShell(c.structure.delta):footprint;', 'this.hull=fittedShell(c);')
for p in ['this','c']:
 patch('if('+p+'.structure.dirty){'+p+'.structure.flush();b.hull=contactShell('+p+'.structure.delta)}',
       'if('+p+'.structure.dirty||'+p+'.hubDirty){if('+p+'.structure.dirty)'+p+'.structure.flush();b.hull=fittedShell('+p+');'+p+'.hubDirty=false}')
patch('const w=c.wheels[i],r=this.arms[i];','''const w=c.wheels[i],r=this.arms[i];
        if(w.lost)continue;''')
patch('const w=c.wheels[i],front=i<2,r=this.arms[i];','''const w=c.wheels[i],front=i<2,r=this.arms[i];
        if(w.lost)continue;''')
patch('right[j]*w.x+f[j]*w.z-up[j]*(baseY+c.ride)','right[j]*(w.x+w.knuckle[0])+f[j]*(w.z+w.knuckle[2])-up[j]*(baseY+c.ride-w.knuckle[1])')
patch('twist=w.compression-c.wheels[i^1].compression;', 'twist=c.wheels[i^1].lost?0:w.compression-c.wheels[i^1].compression;')
patch('const drive=pullN*(front?.20:.30)*','const drive=pullN*(front?.20:.30)*w.shaft*')
patch('+c.engineN*.5*(front?c.dragFront:1-c.dragFront);','+c.engineN*.5*(front?c.dragFront:1-c.dragFront)*w.shaft;')
patch('car.wheels.forEach((a,i)=>{a.set=wheels[i].set;a.pressure=wheels[i].pressure});', '''car.wheels.forEach((a,i)=>{
     const w=wheels[i];
     for(const k of ['set','pressure','heldLoss','lost','hubDamage','shaft','toeBias','camberBias','knuckle','bendForce','bendAngle'])a[k]=w[k];
     if(a.lost){car.hubMask|=1<<i;a.load=0}
   });''')
# 24 significant float bits hold 3 delay bits, 7 setup bits, 4 wheels,
# and 10 panel flags. No change to pose packet size or road messages.
patch('(p.pad||0)+8*setup(c)', '(p.pad||0)+8*setup(c)+1024*(c.hubMask&15)+16384*(c.partMask&1023)')
patch('pad:pad&7,fit:pad>>>3,wheels:[]','pad:pad&7,fit:(pad>>>3)&127,hubMask:(pad>>>10)&15,partMask:(pad>>>14)&1023,wheels:[]')
patch(' return {frame,read,fields,wheel,size,setup,select,fall}', ''' function damage(c,v){
  c.partMask=v.partMask;
  if(c.hubMask===v.hubMask)return;
  c.hubMask=v.hubMask;
  for(let i=0;i<4;i++){
   const w=c.wheels[i];
   w.lost=!!(c.hubMask&(1<<i));
   if(w.lost){w.hubDamage=1;w.shaft=w.load=0}
  }
  if(c.rigid)c.rigid.hull=c.constructor.fittedShell(c)
 }
 return {frame,read,fields,wheel,size,setup,select,fall,damage}''')
patch('Car.shell=contactShell;', 'Car.shell=contactShell;Car.fittedShell=fittedShell;')
patch('c.rigid.hull=Car.shell(c.structure.delta)', 'c.rigid.hull=Car.fittedShell(c)')
patch('for(const k of peakWire.fields)c[k]=b[k];', 'for(const k of peakWire.fields)c[k]=b[k];peakWire.damage(c,b);')
patch('for(const k of peakWire.fields)c[k]=v[k];', 'for(const k of peakWire.fields)c[k]=v[k];peakWire.damage(c,v);')
patch('const hard=v.off||car.off||','const hard=car.hubMask!==v.hubMask||car.partMask!==v.partMask||v.off||car.off||')
patch('c.off=t<.5?a.off:b.off;', 'c.off=t<.5?a.off:b.off;peakWire.damage(c,t<.5?a:b);')
