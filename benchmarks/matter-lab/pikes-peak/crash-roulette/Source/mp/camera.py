patch('out=Object.create(car);','''out=Object.create(car);
 Object.defineProperty(out,'viewOwner',{value:car});''')
a=s.index(' }else if(chase){',s.index('function rig(car,cam,gravel,time)'))
b=s.index(' }else if(cam.mode===7){',a)
s=s[:a]+use('chase.js')+s[b:]
patch('external||cam.photo&&cam.mode===0','external||cam.lockedOrbit||car.crashing||cam.photo&&cam.mode===0')
patch('cam.mode=n;cam.orbit=0;', 'crashViews.delete(car);cam.lockedOrbit=null;cam.mode=n;cam.orbit=0;')
patch('Object.assign(lens,{drone:null,mode:view.value=', 'Object.assign(lens,{lockedOrbit:null,drone:null,mode:view.value=')
patch("if(lens.hub!=null){\n   const side=",'''if(lens.lockedOrbit){
   const a=lens.lockedOrbit;
   lens.lockedOrbit={...a,yaw:a.yaw-dx*.009,pitch:lim(a.pitch+dy*.006,-.4,1.48)};
   update(true);return
  }
  if(lens.hub!=null){
   const side=''')
patch('Object.assign(mount,{mode:0,light:0,','Object.assign(mount,{lockedOrbit:null,mode:0,light:0,')
patch('   cam.orbit=drag.orbit+', '''   if(!examining){
    if(!orbitView()||paused)return;
    if(!drag.start){
     if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
     if(!cam.lockedOrbit){
      const {eye,center,angle}=rig(car,cam,gravel,sceneTime),v=Vsub(eye,center);
      cam.lockedOrbit={yaw:Math.atan2(-v[0],v[2]),pitch:Math.atan2(v[1],Math.hypot(v[0],v[2])),distance:Math.hypot(...v),lens:drivingLens(cam.mode,car.speed)}
     }
     drag.start={...cam.lockedOrbit}
    }
    cam.lockedOrbit.yaw=drag.start.yaw+(drag.x-e.clientX)*.009;
    cam.lockedOrbit.pitch=lim(drag.start.pitch+(e.clientY-drag.y)*.006,.055,1.48);
    redraw=true;return
   }
   cam.orbit=drag.orbit+''')
patch('  screen.oncontextmenu=e=>e.preventDefault();','''  screen.ondblclick=()=>{
   if(!examining&&!paused&&!cam.drone&&cam.lockedOrbit)lensMode(cam.mode,true)
  };
  screen.oncontextmenu=e=>e.preventDefault();''')
patch('   if(examining||!paused&&orbitView()){','''   if(!examining&&!paused&&orbitView()&&cam.lockedOrbit){
    e.preventDefault();const o=cam.lockedOrbit;o.distance=lim(o.distance*Math.exp(e.deltaY*.00065),3.7,27);redraw=true;return
   }
   if(examining||!paused&&orbitView()){''')
patch('Hold X to look back from any camera.', 'Drag in chase to lock the orbit in world space. Scroll to zoom. Double-click to follow again. Hold X to look back from any camera.')
patch('+(Math.abs(cam.orbit||0)<.68)', '+(!cam.lockedOrbit&&Math.abs(cam.orbit||0)<.68)')
patch('const guard=behind?', 'const guard=behind&&!cam.lockedOrbit?')
patch('const crashViews=new WeakMap();','const crashViews=new WeakMap(),orbitViews=new WeakMap();')
