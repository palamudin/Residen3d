patch('function makeMotionView(car){',use('parts.js')+'\nfunction makeMotionView(car){')
patch('this.hubMask=0;this.hubDirty=false;', '''this.hubMask=0;this.hubDirty=false;this.partMask=0;this.seams=this.fragments=this.breakDir=null;''')
patch('strikeHubs(this,point,energy,normal);', 'strikeHubs(this,point,energy,normal);loadSeams(this,point,energy,normal);')
patch('if(this.wrecked){road.stepObstacles?.(dt);return}', 'if(this.wrecked){road.stepObstacles?.(dt);if(this.fragments)pieceStep(this,dt,road);return}')
patch('      this.sampleRoad(g);\n    }\n    dent(','''      if(this.partMask||this.hubMask)pieceStep(this,dt,road);
      this.sampleRoad(g);
    }
    dent(''')
patch('const x=car.x,damage=car.damage,structure=car.structure,', 'const {partMask,seams,fragments}=car;const x=car.x,damage=car.damage,structure=car.structure,')
patch('car.x=x;car.damage=damage;car.dents=dents;', 'Object.assign(car,{partMask,seams,fragments});car.x=x;car.damage=damage;car.dents=dents;')
patch('{structure:stock,damage:0,','{structure:stock,damage:0,hubMask:0,partMask:0,fragments:null,seams:null,')
patch('({...a,set:0,steer:a.steer-a.set})','({...a,set:0,lost:false,knuckle:[0,0,0],camberBias:0,hubDamage:0,steer:a.steer-a.set-(a.toeBias||0)})')
patch("    'Gas '+Math.round(100*car.throttle)", """    ...(car.hubMask||car.partMask||car.structure.frameSet?['Frame '+Math.round(1000*(car.structure.maxFrame||0))+' mm  ·  Split welds '+(car.structure.seams||0)+'  ·  Loose panels '+skins.filter((_,i)=>car.partMask&(1<<i)).length,row('Hub',w=>w.lost?'Lost':Math.round(100*w.hubDamage)+'%')]:[]),
    'Gas '+Math.round(100*car.throttle)""")
patch('function createBodyMesh(runningGear=false){',use('skins.js')+'\nfunction createBodyMesh(runningGear=false){')
patch(' let owner=null,revision=0;\n function update(car){',''' let owner=null,revision=0,looseIndices,looseCache,recorded=0;
 function skinMotion(car,pose,changed){
  if(!car.partMask&&!car.seams)return;
  if(!looseIndices){
   looseIndices=skinList(data,source.subarray(0,count));
   looseCache=new Float32Array(looseIndices.length*6)
  }
  poseSkins(vertices,looseIndices,looseCache,skinMatrices(car,pose,recorded,changed));
  recorded=car.partMask||0
 }
 function update(car,pose){''')
patch('  if(owner===cage&&revision===cage.version)return false;', '''  if(owner===cage&&revision===cage.version){
   if(car.partMask){skinMotion(car,pose,false);return true}
   return false
  }
  if(owner!==cage)recorded=0;''')
patch('  return true\n }\n return {base,vertices,indices,detail,','  skinMotion(car,pose,true);return true\n }\n return {base,vertices,indices,detail,')
patch('body.mesh.update(car);','body.mesh.update(car,{p,x:axis,y:up,f});')
patch('posed[o+9u]=k;\n }`;', 'posed[o+9u]=k;\n }\n'+use('skins.wgsl')+'`;')
i=s.index(' let last=null,version=0,active=rest;')
j=s.index('  forget(slot){',i)
s=s[:i]+''' const looseIds=skinList(data,source);
 const separate=await kernel('moveParts',[5,6,7,8],looseIds.length);
 let last=null,version=0,active=rest,recorded=0;
 function panels(enc,owner,car,pose,seen,changed,peer=false){
  if(!car||(!car.partMask&&!car.seams))return;
  if(!buffers[6]){
   buffers[6]=create(looseIds.byteLength,U.STORAGE,looseIds);
   buffers[8]=create(looseIds.length*24,U.STORAGE);
  }
  owner[6]=buffers[6];owner[8]=buffers[8];
  owner[7]??=create(640,U.STORAGE);
  device.queue.writeBuffer(owner[7],0,skinMatrices(car,pose,seen,changed,peer));
  separate(enc,owner)
 }
 return {
  update(enc,cage,car,pose){
   if(!cage?.version&&!car?.partMask){active=rest;return}
   active=out;
   if(last!==cage)recorded=0;
   const changed=last!==cage||version!==cage.version||recorded!==(car?.partMask||0);
   if(changed){
    last=cage;version=cage.version;
    changes.set(cage.delta);changes[cage.delta.length]=cage.roofSet||0;
    changes.set(cage.glass,cage.delta.length+1);
    device.queue.writeBuffer(buffers[1],0,changes);
    scatter(enc);reform(enc)
   }
   if(changed||car?.partMask)panels(enc,buffers,car,pose,recorded,changed);
   recorded=car?.partMask||0
  },
  peerShape(enc,slot,cage){
   const mask=slot.car?.partMask||0;
   if(!cage?.version&&!mask){
    if(slot.deform)this.forget(slot);
    slot.geometry=rest;
    return
   }
   if(!slot.deform){
    slot.deform=buffers.slice(0,6);
    slot.deform[1]=create(changes.byteLength,U.STORAGE);
    slot.deform[5]=create(base.byteLength,U.VERTEX|U.STORAGE)
   }
   slot.geometry=slot.deform[5];
   if(cage===slot.cage&&slot.version===cage.version&&mask===slot.parts)return;
   slot.cage=cage;slot.version=cage.version;slot.parts=mask;
   changes.set(cage.delta);changes[cage.delta.length]=cage.roofSet||0;
   changes.set(cage.glass,cage.delta.length+1);
   device.queue.writeBuffer(slot.deform[1],0,changes);
   scatter(enc,slot.deform);reform(enc,slot.deform);
   panels(enc,slot.deform,slot.car,null,0,true,true)
  },
'''+s[j:]
patch('slot.deform[1].destroy();slot.deform[5].destroy();','slot.deform[1].destroy();slot.deform[5].destroy();slot.deform[7]?.destroy();')
patch("vehicle.update(timing?.compute(enc,'deform')||enc,car.structure);","vehicle.update(timing?.compute(enc,'deform')||enc,car.structure,car,rigCam);")
# Avoid tyre marks where a rim has torn away. Do not create a detached
# panel twice or let remote wheels mark a road while the car is off it.
patch('for(const w of car.wheels){\n  const s=car.s+w.z*y-w.x*q,','for(const w of car.wheels){\n  if(w.lost)continue;\n  const s=car.s+w.z*y-w.x*q,')
patch('  }else if(test===\'roll\'||test===\'tree\'){', '''  }else if(test==='tear'){
    demo(false,true);surface(false,true);
    road.resetObstacles?.();
    car.reset(10782.3,1);car.speed=46;car.gear=5;car.x=-1.2;
    car.course=car.yaw=-65*Math.PI/180;car.settle(false);startDrive();
    for(let i=0;i<58;i++){
     car.step(dt,{},road,false);elapsed+=dt;driven+=Math.abs(car.speed)*dt;
     renderer.dust.tick(car,false,dt,elapsed)
    }
    sceneTime=elapsed
   }else if(test==='roll'||test==='tree'){''')
patch("   else if(test==='roll'){inspection.orbit=", """   else if(test==='tear'){inspection.orbit=2.81;inspection.raise=.43;inspection.zoom=1.34}
   else if(test==='roll'){inspection.orbit=""")
patch("Math.round(cage.work/1000)+' kJ':","Math.round(cage.work/1000)+' kJ'+(car.hubMask||car.partMask||cage.seams?'  ·  '+(cage.seams||0)+' welds broken  ·  '+(car.fragments?.filter(Boolean).length||0)+' parts off':''):")
