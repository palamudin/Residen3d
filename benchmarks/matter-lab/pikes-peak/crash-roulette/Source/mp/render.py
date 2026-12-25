"""Add WebGPU and Lite cars for peer poses. The solo path keeps its own sun map."""
import json

def apply(s):
    split='const shader='
    i=s.index(split)+len(split)
    w,n=json.JSONDecoder().raw_decode(s[i:])
    left=s[:i]
    start=s.index('\n',s.index('const worldWorkerSource=',i+n))
    mid=s[i+n:start]
    s=s[start:]
    def wg(before,after):
        nonlocal w
        assert w.count(before)==1,('renderer WGSL',before[:80],w.count(before))
        w=w.replace(before,after)
    def js(before,after):
        nonlocal s
        assert s.count(before)==1,('renderer JS',before[:80],s.count(before))
        s=s.replace(before,after)

    # Extend the common uniform block, so the sky, fog, road, rear camera,
    # cars and trees can all sample the same compact set of moving casters.
    wg('struct Constants {','''struct VehicleCaster { p:vec4f,x:vec4f,z:vec4f }
struct Constants {''')
    wg('wx:vec4f, spiral:array<vec4f,16>,','wx:vec4f, grid:vec4f, convoy:array<VehicleCaster,8>, spiral:array<vec4f,16>,')
    wg(' let dp=p-C.body.xyz;\n if(dot(dp,dp)<238.&&sky>.001){',''' if(C.grid.y>.5){
  if(sky>.001){
   let pixel=2./f32(textureDimensions(carDepth).x);
   for(var j=0;j<i32(C.grid.y);j++){
    let caster=C.convoy[j];
    let sep=p-caster.p.xyz;
    if(dot(sep,sep)>182.){continue;}
    let step=pixel*select(1.,2.,j>0);
    let sc=(C.sl*vec4f(sep+n*(step*(6.-3.2*nd)),0.)).xyz*vec3f(16.,16.,625.)+vec3f(0.,0.,.5);
    let cover=max(abs(sc.x),abs(sc.y));
    if(cover>.98||sc.z<=0.||sc.z>=1.){continue;}
    let tile=select(2.,1.,j>0);
    let width=vec2f(.25,1./3.);
    let st=width*(vec2f(caster.x.w,caster.z.w)+tile*(sc.xy*vec2f(.5,-.5)+.5));
    let rz=sc.z-step*(.36-.16*nd);
    var car=textureSampleCompareLevel(carDepth,shadSampler,st,rz);
    if(C.tune.x>.5&&count>1){
     let r=width*tile*step*1.17;
     let a=r*vec2f(1.,.33);let b=r*vec2f(.33,-1.);
     car=(2.*car+textureSampleCompareLevel(carDepth,shadSampler,st+a,rz)
              +textureSampleCompareLevel(carDepth,shadSampler,st-a,rz)
              +textureSampleCompareLevel(carDepth,shadSampler,st+b,rz)
              +textureSampleCompareLevel(carDepth,shadSampler,st-b,rz))/6.;
    }
    sky=min(sky,mix(car,1.,smoothstep(.89,.98,cover)));
   }
  }
  return direct*sky;
 }
 let dp=p-C.body.xyz;
 if(dot(dp,dp)<238.&&sky>.001){''')
    wg('  if(minerals){ao*=1.-facetOcclusion*(.37-.19*hardpan);}', '''  for(var j=1;j<i32(C.grid.y);j++){
   let a=C.convoy[j];let sep=p-a.p.xyz;
   if(dot(sep,sep)>12.){continue;}
   let offset=abs(vec2f(dot(sep,a.x.xyz),dot(sep,a.z.xyz)));
   let body=offset*vec2f(.83,.39);
   let pad=max(vec2f(.0),abs(offset-vec2f(.791,1.365))-vec2f(.122,.082));
   let occlusion=.83*exp(-1.73*dot(body,body));
   let wheels=.955*exp(-dot(pad,pad)*122.);
   ao*=(1.-occlusion*a.p.w)*(1.-wheels*a.p.w);
  }
  if(minerals){ao*=1.-facetOcclusion*(.37-.19*hardpan);}''')
    wg('let contact=(reliefAt(track).w-C.roadY[w-1])', '''let localBed=select(1.,1.-smoothstep(23.,34.,abs(track.y-C.grid.w)),C.grid.z>.5);
   let contact=localBed*(reliefAt(track).w-C.roadY[w-1])''')
    wg('if(island>0&&island<=4&&abs(C.hubs', 'if(C.grid.z<.5&&island>0&&island<=4&&abs(C.hubs')
    wg('return vec4f(carPaint(p,n,L,v.a.xyz,kind,flatVis),-code);','''let bodyLight=carPaint(p,n,L,v.a.xyz,kind,flatVis);
  if(C.grid.z>.5){return vec4f(fog(bodyLight,dist,ray),-code);}
  return vec4f(bodyLight,-code);''')
    # Keep the source paint mask independent of paint tint. Its blue channel
    # still carries the original deformation/damage coefficient.
    wg(' var paint=srgb*srgb*select(vec3f(1.),vec3f(.415,.244,.247),sunRed);',''' var paint=srgb*srgb*select(vec3f(1.),vec3f(.415,.244,.247),sunRed);
 var mica=vec3f(.114,.008,.005);
 if(sunRed&&C.grid.x>1.5){
  let finish=array<vec3f,7>(vec3f(.018,.127,.68),vec3f(.94,.382,.017),
     vec3f(.023,.48,.156),vec3f(.845,.86,.90),vec3f(.30,.039,.568),
     vec3f(.008,.526,.642),vec3f(.071,.077,.091));
  let enamel=finish[clamp(i32(C.grid.x)-2,0,6)];
  paint=enamel*srgb.r*srgb.r;
  mica=.21*enamel+.004;
 }''')
    wg('let pearl=vec3f(.114,.008,.005)*lobe','let pearl=mica*lobe')
    wg('if(srgb.x>1.){\n   // Original pane', 'if(srgb.x>1.&&C.grid.z<.5){\n   // Original pane')
    # Allocate separate deformation output only when a peer is actually hit.
    # Share the same immutable rest mesh and scratch buffers. Compute passes
    # execute sequentially, so a wheel cannot inherit another driver's pose.
    js('  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:{buffer:buffers[binding]}}))});\n  return enc=>{\n   const pass=enc.beginComputePass();', '''  const groups=new WeakMap();
  return (enc,owner=buffers)=>{
   let group=groups.get(owner);
   if(!group){
    group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:{buffer:owner[binding]}}))});
    groups.set(owner,group)
   }
   const pass=enc.beginComputePass();''')
    js('  panes(pass){\n   pass.setVertexBuffer(1,rest);','''  peerShape(enc,slot,cage){
   if(!cage?.version){
    if(slot.deform)this.forget(slot);
    slot.geometry=rest;
    return
   }
   if(!slot.deform){
    slot.deform=buffers.slice();
    slot.deform[1]=create(changes.byteLength,U.STORAGE);
    slot.deform[5]=create(base.byteLength,U.VERTEX|U.STORAGE)
   }
   slot.geometry=slot.deform[5];
   if(cage===slot.cage&&slot.version===cage.version)return;
   slot.cage=cage;slot.version=cage.version;
   changes.set(cage.delta);changes[cage.delta.length]=cage.roofSet||0;
   changes.set(cage.glass,cage.delta.length+1);
   device.queue.writeBuffer(slot.deform[1],0,changes);
   scatter(enc,slot.deform);reform(enc,slot.deform)
  },
  forget(slot){
   if(!slot.deform)return;
   slot.deform[1].destroy();slot.deform[5].destroy();
   slot.deform=slot.geometry=slot.cage=null;slot.version=0
  },
  rival(pass,slot,shadow=false){
   pass.setVertexBuffer(0,slot.geometry);
   const close=!shadow&&slot.detail;
   pass.setIndexBuffer(close?closeIndex:index,'uint32');
   if(slot.shell&&!close){
    // Skip the instrument binnacle, suspension and inner welds at distance.
    pass.drawIndexed(roadCount);
    pass.drawIndexed(indices.length-cabinCount,1,cabinCount);
    return 2
   }
   pass.drawIndexed(indices.length+(close?detailCount-roadCount:0));return 1
  },
  panes(pass){
   pass.setVertexBuffer(1,rest);''')
    js(' if(cam.drone)return {...droneRig(cam.drone,center),p,x,y,f,base,center};',''' if(cam.poseOnly)return {p,x,y,f,base,center};
 if(cam.drone)return {...droneRig(cam.drone,center),p,x,y,f,base,center};''')
    js('const frame=new Float32Array(180),uniformBytes=', 'const frame=new Float32Array(280),uniformBytes=')
    js('let shadowSide=small?1024:2048,carMap=', 'let packedGrid=false,shadowSide=small?1024:2048,carMap=')
    js(' function configure(g){\n  let changed=false;', ''' function configure(g,online){
  let changed=false;
  if(shadowSide!==g.shadow||online!==packedGrid){
   packedGrid=online;
   const tile=carSide(g.shadow);
   carMap.destroy();
   carMap=tex(tile*(online?2:1),tile*(online?1.5:1),'depth32float');
   bindings[28]=carMap.createView();lightWake.link();changed=true
  }''')
    js('''   shadowSide=g.shadow;shadow.destroy();carMap.destroy();
   carMap=tex(carSide(shadowSide),carSide(shadowSide),'depth32float');
   bindings[28]=carMap.createView();''','''   shadowSide=g.shadow;shadow.destroy();''')
    js('  let group,alternate;\n  const link=()=>{alternate=null;group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))})};','''  let group,alternate,subgroups;
  const link=()=>{alternate=subgroups=null;group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:bindings[binding]}))})};''')
    js('return {use(pass,stamp=-1){\n   if(stamp>=0){','''return {use(pass,stamp=-1,peer=null){
   if(peer){
    const uniform=rearPass?peer.reverse:peer.uniform;
    subgroups??=new WeakMap();
    let group=subgroups.get(uniform);
    if(!group){
     group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:binding===0?{buffer:uniform}:bindings[binding]}))});
     subgroups.set(uniform,group)
    }
    pass.setPipeline(pip);pass.setBindGroup(0,group);return
   }
   if(stamp>=0){''')
    js(' const vehicle=await createGpuBody(d,create);', ''' const vehicle=await createGpuBody(d,create);
 const peerSlots=[],peers=[],peerView={poseOnly:true};
 const peerFrame=frame.slice(),soloFrame=frame.subarray(0,184);
 function peerBlock(){
  const b=create(uniformBytes,U.UNIFORM);q.writeBuffer(b,frame.byteLength,spiral);return b
 }
 function cameraSees(c,center,r){
  const x=center[0]-c[32],y=center[1]-c[33],z=center[2]-c[34];
  const axis=i=>x*c[i]+y*c[i+1]+z*c[i+2],d=axis(36),v=c[39],u=v*c[43];
  return d>-r&&Math.abs(axis(40))<d*u+r*(1+u)&&Math.abs(axis(44))<d*v+r*(1+v)
 }
 function stageGrid(car,list,view,height){
  frame[180]=car.netId||0;frame[181]=0;frame[182]=0;frame[183]=car.s;
  peers.length=0;
  for(const a of peerSlots)if(a)a.live=false;
  if(packedGrid){
   frame[181]=1;
   frame.set([...view.p,1,...view.x,0,...view.f,0],184);
   for(const rival of list){
    if(!rival||rival===car||rival.netId===car.netId||peers.length===7)continue;
    const id=rival.netId|0;if(id<1||id>8||peerSlots[id]?.live)continue;
    const pose=rig(rival,peerView,false,0);
    const dist=Math.hypot(...Vsub(pose.center,view.eye));
    if(!(dist<660))continue;
    const visible=cameraSees(frame,pose.center,2.9);
    const mirror=view.inCar&&cameraSees(rearFrame,pose.center,2.9);
    if(!visible&&!mirror&&dist>26)continue;
    const a=peerSlots[id]??={uniform:peerBlock()};
    a.live=true;a.car=rival;a.pose=pose;a.id=id;a.main=visible;a.mirror=mirror;
    const s=peers.length+1;a.tile=s;
    a.col=s<5?2+(s-1)%2:s-5;a.row=s<5?(s-1)>>1:2;
    a.detail=visible&&.35*height/Math.max(.02,frame[39]*(dist-1.58))>154;
    a.shell=dist>25&&pose.y[1]>.62;
    a.shadow=dist<185;
    const contact=(1-smooth(.02,.57,Math.abs(rival.lift||0)))*smooth(.43,.86,pose.y[1]);
    frame.set([...pose.p,contact,...pose.x,a.col,...pose.f,a.row],184+s*12);
    if(!a.shadow)frame[185+s*12]=-65536;
    peers.push(a)
   }
   frame[181]=1+peers.length;
   if(view.inCar)rearFrame.set(frame.subarray(180),180)
  }
  for(const a of peerSlots)if(a&&!a.live){
   if(!packedGrid||++a.missed>140){vehicle.forget(a);a.car=null}
  }
 }
 function sendPeer(a,base,isMirror){
  const c=a.car,{p,x,y,f}=a.pose,b=peerFrame;
  b.set(base);
  b[59]=c.gear;b[63]=steeringRotation(c);
  b.set([c.x,Math.sin(c.yaw),Math.cos(c.yaw),...p,c.brake,...x,c.rpm,...y,c.damage,...f,+!!c.crashing],65);
  b.set([c.s,c.speed],108);b[111]=c.grit||0;
  b[180]=a.id;b[182]=a.tile;
  for(let i=0;i<4;i++){
   const w=c.wheels[i],j=i*4;
   b.set([w.angle,w.steer,w.compression,w.set],84+j);
   b[112+i]=w.road-(w.liftWX||0);
   b.set(c.structure.hubs.subarray(i*3,i*3+3),116+j);
   b[119+j]=w.spin??0;b[172+i]=Math.max(0,w.load??3250)
  }
  q.writeBuffer(isMirror?(a.reverse??=peerBlock()):a.uniform,0,b)
 }
''')
    js('  configure(g);\n  const treeDistance=', '''  const rivals=cam.opponents??globalThis.peakRivals??peersEmpty;
  configure(g,!!car.netId||rivals.length>0);
  const treeDistance=''')
    js(' const peerSlots=[],peers=[],peerView=', ' const peerSlots=[],peers=[],peersEmpty=[],peerView=')
    # Build both camera uniforms only after rear lens and focus are known.
    js('  q.writeBuffer(constants,0,frame);writeTracks();','  writeTracks();')
    js('   q.writeBuffer(rearConstants,0,rearFrame)\n  }\n  const damagedGlass=', '''  }
  stageGrid(car,rivals,rigCam,h);
  q.writeBuffer(constants,0,packedGrid?frame:soloFrame);
  if(rigCam.inCar){
   if(!packedGrid)rearFrame[181]=0;
   q.writeBuffer(rearConstants,0,rearFrame)
  }
  const damagedGlass=''')
    js("  vehicle.update(timing?.compute(enc,'deform')||enc,car.structure);", """  vehicle.update(timing?.compute(enc,'deform')||enc,car.structure);
  for(const a of peers){
   a.missed=0;
   sendPeer(a,frame,false);if(a.mirror)sendPeer(a,rearFrame,true);
   vehicle.peerShape(enc,a,a.car.structure)
  }""")
    js("   fine.use(pass);pass.setIndexBuffer(fineIndex,'uint32');", """   for(const peer of peers){
    if(rearPass?!peer.mirror:!peer.main)continue;
    scene.use(pass,-1,peer);
    drawCount+=vehicle.rival(pass,peer)
   }
   fine.use(pass);pass.setIndexBuffer(fineIndex,'uint32');""")
    js('  vehicle.draw(pass,cam.section);drawCount++;pass.end();','''  const side=carSide(shadowSide);
  if(packedGrid)pass.setViewport(0,0,side,side,0,1);
  vehicle.draw(pass,cam.section);drawCount++;
  for(const a of peers){
   if(!a.shadow)continue;
   pass.setViewport(a.col*side/2,a.row*side/2,side/2,side/2,0,1);
   castCar.use(pass,-1,a);
   drawCount+=vehicle.rival(pass,a,true)
  }
  pass.end();''')
    # Keep Lite vehicles in the depth-sorted roadside list so trees and
    # barriers between the camera and a peer still cover it.
    js('  items.sort((a,b)=>b[0][5]-a[0][5]);','''  for(const other of cam.opponents??globalThis.peakRivals??[]){
   if(!other||other===car||other.netId===car.netId)continue;
   const pose=rig(other,{poseOnly:true},gravel,time);
   const q=project(Vadd(pose.p,Vmul(pose.y,.75))),s=q[2]*F;
   if(q[5]<.35||q[5]>405||q[0]<-3*s||q[0]>W+3*s||q[1]<-3*s||q[1]>H+3*s)continue;
   items.push([q,s,88,{other,pose}])
  }
  items.sort((a,b)=>b[0][5]-a[0][5]);''')
    js('   const tilted=q2&&type!==7;', '''   if(type===88){
    const {other,pose}=side;
    const delta=Vsub(eye,pose.p),a=Math.atan2(dot3(delta,pose.x),-dot3(delta,pose.f));
    const deg=Math.abs(a)*180/PI;let idx=0;
    for(let j=1;j<=12;j++)if(Math.abs(angles[j]-deg)<Math.abs(angles[idx]-deg))idx=j;
    if(a<0&&sprites.height>=3072)idx+=16;
    const foot=project(pose.base);
    ctx.save();ctx.globalAlpha=lim(1-z*.0018,.45,1);
    ctx.save();ctx.translate(foot[0],foot[1]);ctx.scale(h*(1.5+1.22*Math.abs(Math.sin(a))),h);
    const shade=ctx.createRadialGradient(0,0,.06,0,0,1);
    shade.addColorStop(0,'rgba(7,8,10,.89)');shade.addColorStop(1,'rgba(7,8,10,0)');
    ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
    ctx.translate(x,y);ctx.rotate(Math.atan2(dot3(pose.y,right),dot3(pose.y,top)));ctx.scale(h,h);
    ctx.filter=['none','none','hue-rotate(217deg)','hue-rotate(40deg)','hue-rotate(133deg)','saturate(0) brightness(1.85)','hue-rotate(280deg)','hue-rotate(181deg)','saturate(0) brightness(.64)'][other.netId]||'none';
    ctx.drawImage(sprites,idx%4*512,(idx>>2)*384,512,384,-3.2,-2.4,6.4,4.8);
    ctx.restore();
    if(other.brake>.03&&deg<54){
     ctx.save();ctx.fillStyle='#ff3725';
     for(const t of [-1,1]){
      const l=project(Vadd(pose.p,Vadd(Vmul(pose.x,.55*t),Vadd(Vmul(pose.y,.91),Vmul(pose.f,-2.25)))));
      if(l[5]>.14)ctx.fillRect(l[0]-.2*h,l[1]-.045*h,.4*h,.09*h)
     }
     ctx.restore()
    }
    continue
   }
   const tilted=q2&&type!==7;''')
    return left+json.dumps(w,ensure_ascii=False)+mid+s

def applyWake(s):
    # Feed the same volume once per physics step. Keep a separate distance
    # accumulator and random state for each vehicle, never send particles.
    a=s.index('class Spray{')
    b=s.index('// World-space horizon cache.',a)
    src=s[a:b]
    assert 'this.stride=new Float32Array(16);' in src and 'this.flow=t;' in src
    src=src.replace('this.stride=new Float32Array(16);','''this.stride=new Float32Array(9*16);
  this.seeds=new Uint32Array(9);this.peerRates=new Float32Array(9);''')
    src=src.replace('this.stride.fill(0);','this.stride.fill(0);this.seeds.fill(0);')
    head=src.index('  const co=Math.cos(car.yaw),si=')
    end=src.index('  this.verge?.tick(car,this);',head)
    emit=src[head:end].replace('  this.flow=t;\n','')
    emit=emit.replace('const w=car.wheels[i];if(w.load<1)continue;', 'let w=car.wheels[i];if(w.load<1)continue;')
    emit=emit.replace('    const edge=smooth(3.98,4.64,Math.abs(sx));','''    if(id){
     // The receiver has wheel rate, strut load and heading. Estimate scrub
     // from those samples, without applying any forces or editing the tyre.
     const bed=roadSurface(ss,sx,gravel),sn=Math.sin(w.steer),cs=Math.cos(w.steer);
     const forward=car.longSpeed-car.yawRate*w.x,side=car.vLat+car.yawRate*w.z;
     const slide=side*cs-forward*sn,skid=forward*cs+side*sn-.35*w.spin;
     const slip=Math.hypot(slide,skid);
     w={...w,sideSpeed:slide,grit:bed.grit,fines:bed.fines,scrub:slip,
        watts:w.load*slip*smooth(.22,2.3,slip),sweep:lim(coating.sample(ss,sx,gravel))}
    }
    const edge=smooth(3.98,4.64,Math.abs(sx));''')
    emit=emit.replace('const slot=4*i+kind;','const slot=16*id+4*i+kind;')
    emit=emit.replace('dt/period*(stone?', 'dt/period*rate*(stone?')
    emit=emit.replace('this.release(p,vel,kind,dose,lift,i);','this.release(p,vel,kind,dose*gain,lift,i);')
    src=src[:head]+'''  this.flow=t;
  const party=globalThis.peakRivals;
  if(party?.length){
   const seed=this.seed;
   let total=0;
   this.peerRates.fill(0);
   for(const peer of party){
    if(!peer.grounded||peer.wrecked||peer.crashing||Math.abs(peer.speed)<.65)continue;
    const range=Math.hypot(peer.s-car.s,peer.x-car.x);
    const weight=1-smooth(14,62,range);
    this.peerRates[peer.netId]=weight;total+=weight
   }
   // Limit the entire field to 0.7 extra cars' worth of source points.
   // Each camera retains its own spray profile and its existing voxel grid.
   for(const peer of party){
    const id=peer.netId,weight=this.peerRates[id];
    if(!weight)continue;
    const lane=road(peer.s),heading=lane.heading+peer.course+(peer.speed<0?PI:0);
    this.seed=this.seeds[id]||(id*23713+218);
    const rate=.7*weight/Math.max(1,total);
    this.wheelSources(peer,gravel,dt,Math.abs(peer.speed),lane,Math.sin(heading),-Math.cos(heading),id,rate,weight*Math.min(1.8,1/Math.sqrt(rate)));
    this.seeds[id]=this.seed
   }
   this.seed=seed
  }
  this.wheelSources(car,gravel,dt,speed,r,dx,dz,0,1,1);
'''+src[end:]
    assert 'const slot=16*id' in emit and 'sweep:lim(coating.sample' in emit and 'dt/period*rate' in emit and 'this.flow=t;' not in emit
    src=src.replace(' pack(includeAir=true,t=1){',' wheelSources(car,gravel,dt,speed,r,dx,dz,id,rate,gain){\n'+emit+' }\n pack(includeAir=true,t=1){')
    return s[:a]+src+s[b:]
