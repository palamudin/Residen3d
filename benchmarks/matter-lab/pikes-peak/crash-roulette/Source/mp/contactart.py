# Reuse the unused axes in the 64-float loose-wheel tail. For an attached
# wheel these are a model-space point on the bed and the bed normal. The
# moving pose of a detached wheel always has precedence over a stale patch.
patch('   if(!lost&&!w.hubDamage&&!w.camberBias)continue;', '''   const mapped=!lost&&w.contact?.active;
   if(!mapped&&!lost&&!w.hubDamage&&!w.camberBias)continue;''')
patch('   corners[j+15]=w.bendAngle||0;', '''   corners[j+15]=w.bendAngle||0;
   if(mapped){
    if(w.patchLocal&&w.patchNormal&&w.load>0&&w.contact.type!=='air'){
     corners.set(w.patchLocal,j);corners.set(w.patchNormal,j+4);
     corners[j+8]=1
    }else{corners[j+8]=-1;b[172+i]=0}
   }''')
# Remote caster masks encode all unsupported corners. Use the same rule as
# the local car even when an older peer only reports wheel loads.
patch('contact+2*(rival.hubMask&15)', 'contact+2*rival.wheels.reduce((mask,w,i)=>w.lost||w.load<=0?mask|(1<<i):mask,rival.hubMask&15)')

def contactArt(html):
    j=html.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(html[j:])
    def sub(a,b):
        nonlocal w
        assert w.count(a)==1, ('contact art',a[:90],w.count(a))
        w=w.replace(a,b)
    sub('let missing=corner.p.w>.5;', '''let missing=corner.p.w>.5;
   let mapped=!missing&&abs(corner.y.x)>.5;''')
    # The extra relief look-up uses the nominal car track. Applying it
    # twice, or at the intact position on a bent arm, displaces the hub.
    sub('wheel.z+contact-.002','wheel.z+select(contact,0.,mapped)-.002')
    # The two moulds use different shoulder tessellations. Tie both
    # to the solver's outer three bands (38%, 46.4%, 50% of kit width)
    # without stretching the drainage channels or the bead.
    sub('if(radius<.239){rr=radius*bead;}', '''if(radius<.239){rr=radius*bead;}
     if(mapped&&radius>.239&&width>.074){
      let free=kit.x+.008;
      var skin=mix(.239*bead,free-.061,(radius-.239)/.063);
      if(radius>.302){skin=free-.061+.049*(radius-.302)/.039;}
      if(radius>.341){skin=free-.012+.0105*(radius-.341)/.0115;}
      if(radius>.3525){skin=free-.0015+.0015*(radius-.3525)/.0035;}
      rr=mix(rr,skin,smoothstep(.074,.095,width));
     }''')
    sub('spin.x-=area*belt*(.004+.009*load);','if(!mapped){spin.x-=area*belt*(.004+.009*load);}')
    sub('spin.x+=pressure*lift;', 'if(!mapped){spin.x+=pressure*lift;}')
    sub('n=vec3f(nd.x,normTilt.y,nd.y);','''n=vec3f(nd.x,normTilt.y,nd.y);
    if(mapped&&corner.y.x>.5&&part==0){
     // Apply the contact plane last. The rotating dent, shoulder, chain
     // links and sidewall meet the bed after both camber and steering.
     // A lifted tread stays lifted. Never pull it towards the surface.
     let up=corner.x.xyz;
     let h=dot(p-corner.p.xyz,up);
     p-=up*min(0.,h);
     n=mix(n,-up,(1.-smoothstep(-.004,.002,h))*smoothstep(.2,.82,-dot(n,up)));
    }''')
    sub('''let d=rot(uvcar-point,wheel.y);
   let gap=max(0.,.348+off.y+wheel.z-dot(dif,C.by.xyz)-.375);
   let touch=select((1.-smoothstep(.02,.29,gap))*smoothstep(.5,.88,C.by.y),0.,C.corners[i].p.w>.5);''','''let chart=C.corners[i];
   let mapped=chart.p.w<.5&&chart.y.x>.5;
   let d=rot(uvcar-select(point,chart.p.xz,mapped),wheel.y);
   let height=dot(dif,C.by.xyz);
   let bed=dot(vec3f(uvcar.x,height,uvcar.y)-chart.p.xyz,chart.x.xyz);
   let gap=select(max(0.,.348+off.y+wheel.z-height-tyreKit().x),abs(bed),mapped);
   let supported=chart.p.w<.5&&chart.y.x>=0.&&C.tyreLoad[i]>0.;
   let touch=select(0.,(1.-smoothstep(.012,.085,gap))*smoothstep(.5,.88,C.by.y)*smoothstep(0.,930.,C.tyreLoad[i]),supported);''')
    return html[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+html[j+n:]
s=contactArt(s)

# Camera mount and Lite mesh share the solver hub. Keep the full mesh in
# inspection whenever a wheel has an independently moving support point.
patch('''  eye=Vadd(eye,Vadd(Vmul(x,hubs[a]),Vadd(Vmul(y,hubs[a+1]),Vmul(f,hubs[a+2]))))''','''  const d=car.wheels[a/3].knuckle||[0,0,0];
  eye=Vadd(eye,Vadd(Vmul(x,hubs[a]+d[0]),Vadd(Vmul(y,hubs[a+1]+d[1]),Vmul(f,hubs[a+2]+d[2]))))''')
patch('const meshView=!inside&&!cam.rear&&(car.hubMask||external||',
      'const meshView=!inside&&!cam.rear&&(car.hubMask||external||car.wheels.some(w=>w.contact?.active)||')
patch('   const centre=Vadd(p,Vadd(Vmul(axis,wheel.x),Vadd(Vmul(f,wheel.z),Vmul(up,.35+wheel.compression))));','''   const h=car.structure.hubs,k=rear?9:3,d=wheel.knuckle||[0,0,0];
   const centre=Vadd(p,Vadd(Vmul(axis,wheel.x+wheel.set+h[k]+d[0]),Vadd(Vmul(f,wheel.z+h[k+2]+d[2]),Vmul(up,.348+wheel.compression+h[k+1]+d[1]))));''')
patch('     if(wheel.lost||(car.hubMask&(1<<i)))continue;', '     if(wheel.lost||(car.hubMask&(1<<i))||!(wheel.load>0)||wheel.contact?.type==="air")continue;')
patch('''     const foot=project(Vadd(p,Vadd(Vmul(axis,a),Vadd(Vmul(f,b),Vmul(up,wheel.compression)))));
     if(foot[5]<.15)continue;
     const radius=F*foot[2]*.35;''','''     const r=car.kit?.radius||.348,dy=.348+wheel.compression+(hubs?.[3*i+1]||0)+(wheel.knuckle?.[1]||0)-r;
     const pt=wheel.contact?.active&&wheel.patchLocal||[a,dy,b];
     const foot=project(Vadd(p,Vadd(Vmul(axis,pt[0]),Vadd(Vmul(f,pt[2]),Vmul(up,pt[1])))));
     if(foot[5]<.15)continue;
     const radius=F*foot[2]*r;''')
# The baked Lite mesh has a 350 mm tyre and 239 mm rim. Scale rubber
# separately from the rim so selecting a taller sidewall leaves the bore
# at the real rim radius. Bend the same rotating sector before the rack.
patch('    const ax=car.wheels[number-1],dx=a-ax.x,dy=b-.35,dz=c-ax.z;', '''    const ax=car.wheels[number-1],part=(v[i+9]-10)&7;
    let dx=a-ax.x,dy=b-.35,dz=c-ax.z;
    if(kit){
     const r=Math.sqrt(dy*dy+dz*dz);
     const bead=kit.rim*.0127/.239;
     const crown=kit.radius+((wheel.p||ax.contact?.active||!ax.load)?.008:0);
     const scale=part===0&&r>.239?(bead*.239+(r-.239)*(crown-.239*bead)/.111)/r:bead;
     dx*=kit.width/.2496;dy*=scale;dz*=scale;
     if(ax.hubDamage>.18&&(part<2||part===3)){
      const u=Math.cos(ax.bendAngle||0),t=Math.sin(ax.bendAngle||0),radius=r*scale;
      const dent=smooth(.18,.95,ax.hubDamage)*smooth(.119,.23,radius)*smooth(.72,.985,(u*dy+t*dz)/Math.max(.001,radius));
      const push=(.036+.022*smooth(.202,.32,radius))*dent,sign=ax.x<0?-1:1;
      dy-=u*push;dz-=t*push;dx-=sign*.021*dent*smooth(-.058,.126,dx*sign)
     }
    }''')
patch('function drawBody(car,cam,sun,view,F){','function drawBody(car,cam,sun,view,F,gravel){')
patch('drawBody(car,cam,sunDir,view,F)','drawBody(car,cam,sunDir,view,F,gravel)')
patch('   const d=w.knuckle||[0,0,0];\n   return [w.x,w.z,w.compression,Math.cos(w.angle),Math.sin(w.angle),','''   const d=w.knuckle||[0,0,0];
   return [w.x,w.z,w.compression+(cam.photo&&car.kit?fitment(gravel,coating.mode,car).radius-car.kit.radius:0),Math.cos(w.angle),Math.sin(w.angle),''')
patch('''  });
  for(let i=0,k=0,j=0;i<v.length;i+=10,k+=7,j++){
   if(cam.section''','''  });
  const kit=cam.photo?fitment(gravel,coating.mode,car):car.kit;
  for(let i=0,k=0,j=0;i<v.length;i+=10,k+=7,j++){
   if(cam.section''')
patch('''     ny=vn*wheel[10]-nx*wheel[11];nz=dn*wheel[5]-sn*wheel[6];nx=sn*wheel[5]+dn*wheel[6]''','''     ny=vn*wheel[10]-nx*wheel[11];nz=dn*wheel[5]-sn*wheel[6];nx=sn*wheel[5]+dn*wheel[6];
     if(part===0&&ax.load>0&&ax.contact?.active&&ax.contact.type!=="air"&&ax.patchLocal&&ax.patchNormal){
      const pt=ax.patchLocal,n=ax.patchNormal;
      const h=Math.min(0,(a-pt[0])*n[0]+(b-pt[1])*n[1]+(c-pt[2])*n[2]);
      a-=n[0]*h;b-=n[1]*h;c-=n[2]*h
     }''')

# At >120 Hz a frame can sit between two poses of a rolling, damaged
# wheel. Keep the rendered plane with the strut and skip interpolation
# across breaks. The solver mutates its vectors, so copy before stepping.
patch('''  for(let i=0;i<4;i++)for(const k of axes)prior[i][k]=source[i][k]??0;''','''  for(let i=0;i<4;i++){
   const w=source[i],a=prior[i];
   for(const k of axes)a[k]=w[k]??0;
   a.supported=w.contact?.active&&w.patchLocal&&w.patchNormal&&w.load>0;
   if(a.supported){
    a.point??=new Float64Array(3);a.normal??=new Float64Array(3);
    a.point.set(w.patchLocal);a.normal.set(w.patchNormal)
   }
  }''')
patch('''   out.wheels[i][k]=from+t*(k==='angle'?axangle(delta):delta)
  }
  return out''','''   out.wheels[i][k]=from+t*(k==='angle'?axangle(delta):delta)
  }
  for(let i=0;i<4;i++){
   const a=prior[i],w=source[i],v=out.wheels[i];
   if(!w.contact?.active)continue;
   if(w.lost||!w.patchLocal||!w.patchNormal||!(w.load>0)){
    v.patchLocal=v.patchNormal=null;v.load=0;continue
   }
   if(!a.supported){
    v.patchLocal=w.patchLocal;v.patchNormal=w.patchNormal;v.load=w.load;continue
   }
   const point=a.renderPoint??=new Float64Array(3),normal=a.renderNormal??=new Float64Array(3);
   for(let j=0;j<3;j++){
    point[j]=a.point[j]+t*(w.patchLocal[j]-a.point[j]);
    normal[j]=a.normal[j]+t*(w.patchNormal[j]-a.normal[j])
   }
   const mag=Math.hypot(normal[0],normal[1],normal[2]);
   if(mag<.001)normal.set(w.patchNormal);
   else for(let j=0;j<3;j++)normal[j]/=mag;
   v.patchLocal=point;v.patchNormal=normal
  }
  return out''')
