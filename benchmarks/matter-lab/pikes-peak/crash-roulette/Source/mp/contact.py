patch('  class Body{',use('contact.js')+'\n  class Body{')
patch('const station=this.s+w.z*co-w.x*si,x=this.x+w.x*co+w.z*si;', '''const map=this.rigid&&w.contact?.active&&!w.lost?w.contact:null;
        const station=map?map.s:this.s+w.z*co-w.x*si,x=map?map.across:this.x+w.x*co+w.z*si;''')
patch('depth+=p.cut;grip+=w.grip;', 'depth+=p.cut;grip+=w.grip*traction(w);')
patch('this.frontGrip=(a.grip+b.grip)*.5;', 'this.frontGrip=(a.grip*traction(a)+b.grip*traction(b))*.5;')
patch('this.rearGrip=(c.grip+d.grip)*.5;', 'this.rearGrip=(c.grip*traction(c)+d.grip*traction(d))*.5;')
patch('''        if(w.lost)continue;
        for(let j=0;j<3;j++)r[j]=right[j]*''','''        if(w.lost){openPatch(w,cornerMap(w),true);continue}
        if(c.damage>0||bent(c,w,i)){readPatch(c,this,w,i,g,tires,dt);continue}
        if(w.contact){w.contact=null;w.patchLocal=w.patchNormal=null}
        for(let j=0;j<3;j++)r[j]=right[j]*''')
patch('const setup=axles[i>>1],twist=c.wheels[i^1].lost?0:', '''const map=w.contact,other=c.wheels[i^1],setup=axles[i>>1];
        const twist=other.lost||other.contact?.reach===false?0:''')
patch('''        const load=w.travel<-.08/tires.damp?0:cap(force,0,20000);
        w.load=load;
        if(!load){''','''        const load=map?(map.reach?cap(force*(1-.40*w.hubDamage**2),0,20000):0):w.travel<-.08/tires.damp?0:cap(force,0,20000);
        w.load=load;
        if(!load){
          if(map)openPatch(w,map);''')
patch('const angle=heading+w.steer,cs=cos(angle),sn=sin(angle);', 'const angle=map?map.heading:heading+w.steer,cs=cos(angle),sn=sin(angle);')
patch('const available=lookup(tires.grip,load/250)*w.grip;', 'const available=lookup(tires.grip,load/250)*w.grip*traction(w);')
patch('''        const support=grad?load/Math.hypot(1,...grad):load;''','''        // A folded tyre may hold weight and drag. It cannot convert
        // throttle, steering input or brake torque into road force.
        const scraping=map&&!map.grip;
        if(scraping){
          const drag=min(mass/(dt*7),load*(map.type==='rim'?.32:.5)*w.grip/max(.45,Math.hypot(along,side)));
          fl=-drag*along;fs=-drag*side;w.kappa=0
        }
        const support=grad?load/Math.hypot(1,...grad):load;''')
patch('const spin=locked?0:(along+max(abs(along),min(4,abs(drive)/800))*w.kappa)/tires.radius;', '''const effective=map?map.radius:tires.radius;
        const spin=locked?0:scraping?w.spin*exp(-dt*9):(along+max(abs(along),min(4,abs(drive)/800))*w.kappa)/effective;''')
patch('const skidSpeed=along-tires.radius*spin;', 'const skidSpeed=along-effective*spin;')
patch('''      this.sampleRoad(g);
    }
    dent(point''','''      this.patchGravel=g;
      finishPatches(this,b,g);
      this.sampleRoad(g);
    }
    dent(point''')
patch('b.hull=fittedShell(c);c.hubDirty=false}', '''b.hull=fittedShell(c);c.hubDirty=false}
    finishPatches(c,b,!!c.patchGravel)''')
patch('if(!c.hubMask&&!c.wheels.some(w=>w.hubDamage))return hull;', 'if(!c.hubMask&&!c.wheels.some((w,i)=>bent(c,w,i)))return hull;')
patch('else if(w.hubDamage)out[at]=hull[at].map((v,j)=>v+w.knuckle[j])','''else if(bent(c,w,i)){
        const k=3*i,h=c.structure.hubs;
        // Post and rollover probes follow the displaced upright. Use
        // absolute mount coordinates to avoid counting a rail fold twice.
        out[at]=[w.x+w.set+h[k]+w.knuckle[0]+sign(w.x)*.079,
          -.475+h[k+1]+w.knuckle[1],w.z+h[k+2]+w.knuckle[2]]
      }''')
# Comparing pristine geometry must not project an undamaged wheel
# onto the previous collapsed suspension's contact plane.
patch('({...a,set:0,lost:false,knuckle:[0,0,0]', '({...a,contact:null,patchLocal:null,patchNormal:null,set:0,lost:false,knuckle:[0,0,0]')
patch('''   }else if(test==='roll'||test==='tree'){''','''   }else if(test==='contact'){
    // Repeatable test of a chained, bent corner during rebound. Use
    // the normal damage model and advance the solver before inspection.
    demo(false,true);car.reset(1568,1);
    car.tyreChoice=car.suspensionChoice=-1;
    changeLayer(5,false);car.settle(false);startDrive();
    const w=car.wheels[1];
    car.hitKind='rock';car.dent([w.x,-.28,w.z],37500,[-1,0,0]);
    car.step(dt,{},road,false);elapsed+=dt;sceneTime=elapsed
   }else if(test==='roll'||test==='tree'){''')
patch("   else if(test==='tear'){inspection.orbit=", """   else if(test==='contact'){inspection.orbit=2.15;inspection.raise=.115;inspection.zoom=.92}
   else if(test==='tear'){inspection.orbit=""")
patch('<div id="deformationInfo"></div>', '<div id="deformationInfo"></div><div id="looseCorners"></div>')
patch('#deformationInfo{font-size:16px;font-variant-numeric:tabular-nums}', '''#deformationInfo{font-size:16px;font-variant-numeric:tabular-nums}
#looseCorners:not(:empty){margin-top:8px;display:inline-block;padding:5px 9px;background:#0a141edf;color:#f3e7d3;border-left:3px solid var(--fire);font-variant-numeric:tabular-nums;font-size:14px}''')
patch("""   label('deformationInfo',state?'Original geometry':cage.version?""","""   const loose=[];
   if(!state)car.wheels.forEach((w,i)=>{
    const p=w.contact;
    if(!p?.active)return;
    const corner=['FL','FR','RL','RR'][i];
    if(w.lost)loose.push(corner+' detached');
    else if(p.type==='air')loose.push(corner+(p.gap>=.001?' air · '+Math.round(1000*p.gap)+' mm gap':' unloaded'));
    else if(p.type!=='tread')loose.push(corner+' '+p.type+' · '+Math.round(p.grip*100)+'% contact')
   });
   label('looseCorners',loose.join('   /   '));
   label('deformationInfo',state?'Original geometry':cage.version?""")
