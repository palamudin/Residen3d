# Keep the ordinary driving packets at 184 / 280 floats. A separate tail
# is touched only for broken corners and the first frame after a repair.
patch('material=3;\n  pin(hub(48,', 'material=3.25;\n  pin(hub(48,')
patch('uniformBytes=frame.byteLength+spiral.byteLength;', 'hubOffset=frame.byteLength+spiral.byteLength,uniformBytes=hubOffset+256;')
patch('[...pose.p,contact,...pose.x,a.col,...pose.f,a.row]', '[...pose.p,contact+2*(rival.hubMask&15),...pose.x,a.col,...pose.f,a.row]')
patch(' function peerBlock(){',''' const corners=new Float32Array(64),altered=new WeakSet();
 function uploadCorners(c,b,dest,mirror){
  let touched=false;
  for(let i=0;i<4;i++){
   const w=c.wheels[i],lost=w.lost||((c.hubMask||0)&(1<<i));
   if(!lost&&!w.hubDamage&&!w.camberBias)continue;
   if(!touched){corners.fill(0);touched=true}
   const j=i*16,k=116+i*4;
   for(let n=0;n<3;n++)b[k+n]+=w.knuckle?.[n]||0;
   corners[j+7]=w.camberBias||0;
   corners[j+11]=w.hubDamage||0;
   corners[j+15]=w.bendAngle||0;
   if(!lost)continue;
   b[k+3]=b[172+i]=0;
   const pose=typeof looseWheelPose==='function'&&looseWheelPose(c,i);
   corners[j+3]=pose?1:2;
   if(pose){
    corners.set(pose.center,j);corners.set(pose.right,j+4);
    corners.set(pose.up,j+8);corners.set(pose.forward,j+12)
   }
  }
  if(touched){
   altered.add(dest);q.writeBuffer(dest,hubOffset,corners);
   if(mirror){altered.add(mirror);q.writeBuffer(mirror,hubOffset,corners)}
  }else if(altered.has(dest)||mirror&&altered.has(mirror)){
   corners.fill(0);
   if(altered.delete(dest))q.writeBuffer(dest,hubOffset,corners);
   if(mirror&&altered.delete(mirror))q.writeBuffer(mirror,hubOffset,corners)
  }
 }
 function peerBlock(){''')
patch('  q.writeBuffer(isMirror?(a.reverse??=peerBlock()):a.uniform,0,b)','''  const dest=isMirror?(a.reverse??=peerBlock()):a.uniform;
  uploadCorners(c,b,dest);
  q.writeBuffer(dest,0,b)''')
patch('  let rearEye,rearVP;','''  uploadCorners(car,frame,constants,rigCam.inCar?rearConstants:null);
  let rearEye,rearVP;''')
def damagedRims(html):
    j=html.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(html[j:])
    def sub(a,b):
        nonlocal w
        assert w.count(a)==1, ('wheel',a[:70],w.count(a))
        w=w.replace(a,b)
    sub('struct Constants {','struct CornerPose { p:vec4f,x:vec4f,y:vec4f,z:vec4f }\nstruct Constants {')
    sub('spiral:array<vec4f,16>,','spiral:array<vec4f,16>, corners:array<CornerPose,4>,')
    sub('   let wheel=C.wheels[w-1];','''   let wheel=C.wheels[w-1];
   let corner=C.corners[w-1];
   let missing=corner.p.w>.5;
   let rim=part<2||(part==3&&fract(i.a.w)>.2);
   let detached=missing&&rim;
   let camber=corner.x.w;
   if(detached&&corner.p.w>1.5){
    // Collapsed triangles leave no fragments in either colour or depth.
    return V(vec4f(0.,0.,-1.,1.),C.body.xyz,i.n,a);
   }''')
    sub('let motion=C.hubs[w-1].xyz+vec3f(wheel.w,wheel.z+contact-.002,0.);','''let motion=C.hubs[w-1].xyz+vec3f(wheel.w,wheel.z+contact-.002,0.)+
      select(vec3f(0.),vec3f(-.035*side,-.096,.034*side),missing);''')
    sub('let tie=rot(p.xz,-wheel.y*weight);','''let pcam=rot(p.xy,-camber*weight);
    let ncam=rot(n.xy,-camber*weight);
    let tie=rot(vec2f(pcam.x,p.z),-wheel.y*weight);''')
    sub('let flex=rot(n.xz,-wheel.y*weight);','let flex=rot(vec2f(ncam.x,n.z),-wheel.y*weight);')
    sub('vec3f(tie.x,p.y,tie.y)','vec3f(tie.x,pcam.y,tie.y)')
    sub('vec3f(flex.x,n.y,flex.y)','vec3f(flex.x,ncam.y,flex.y)')
    sub('let roll=select(0.,wheel.x,part<4);','''let roll=select(0.,wheel.x,part<4&&!missing);''')
    sub('let steering=rot(vec2f(p.x,spin.y),-wheel.y);','''// Crush one sector of the flange in wheel rest coordinates. The
    // dent travels with the tyre through rotation and separation.
    if(rim&&corner.y.w>.18){
     let sector=vec2f(cos(corner.z.w),sin(corner.z.w));
     let dir=rot(sector,roll);
     let r=length(spin);
     let rimLoad=smoothstep(.18,.95,corner.y.w)*smoothstep(.119,.23,r);
     let bruise=rimLoad*smoothstep(.72,.985,dot(dir,spin)/max(.001,r));
     spin-=dir*(.036+.022*smoothstep(.202,.32,r))*bruise;
     p.x-=side*.021*bruise*smoothstep(-.058,.126,p.x*side);
     ns=mix(ns,dir,.45*bruise*abs(dot(ns,dir)));
    }
    if(detached){
     let pose=mat3x3f(corner.x.xyz,corner.y.xyz,corner.z.xyz);
     let world=corner.p.xyz+pose*vec3f(p.x,spin);
     return V(worldClip(world),world,pose*vec3f(n.x,ns),a);
    }
    let tilt=rot(vec2f(p.x,spin.x),-camber);
    let normTilt=rot(vec2f(n.x,ns.x),-camber);
    let steering=rot(vec2f(tilt.x,spin.y),-wheel.y);''')
    sub('vec3f(steering.x,spin.x,steering.y)','vec3f(steering.x,tilt.y,steering.y)')
    sub('let nd=rot(vec2f(n.x,ns.y),-wheel.y);','let nd=rot(vec2f(normTilt.x,ns.y),-wheel.y);')
    sub('n=vec3f(nd.x,ns.x,nd.y);','n=vec3f(nd.x,normTilt.y,nd.y);')
    sub('let touch=(1.-smoothstep(.02,.29,gap))*smoothstep(.5,.88,C.by.y);','let touch=select((1.-smoothstep(.02,.29,gap))*smoothstep(.5,.88,C.by.y),0.,C.corners[i].p.w>.5);')
    sub('let offset=abs(vec2f(dot(sep,a.x.xyz),dot(sep,a.z.xyz)));','''let relative=vec2f(dot(sep,a.x.xyz),dot(sep,a.z.xyz));
   let offset=abs(relative);
   let cornerId=select(0u,1u,relative.x>0.)+select(0u,2u,relative.y<0.);
   let mask=u32(a.p.w*.5);
   let down=a.p.w-2.*f32(mask);''')
    sub('ao*=(1.-occlusion*a.p.w)*(1.-wheels*a.p.w);','ao*=(1.-occlusion*down)*(1.-select(wheels,0.,(mask&(1u<<cornerId))!=0u)*down);')
    sub('let axle=C.bx.xyz*cos(rack.y)-C.bz.xyz*sin(rack.y);','''let lean=C.corners[id].x.w;
  let axle=(C.bx.xyz*cos(rack.y)-C.bz.xyz*sin(rack.y))*cos(lean)-C.by.xyz*sin(lean);''')
    return html[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+html[j+n:]
s=damagedRims(s)
# Keep the software renderer and photo lens attached to the same bent hub.
patch('  const target=Vadd(p,Vadd(Vmul(x,w.x+w.set+hubs[k]+sign*.089),Vadd(Vmul(y,.348+w.compression+hubs[k+1]),Vmul(f,w.z+hubs[k+2]))));','''  const mount=w.knuckle||[0,0,0];
  const target=Vadd(p,Vadd(Vmul(x,w.x+w.set+hubs[k]+mount[0]+sign*.089),Vadd(Vmul(y,.348+w.compression+hubs[k+1]+mount[1]),Vmul(f,w.z+hubs[k+2]+mount[2]))));''')
patch('const meshView=!inside&&!cam.rear&&(external||','const meshView=!inside&&!cam.rear&&(car.hubMask||external||')
patch('  const wheels=car.wheels.map((w,j)=>[w.x,w.z,w.compression,Math.cos(w.angle),Math.sin(w.angle),\n    Math.cos(w.steer),Math.sin(w.steer),(w.set||0)+(hubs?.[3*j]||0),(hubs?.[3*j+1]||0)-.002,hubs?.[3*j+2]||0]);','''  const wheels=car.wheels.map((w,j)=>{
   if(w.lost||(car.hubMask&(1<<j))){
    const m=typeof looseWheelPose==='function'&&looseWheelPose(car,j);
    return m?{p:local(Vsub(m.center,p)),x:local(m.right),y:local(m.up),z:local(m.forward)}:null
   }
   const d=w.knuckle||[0,0,0];
   return [w.x,w.z,w.compression,Math.cos(w.angle),Math.sin(w.angle),
    Math.cos(w.steer),Math.sin(w.steer),(w.set||0)+(hubs?.[3*j]||0)+d[0],(hubs?.[3*j+1]||0)-.002+d[1],
    (hubs?.[3*j+2]||0)+d[2],Math.cos(w.camberBias||0),Math.sin(w.camberBias||0)]
  });''')
i=s.index('    const dx=a-wheel[0],dy=b-.35,dz=c-wheel[1];')
j=s.index('   }\n   const z=tz+',i)
s=s[:i]+'''    if(!wheel){clip[k+6]=32;continue}
    const ax=car.wheels[number-1],dx=a-ax.x,dy=b-.35,dz=c-ax.z;
    if(wheel.p){
     const {p,x,y,z}=wheel;
     a=p[0]+x[0]*dx+y[0]*dy+z[0]*dz;
     b=p[1]+x[1]*dx+y[1]*dy+z[1]*dz;
     c=p[2]+x[2]*dx+y[2]*dy+z[2]*dz;
     const A=nx,B=ny;
     nx=x[0]*A+y[0]*B+z[0]*nz;ny=x[1]*A+y[1]*B+z[1]*nz;nz=x[2]*A+y[2]*B+z[2]*nz
    }else{
     const d=dy*wheel[4]+dz*wheel[3],dn=ny*wheel[4]+nz*wheel[3];
     const vert=dy*wheel[3]-dz*wheel[4],vn=ny*wheel[3]-nz*wheel[4];
     const side=dx*wheel[10]+vert*wheel[11],sn=nx*wheel[10]+vn*wheel[11];
     a=wheel[0]+side*wheel[5]+d*wheel[6]+wheel[7];
     b=wheel[2]+.35+vert*wheel[10]-dx*wheel[11]+wheel[8];
     c=wheel[1]+d*wheel[5]-side*wheel[6]+wheel[9];
     ny=vn*wheel[10]-nx*wheel[11];nz=dn*wheel[5]-sn*wheel[6];nx=sn*wheel[5]+dn*wheel[6]
    }
'''+s[j:]
patch('     const a=wheel.x+(wheel.set||0)+(hubs?.[3*i]||0),b=wheel.z+(hubs?.[3*i+2]||0);','''     if(wheel.lost||(car.hubMask&(1<<i)))continue;
     const a=wheel.x+(wheel.set||0)+(hubs?.[3*i]||0)+(wheel.knuckle?.[0]||0),
           b=wheel.z+(hubs?.[3*i+2]||0)+(wheel.knuckle?.[2]||0);''')
patch('  }else if(cam.mode===5||cam.mode===6){\n   // The inspection camera','  }else if((cam.mode===5||cam.mode===6)&&!car.wheels[cam.mode===5?1:3].lost){\n   // The inspection camera')
patch('  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear){\n   const toEye=', '  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear&&!car.hubMask){\n   const toEye=')
