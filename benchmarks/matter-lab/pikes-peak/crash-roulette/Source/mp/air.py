# Use the same asset path as the car and terrain, freeing space for the
# rigid-body code without dropping resolution or compressing the artwork.
import gzip,base64
i=s.index('const worldWorkerSource=')
w,n=json.JSONDecoder().raw_decode(s[i+len('const worldWorkerSource='):])
from mp import verge
w=verge.terrain(w)
s=s[:i]+'let worldWorkerSource'+s[i+len('const worldWorkerSource=')+n:]
s=verge.terrain(s)
from mp import granite
import subprocess
seed=subprocess.run(['node','mp/bake-rocks.cjs'],input=s.encode(),stdout=subprocess.PIPE,check=True).stdout.decode()
w=granite.attach(w,seed)
s=granite.attach(s,seed)
patch('const packed={','const packed={"terrainSource":"'+base64.b64encode(gzip.compress(w.encode(),mtime=0)).decode()+'",')
patch("  if(typeof prepareDriveAssets==='function')", """  worldWorkerSource=new TextDecoder().decode(assets.terrainSource);delete assets.terrainSource;
  if(typeof prepareDriveAssets==='function')""")
patch('function makeMotionView(car){',use('air-view.js')+'\nfunction makeMotionView(car){')
patch("const body=['s','x','heave'", "const body=['s','x','runout','heave'")
patch('  for(const k of body)old[k]=car[k]??0;', '  old.off=car.off;old.crashing=car.crashing;for(const k of body)old[k]=car[k]??0;')
patch('||Math.abs(axangle(car.yaw-old.yaw))>.6)return car;', '||old.off!==car.off)return car;')
patch('  for(let i=0;i<4;i++)for(const k of axes){\n   const from=', '''  if(car.crashing||old.crashing||Math.abs(axangle(car.yaw-old.yaw))>.6)mixAttitude(out,old,car,t);
  for(let i=0;i<4;i++)for(const k of axes){
   const from=''')
patch('this.grounded=4;this.impactBlend=0;', 'this.off=false;this.runout=0;this.grounded=4;this.impactBlend=0;')
patch('    inertia(L){',use('spin.js')+use('terrain.js')+'    inertia(L){')
patch('      const reach=2.56+dt*(v0+1);','''      if(road.berm&&(c.off||abs(c.x)>=9.4)){
        lane=this.freeFrame(c,lane);
        if(c.off)this.anchor=fallLane(c,0)
      }
      const reach=2.56+dt*(v0+1);''')
patch('const close=abs(c.x)+reach>', 'const close=c.off||abs(c.x)+reach>')
patch('const count=close?max(4,Math.ceil((v0+2.45*magnitude(this.inertia(this.L)))*dt/.082)):c.crashing?3:1;', '''const speed3=Math.hypot(v0,this.v[1]),spin=magnitude(this.inertia(this.L));
      const mid=c.crashing||!c.grounded||spin>1||c.off;
      const count=max(mid?Math.ceil(dt*magnitude(this.L)/(.23*moment[2])):1,
        close?max(4,Math.ceil((speed3+2.45*spin)*dt/.082)):c.crashing?3:1);''')
patch('4+2*dt*(v0+2),this.nearTrees','4+2*dt*(speed3+2),this.nearTrees')
patch('this.oldS=c.s;this.oldX=c.x;', 'this.oldRun=c.runout;this.oldS=c.s;this.oldX=c.x;')
patch('c.s=cap(c.s+ds,0,road.lengthMeters);','if(c.off)c.runout+=ds;else c.s=cap(c.s+ds,0,road.lengthMeters);')
patch('if((c.s===0&&this.v[2]<0)||(c.s===road.lengthMeters&&this.v[2]>0))','if(!c.off&&abs(c.x)<7.75&&((c.s===0&&this.v[2]<0)||(c.s===road.lengthMeters&&this.v[2]>0)))')
a=s.index('        const omega=this.inertia(this.L),rate=magnitude(omega),a=-ds*curvature;')
s=s[:a]+'        const a=-ds*curvature;\n'+s[s.index('        const co=cos(a),si=sin(a);',a):]
patch('this.basis=this.basis.map(p=>frame(axisSpin(p,axis,h*rate)));','this.spin(h,frame,mid||!c.grounded);')
patch('const airborne=this.air>.085&&d>.12;', 'const airborne=this.air>.085;')
patch('if(!body)return false;\n const out=car.direction','if(!body||car.off)return false;\n const out=car.direction')
patch('if(!freeDrive&&!car.wrecked&&((prev<END', 'if(!freeDrive&&!car.off&&!car.wrecked&&((prev<END')
patch('const items=road.obstacles?road.obstacles(c.s,c.x):', 'const items=c.off?[]:road.obstacles?road.obstacles(c.s,c.x):')
patch('const start=treeFrame(road(this.oldS),this.oldX,this.oldY),end=treeFrame(road(c.s),c.x,this.y);','const start=treeFrame(c.off?fallLane(c,this.oldRun):road(this.oldS),this.oldX,this.oldY),end=treeFrame(c.off?fallLane(c):road(c.s),c.x,this.y);')
patch('c.x+=correction[0]*split;c.s=cap(c.s+correction[2]*split,0,road.lengthMeters);','c.x+=correction[0]*split;if(c.off)c.runout+=correction[2]*split;else c.s=cap(c.s+correction[2]*split,0,road.lengthMeters);')
patch('const b=c.rigid,lane=laneAt(c.s),p=treeFrame','const b=c.rigid,lane=c.off?fallLane(c):laneAt(c.s),p=treeFrame')
patch('c.s=cap(c.s+dz/max(.45,1-p.lane.curvature*c.x),0,laneAt.lengthMeters);','if(c.off)c.runout+=dz;else c.s=cap(c.s+dz/max(.45,1-p.lane.curvature*c.x),0,laneAt.lengthMeters);')
# Terrain support in the same frame as the body. Gradients have two
# components. The damper opposes velocity normal to the local slope.
patch('const bottom=edge>0?outside(', 'const bottom=c.off?this.terrain(c.x+r[0],c.runout+r[2]):edge>0?outside(')
patch('const setup=axles[i>>1],twist=', '''const grad=c.off&&w.travel>=-.08/tires.damp?this.gradient(c.x+r[0],c.runout+r[2]):null;
        const normalSpeed=grad?(vy-grad[0]*vx-grad[1]*vz)/Math.hypot(1,...grad):vy;
        const setup=axles[i>>1],twist=''')
patch('setup.damper*tires.damp*vy;', 'setup.damper*tires.damp*normalSpeed;')
patch('const bankLoad=edge>0?', '''const support=grad?load/Math.hypot(1,...grad):load;
        const bankLoad=grad?grad[0]:edge>0?''')
patch('cs*fs-bankLoad*load,y=load,z=cs*fl-sn*fs;', 'cs*fs-bankLoad*support,y=support,z=cs*fl-sn*fs-(grad?grad[1]*support:0);')
patch('if(floor||abs(c.x)>soft-2.5){','if(c.off||floor||abs(c.x)>soft-2.5){')
patch('const depth=g&&abs(x)<6.35?', '''if(c.off){
            const Z=c.runout+r[2],gap=this.terrain(x,Z)+softRadius-this.y-r[1];
            if(gap>=-.0003){
              const [sx,sz]=this.gradient(x,Z),normal=Vnorm([-sx,1,-sz]);
              push(gap*normal[1],p,r,normal,.11,g?.62:.5,'bank')
            }
            continue
          }
          const depth=g&&abs(x)<6.35?''')
patch('if(n[1]>.5){onGround=true;floorGap=max(floorGap,gap)}', '''if(c.off&&kind==='bank'){
          onGround=true;
          if(gap>floorGap){floorGap=gap;this.groundNormal=n}
        }else if(n[1]>.5){onGround=true;floorGap=max(floorGap,gap)}''')
patch('this.y+=max(0,floorGap-.0008)*.81;','''const fix=max(0,floorGap-.0008)*.81;
      if(c.off&&floorGap&&this.groundNormal){
        const n=this.groundNormal;
        c.x+=n[0]*fix;this.y+=n[1]*fix;c.runout+=n[2]*fix
      }else this.y+=fix;''')
# Keep the original tyre calibration on the climb.
patch('const drag=(c.coast?.00027:.00082)*speed,','const drag=c.off?.00038*Math.hypot(speed,v[1]):(c.coast?.00027:.00082)*speed,')
patch('fy=-mass*9.81,fz=', 'fy=-mass*(9.81+(c.off?v[1]*drag:0)),fz=')
# No carriageway tracks or spray stamped back at the frozen station.
patch('if(!mode||!c.grounded||c.wrecked', 'if(c.off||!mode||!c.grounded||c.wrecked')
patch('function imprint(car,dt){','function imprint(car,dt){\n if(car.off)return;')
patch('function rig(car,cam,gravel,time){\n const t=road(car.s);','function rig(car,cam,gravel,time){\n const t=car.off?fallLane(car):road(car.s);')
patch('const r=road(car.s),speed=Math.abs(car.speed),work=', 'const r=car.off?fallLane(car):road(car.s),speed=Math.abs(car.speed),work=')
patch('const center=at(r,car.x,.55+(car.lift||0)),course=', 'const center=at(r,car.x,.55+(car.lift||0)+(car.off?car.heave-.012*Math.abs(car.x):0)),course=')
patch('drawMap(road(car.s))','drawMap(car.off?fallLane(car):road(car.s))')
# Limit terrain-clearance recovery relative to the moving car, not a world
# vertical speed cap that can separate the camera from a falling car.
patch('if(last&&step>0)eye[1]=Math.max(eye[1],last[1]-step*12);','''if(last&&step>0&&view.refY!=null)eye[1]=Math.max(eye[1],last[1]+(focus[1]-view.refY)-step*12);
  view.refY=focus[1];''')
patch('const r=road(car.hitS),center=', 'const r=car.off?fallLane(car,car.runout+car.hitS-car.s):road(car.hitS),center=')
patch('const lane=road(peer.s),heading=lane.heading+peer.course', 'const lane=peer.off?fallLane(peer):road(peer.s),heading=lane.heading+peer.course')
patch('const station=road(ss),p=at(station,sx,.095+edgeSupport(ss,sx,w.road,station));','''const station=car.off?fallLane(car,car.runout+ss-car.s):road(ss);
      const p=at(station,sx,car.off?0:.095+edgeSupport(ss,sx,w.road,station));
      if(car.off)p[1]=ground(p[0],p[2])+.095;''')
patch('const edge=smooth(3.98,4.64,Math.abs(sx));','const edge=car.off?1:smooth(3.98,4.64,Math.abs(sx));')
patch('patches(car,s,x,yaw){\n  const lane=road(s),','patches(car,s,x,yaw){\n  const lane=car.off?fallLane(car):road(s),')
patch('const lift=Math.max(0,car.lift||0),q=project(base),s=F*q[2];','''const foot=car.off?[center[0],ground(center[0],center[2])+.04,center[2]]:base;
    const lift=Math.max(0,car.off?center[1]-foot[1]-.56:car.lift||0),q=project(foot),s=F*q[2];''')
patch("    'Gas '+Math.round(100*car.throttle)", """    ...(car.rigid&&(car.off||car.crashing)?['3D '+(3.6*Math.hypot(...car.rigid.v)).toFixed(1)+' km/h  ·  Spin '+(Math.hypot(...car.rigid.inertia(car.rigid.L))/(2*Math.PI)).toFixed(2)+' rev/s','Air time '+car.rigid.air.toFixed(2)+' s  ·  Vertical '+car.rigid.v[1].toFixed(1)+' m/s']:[]),
    'Gas '+Math.round(100*car.throttle)""")
patch("    (car.direction>0?'Uphill':'Downhill')+'  ·  Grade '","    car.off?'Off course  ·  '+Math.round(t.p[1]+(car.rigid?.y||0))+' m':(car.direction>0?'Uphill':'Downhill')+'  ·  Grade '")
