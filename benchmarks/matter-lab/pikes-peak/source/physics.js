// Surface Shift. One body for driving, impact and recovery. SI units.
(() => {
  'use strict';
  const {abs, min, max, sin, cos, sign, atan, exp} = Math;
  const cap = (x, a=0, b=1) => min(b,max(a,x));
  const chase = (x, target, dt, seconds) => target+(x-target)*exp(-dt/seconds);
  const pull = [0,10.8,8.5,6.6,5.1,4.4,3.9];
  const ceiling = [0,18,30,41,52,63,74]; // m/s at the top of each gear
  const idle = 950;
  const wrap=a=>Math.atan2(sin(a),cos(a));
  class Car {
    constructor(){this.comHeight=cm;this.assist=.85;this.flair=1;this.targetSlip=.95;this.reset()}
    reset(s=0,direction=1){
      this.s=s;
      this.speed=this.vLat=this.x=this.course=this.yaw=this.yawRate=0;
      this.direction=direction<0?-1:1;
      this.grounded=4;this.impactBlend=0;this.hitKind=null;this.longSpeed=0;this.crashing=this.wrecked=false;this.rigid=null;
      this.lift=this.tumblePitch=this.tumbleRoll=this.crashTime=0;
      this.course=this.yaw=this.direction<0?Math.PI:0;
      this.prevYaw=this.prevS=this.prevX=undefined;
      this.counter=this.frontSlip=this.rearSlip=this.slipPeak=this.steerLimit=0;
      this.frontGrip=this.rearGrip=1;
      this.ax=this.ay=this.steer=this.turn=this.stick=this.slide=this.slip=0;
      this.heave=this.roll=this.pitch=this.impact=this.damage=this.chassisJ=0;
      this.throttle=this.brake=this.shiftTime=this.reverseHold=0;
      this.gear=1; this.rpm=idle; this.limiter=false;
      this.parking=false; this.coupled=true; this.top=ceiling[1];
      this.grit=this.rough=this.depth=0; this.grip=1;
      this.structure=new Structure();
      this.dents=[0,0,0,0];
      this.wheels=this.dents.map((_,i)=>({
        x:i%2?.791:-.791,z:i<2?1.365:-1.365,
        pressure:225, load:3250, grip:1, grit:0, fines:0, rough:0, slope:0,
        rut:0, road:0, travel:0, compression:0, angle:0, set:0, steer:0, spin:0, slip:0, scrub:0, watts:0, sideSpeed:0
      }));
    }
    // Read the road before a launch or a surface switch. Only the initial pose
    // is placed on the road. A surface change cannot reset momentum or attitude.
    settle(gravel){
      this.sampleRoad(gravel);
      if(this.rigid)return;
      const w=this.wheels,h=w.map(a=>a.h);
      this.heave=(h[0]+h[1]+h[2]+h[3])*.25;
      this.pitch=(h[0]+h[1]-h[2]-h[3])/5.46;
      this.roll=(h[0]+h[2]-h[1]-h[3])/3.164;
      for(const a of w)a.compression=a.h-this.heave-this.pitch*a.z+this.roll*a.x-.035;
    }
    sampleRoad(gravel){
      let grip=0,grit=0,rough=0,depth=0;
      const co=cos(this.yaw),si=sin(this.yaw);
      for(const w of this.wheels){
        const station=this.s+w.z*co-w.x*si,x=this.x+w.x*co+w.z*si;
        const p=roadSurface(station,x,gravel);
        w.grip=p.grip*(.7+.3*w.pressure/225);w.grit=p.grit;w.fines=p.fines;w.rough=p.rough;
        w.rut=p.cut;w.slope=p.slope;w.road=p.height;w.h=p.height-.012*(abs(x)-abs(this.x));
        depth+=p.cut;grip+=w.grip;grit+=p.grit;rough+=p.rough;
      }
      this.grip=grip*.25;this.grit=grit*.25;this.rough=rough*.25;this.depth=depth*.25;
      const [a,b,c,d]=this.wheels;
      this.frontGrip=(a.grip+b.grip)*.5;
      this.rearGrip=(c.grip+d.grip)*.5;
    }
    gears(dt,input){
      const auto=input.auto!==false;
      let gas=cap(input.throttle||0),stop=cap(input.brake||0);
      const speed=abs(this.speed);
      this.shiftTime=max(0,this.shiftTime-dt);
      let next=this.gear;
      if(auto){
        if(!next)next=1;
        if(next<0){
          if(gas>.1&&speed<.55)next=1;
          else [stop,gas]=[gas,stop];
        }else{
          this.reverseHold=(speed<.5&&stop>.3&&gas<.05)?this.reverseHold+dt:0;
          if(this.reverseHold>.42){next=-1;this.reverseHold=0;stop=gas=0}
          else if(speed>ceiling[next]*.925&&next<6)next++;
          else if(next>1&&speed<ceiling[next-1]*.76)next--;
        }
      }else if(input.shift)next=cap(next+sign(input.shift),-1,6);
      if(!this.shiftTime&&next!==this.gear&&!(this.speed*sign(next)<-1.2)){
        this.gear=next;this.shiftTime=.118;
      }
      this.throttle=chase(this.throttle,gas,dt,gas>this.throttle?.095:.048);
      this.brake=chase(this.brake,stop,dt,.055);
      this.parking=!!input.handbrake;
      this.coupled=!!this.gear&&!input.clutch&&!this.shiftTime;
      this.top=this.gear<0?10.5:ceiling[this.gear];
      this.limiter=this.coupled&&speed>=this.top;
      const tach=this.coupled?idle+6190*speed/this.top+420*this.slip:this.shiftTime?this.rpm*.7:idle+6140*this.throttle;
      this.rpm=chase(this.rpm,cap(tach,idle+this.throttle*1200,7200),dt,.067);
    }
    lock(gravel){
      const v=abs(this.speed);
      return min(.48*v,(gravel?8.1:11.5)*this.frontGrip/max(2,v));
    }
    // Assistance ends at the steering rack. The tyre forces below are the
    // only way a steering request can alter the car's linear or angular state.
    controller(dt,input,v,g){
      const raw=cap(input.steer||0,-1,1),request=input.analog?sign(raw)*abs(raw)**1.32:raw;
      const reversing=this.longSpeed<-.5,opposite=raw*this.slide<0;
      this.stick=chase(this.stick,request,dt,opposite?.043:input.analog?.036:.074);
      const lock=1.035;
      const forward=max(2.6,this.longSpeed);
      const peak=(g?.171:.12)*this.targetSlip*cap(.78+.22*this.frontGrip,.68,1);
      const caster=Math.atan2(this.vLat+1.365*this.yawRate,forward);
      const blend=smooth(3.8,12,v),maxRate=this.lock(g);
      const angle=atan(2.73*maxRate/max(2,v))+.57*peak;
      const low=.58+.455*(1-smooth(4.3,7.2,v))*smooth(.7,1,abs(this.stick));
      this.steerLimit=lerp(low,angle,blend);
      const yawExcess=this.yawRate-this.stick*maxRate;
      const correction=cap(caster-.12*yawExcess,-.74,.74);
      const aid=this.assist*blend*smooth(.08,.53,this.longSpeed/max(.1,v));
      this.counter=aid*correction*(opposite?.45:1);
      let target=this.stick*this.steerLimit+this.counter;
      if(reversing)target=this.stick*lerp(.92,.38,blend);
      if(input.pilot&&Number.isFinite(input.wheelAngle)){target=input.wheelAngle;this.counter=0}
      const diff=cap(target,-lock,lock)-this.steer;
      this.steer+=cap(diff*(1-exp(-dt/(input.pilot?.044:.055))),-dt*6.1,dt*6.1);
      this.slipPeak=peak;
      const radius=2.73/Math.tan(this.steer||1e-10);
      for(const w of this.wheels)w.steer=w.set+(w.z>0?atan(2.73/(radius-w.x)):0);
    }
    step(dt,input,road,g){
      this.structure.time+=dt;
      if(this.wrecked){road.stepObstacles?.(dt);return}
      const lane=road(this.s);
      this.prevS=this.s;this.prevX=this.x;this.prevYaw=this.yaw;
      if(!this.rigid){this.settle(g);this.rigid=new Body(this)}
      const b=this.rigid;
      this.longSpeed=b.v[0]*sin(this.yaw)+b.v[2]*cos(this.yaw);
      this.vLat=b.v[0]*cos(this.yaw)-b.v[2]*sin(this.yaw);
      this.gears(dt,input);this.controller(dt,input,abs(this.speed),g);
      this.impact=max(0,this.impact-3.8*dt);
      b.step(this,dt,road,g,lane);
      if(this.structure.dirty){this.structure.flush();b.hull=contactShell(this.structure.delta)}
      this.sampleRoad(g);
    }
    dent(point,energy,normal){
      if(normal)this.structure.hit(point[0],point[1]+cm,point[2],normal,energy,this.hitKind);
      // Interpolate between the four crush zones. On the centreline the two
      // front tyres see equal damage. A rear clip loads the opposite axle.
      const [x,,z]=point,weight=cap(energy/61000)**.68;
      this.impact=max(this.impact,weight);this.chassisJ+=energy;
      this.damage=cap(this.damage+.36*weight);
      const tyreLoad=1-smooth(.9,1.31,point[1]+cm);
      const right=smooth(-.53,.53,x),front=smooth(-1.43,1.43,z);
      for(let i=0;i<4;i++){
        const across=i%2?right:1-right,long=i<2?front:1-front;
        const k=tyreLoad*weight*lerp(lerp(.055,.218,across),lerp(.29,.90,across),long);
        this.dents[i]=cap(this.dents[i]+k);
        const w=this.wheels[i];
        w.set=-sign(w.x)*this.dents[i]*.031;w.pressure=max(130,w.pressure-46*k)
      }
    }
  }

  // A coarse outer hull fitted to the Virek body and tyre extrema (metres).
  // Coordinates are local right, up and forward relative to the mass centre.
  const mass=1300,cm=.56,softRadius=.018;
  const shell=[];
  for(const s of [-1,1]){
    for(const [x,y,z] of [[.53,.23,2.29],[.86,.28,2.02],[.87,.79,1.88],
      [.91,.21,1.04],[.92,.82,.7],[.925,.24,-1.23],[.89,.26,-2.12],
      [.86,.87,-2.14],[.72,1.30,-1.94],[.69,1.49,-.88],[.66,1.49,.28],
      [.72,1.17,.93],[.59,1.38,-2.21]]){
      shell.push([x*s,y-cm,z]);
    }
    for(const z of [-1.365,1.365])shell.push([.859*s,-.575,z]);
  }
  // Mass distribution in box components (kg and metres). The engine, cabin
  // and wheel assemblies each contribute to the three principal moments.
  const moment=[0,0,0];
  for(const [kg,w,h,l,x,y,z] of [[820,1.81,1.12,4.36,0,.12,-.22],[240,1.44,.64,.87,0,-.15,1.04],
      [120,1.74,.62,.55,.766,-.21,1.365],[120,1.74,.62,.55,.766,-.21,-1.365]]){
    const variance=[w*w/12+x*x,h*h/12+y*y,l*l/12+z*z];
    for(let i=0;i<3;i++)moment[i]+=kg*(variance[(i+1)%3]+variance[(i+2)%3]);
  }
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
  const magnitude=p=>Math.hypot(...p);
  const axisSpin=(p,u,theta)=>{
    const c=cos(theta),s=sin(theta);
    return add(add(Vmul(p,c),cross3(u,p),s),u,dot3(p,u)*(1-c))
  };
  // Follow the same narrow shoulder as the scenery. Past the crest there
  // is ground under the vehicle, with no tall plane to catch it in midair.
  function outside(s,x){
    const a=abs(x),toe=road.berm||5.95,d=a-toe;
    if(d<=0)return planeHeight(x);
    const m=2*Math.floor(s*.5),side=sign(x);
    const lip=lerp(bermCrest(m,side),bermCrest(m+2,side),(s-m)*.5);
    if(d<=.4)return planeHeight(x)+lip*d/.4;
    const t=road(s),p=at(t,x);
    const land=ground(p[0],p[2],[a,p[1]])-p[1];
    const h=lerp(lip,-.4,cap((d-.4)/.87))+planeHeight(x);
    return d<1.27?max(h,land):land
  }
  // Curves are generated once for this demo. Index by road type and normal
  // load in 250 N bins, then by slip relative to the peak for that tyre.
  const tireTables=[false,true].map(g=>{
    const grip=[],peak=[],curve=[];
    for(let i=0;i<=80;i++){
      const load=i*250,t=cap(load/3188,.18,4);
      grip[i]=load*(g?.837:1.185)*t**(g?-.12:-.088);
      peak[i]=(g?.171:.12)*(.91+.09*t);
    }
    for(let i=0;i<=256;i++){
      const z=i/32;
      curve[i]=z<1?z*(2-z):1-(g?.14:.21)*(1-exp(-(z-1)*.68));
    }
    return {grip,peak,curve}
  });
  function lookup(table,i){
    const a=min(table.length-1,i),j=a|0;
    return j===table.length-1?table[j]:table[j]+(a-j)*(table[j+1]-table[j])
  }
  const outline=[0,1,3,5,6,19,18,16,14,13];
  const baseY=cm+.035;
  // Effective wheel rates in N/m and damping in N s/m. With the model's
  // 325 kg per corner this gives 2.34 / 2.30 Hz before bar and bump stop.
  // Bars oppose left-right travel on one axle and carry no heave load.
  const axles=[
    {spring:70000,bar:13700,damper:5200},
    {spring:68000,bar:12400,damper:5100}
  ];
  const footprint=shell.filter(p=>p[1]>-.51);
  for(const side of [-1,1])for(const z of [-1.365,1.365])footprint.push([side*.87,-.475,z]);
  // Prebind the outer probes to a short stencil of cage samples. Subsequent
  // strikes see the reduced profile. Shrink along supporting axes only so
  // a folding crease cannot propel a resting car through its surroundings.
  const probeWeights=footprint.map(([x,y,z])=>{
    const {rest,id,firstSkin}=VIREK_RIG,rows=[];
    for(let i=firstSkin;i<id.length;i++){
      const a=3*i,dist=(rest[a]-x)**2+(rest[a+1]-cm-y)**2+(rest[a+2]-z)**2;
      rows.push([a,1/(.009+dist)])
    }
    const top=rows.sort((a,b)=>b[1]-a[1]).slice(0,6);
    const sum=top.reduce((w,p)=>w+p[1],0);
    for(const p of top)p[1]/=sum;
    return top
  });
  function contactShell(d){
    const hull=footprint.map(([x,y,z],i)=>{
      if(i>=footprint.length-4)return footprint[i];
      let dx=0,dy=0,dz=0;
      for(const [a,k] of probeWeights[i]){dx+=k*d[a];dy+=k*d[a+1];dz+=k*d[a+2]}
      const side=sign(x)*min(.34,.80*max(0,-sign(x)*dx));
      const tip=sign(z)*min(.69,.81*max(0,-sign(z)*dz),max(0,abs(z)-1.34));
      const top=y>.42?max(-.4,min(0,dy*.88)):0;
      return [x-side,y+top,z-tip]
    });
    // Weld the two sides of a square crush plane within fitting tolerance.
    // Source sampling differs across L/R panels. A few millimetres should
    // not turn a flush second contact into a one-corner strike.
    for(let i=0;i<13;i++){
      const a=hull[i],b=hull[i+13];
      for(let k=0;k<3;k++){
        const dir=k===0?-1:1;
        if(abs(a[k]-dir*b[k])<.022){
          a[k]=.5*(a[k]+dir*b[k]);b[k]=dir*a[k]
        }
      }
    }
    return hull
  }
  const planeHeight=(x)=>-.012*abs(x);
  // Sweep the deformed bumper, sills, pillars and roof edges against a
  // trunk. Keep these in world space so two legs of a hairpin see one
  // trunk, even where the road heights, banks or tangent frames differ.
  const trunkEdges=[];
  for(let i=0;i<outline.length;i++)trunkEdges.push(outline[i],outline[(i+1)%outline.length]);
  for(const i of [0,13]){
    for(const [a,b] of [[1,2],[2,4],[3,4],[4,7],[5,7],[6,7],[7,8],[7,12],[8,12],[8,9],[9,10],[10,11],[11,4],[11,2]])
      trunkEdges.push(i+a,i+b)
  }
  for(const i of [2,7,9,10,11,12])trunkEdges.push(i,13+i);
  trunkEdges.push(26,27,28,29,26,5,27,3,28,18,29,16);
  function treeFrame(lane,x,y){
    const up=Vnorm(cross3(lane.right,lane.d)),f=Vnorm(lane.d);
    return {center:at(lane,x,y),axes:[Vnorm(cross3(f,up)),up,f]}
  }
  function stemShape(dst,tree,frame,hull,basis){
    const {center,axes:[r,u,f]}=frame,{stem,height,base,rx,rz}=tree;
    for(let i=0;i<hull.length;i++){
      const j=4*i,[px,py,pz]=hull[i];
      const x=basis[0][0]*px+basis[1][0]*py+basis[2][0]*pz;
      const y=basis[0][1]*px+basis[1][1]*py+basis[2][1]*pz;
      const z=basis[0][2]*px+basis[1][2]*py+basis[2][2]*pz;
      const Y=center[1]+x*r[1]+y*u[1]+z*f[1],h=cap(Y,base,tree.top);
      let X=0,Z=0,girth;
      if(stem){
        const slice=18*(h-base)/(tree.top-base),k=min(17,slice|0),a=12*k,t=slice-k;
        X=lerp(stem[a],stem[a+4],t);Z=lerp(stem[a+2],stem[a+6],t);
        girth=lerp(stem[a+3],stem[a+7],t)
      }else{
        const t=(h-base)/height;
        girth=.0087*max(.048,1-t/.96)+.0038*exp(-29*t)
      }
      dst[j]=center[0]-tree.x+x*r[0]+y*u[0]+z*f[0]-(rx*X-rz*Z);
      dst[j+1]=Y-h;
      dst[j+2]=center[2]-tree.z+x*r[2]+y*u[2]+z*f[2]-(rz*X+rx*Z);
      dst[j+3]=girth*height+.011
    }
  }
  // In these coordinates the stem is a line of varying radius. Find the
  // closest point on each moving edge, advancing by separation / speed.
  // The swept test also catches thin saplings between consecutive samples.
  function stemHit(body,tree,start,end){
    const A=body.previousStem,B=body.nextStem;
    stemShape(A,tree,start,body.hull,body.oldBasis);
    stemShape(B,tree,end,body.hull,body.basis);
    let first=2,hit=null;
    for(let j=0;j<trunkEdges.length;j+=2){
      const a=4*trunkEdges[j],b=4*trunkEdges[j+1];
      const vx=B[a]-A[a],vy=B[a+1]-A[a+1],vz=B[a+2]-A[a+2],vr=B[a+3]-A[a+3];
      const wx=B[b]-A[b],wy=B[b+1]-A[b+1],wz=B[b+2]-A[b+2],wr=B[b+3]-A[b+3];
      const travel=max(Math.sqrt(vx*vx+vy*vy+vz*vz)+abs(vr),Math.sqrt(wx*wx+wy*wy+wz*wz)+abs(wr));
      let t=0;
      for(let step=0;step<10&&t<=1&&t<=first;step++){
        const x=A[a]+t*vx,y=A[a+1]+t*vy,z=A[a+2]+t*vz,r=A[a+3]+t*vr;
        const dx=A[b]+t*wx-x,dy=A[b+1]+t*wy-y,dz=A[b+2]+t*wz-z,dr=A[b+3]+t*wr-r;
        const len2=dx*dx+dy*dy+dz*dz;
        const u=cap(-(x*dx+y*dy+z*dz)/max(1e-12,len2));
        const X=x+dx*u,Y=y+dy*u,Z=z+dz*u,dist=Math.sqrt(X*X+Y*Y+Z*Z);
        const gap=dist-r-u*dr;
        if(gap>.0001){
          if(gap>(1-t)*travel)break;
          t+=gap/travel;continue
        }
        if(dist<1e-8)break;
        const normal=[X/dist,Y/dist,Z/dist];
        const along=lerp(vx,wx,u)*normal[0]+lerp(vy,wy,u)*normal[1]+lerp(vz,wz,u)*normal[2];
        const depth=max(0,-gap-(1-t)*along);
        if(first===t&&hit.gap>=depth)break;
        const p=body.hull[a/4].map((v,i)=>lerp(v,body.hull[b/4][i],u));
        const n=end.axes.map(axis=>dot3(axis,normal));
        hit={gap:depth,p,r:body.offset(p),n,e:.09,mu:.36,kind:'tree'};
        first=t;break
      }
    }
    return hit
  }
  class Body{
    constructor(c){
      const a=sin(c.yaw),b=cos(c.yaw),side=[b,0,-a];
      const f=axisSpin([a,0,b],side,-c.pitch),x=axisSpin(side,f,-c.roll);
      this.basis=[x,cross3(f,x),f];
      this.v=[sin(c.course)*c.speed,0,cos(c.course)*c.speed];
      this.L=[0,c.yawRate*moment[1],0];
      this.y=baseY+planeHeight(c.x)+c.heave;
      this.arms=c.wheels.map(()=>[0,0,0]);
      this.hull=c.structure.version?contactShell(c.structure.delta):footprint;
      this.quiet=this.air=this.flash=0;
      this.nearTrees=[];
      this.previousStem=new Float64Array(footprint.length*4);
      this.nextStem=new Float64Array(footprint.length*4);
    }
    offset(p){
      const [x,y,z]=p,[a,b,f]=this.basis;
      return [x*a[0]+y*b[0]+z*f[0],x*a[1]+y*b[1]+z*f[1],x*a[2]+y*b[2]+z*f[2]]
    }
    inertia(L){
      const [a,b,f]=this.basis;
      return this.offset([dot3(L,a)/moment[0],dot3(L,b)/moment[1],dot3(L,f)/moment[2]])
    }
    // Four spring/damper contacts. Force applied at each patch produces
    // weight transfer and a moment about the COM, including during a skid.
    tyres(c,dt,g,omega,lane,roadRef){
      const [right,up,f]=this.basis,v=this.v,tires=tireTables[+!!g];
      const speed=Math.hypot(v[0],v[2]),inv=1/mass,heading=c.yaw;
      const parking=!c.crashing&&c.gear===1?smooth(.79,1.02,abs(c.steer)):0;
      const throttle=lerp(c.throttle,min(c.throttle,cap(.068+(2.9-speed)*.34)),parking);
      const pullN=mass*(c.gear<0?-5.4:(pull[c.gear]||0))*throttle*(c.coupled&&!c.limiter?1:0)*(1-c.damage*.27);
      const brakeN=(c.brake+parking*cap((speed-3)*.23))*mass*(g?7.96:11.48);
      const drag=.00082*speed,rolling=(g?.45:.18)+c.rough*.23+c.grit*.55+c.depth*3.6;
      const parked=speed<.12&&abs(pullN)<80&&!c.parking&&abs(omega[1])<.1;
      const slopeX=9.81*(lane.bank||0),slopeZ=9.81*(lane.grade||0);
      let fx=-mass*(v[0]*drag+slopeX),fy=-mass*9.81,fz=-mass*(v[2]*drag+slopeZ);
      let tx=0,ty=0,tz=0,slip=0,n=0;
      c.frontSlip=c.rearSlip=0;
      for(let i=0;i<4;i++){
        const w=c.wheels[i],r=this.arms[i];
        for(let j=0;j<3;j++)r[j]=right[j]*w.x+f[j]*w.z-up[j]*baseY;
        const edge=abs(c.x+r[0])-(roadRef.berm||Infinity);
        const bottom=edge>0?outside(c.s+r[2],c.x+r[0]):planeHeight(c.x)+w.h;
        const travel=up[1]>.44?(bottom-this.y-r[1])/up[1]:-.1;
        w.travel=travel;
        const stroke=cap(travel,-.08,.113);
        w.compression=stroke-.035;
        // The patch follows the strut to ground. A compressed outside wheel
        // cannot develop a lateral moment from several cm beneath the road.
        for(let j=0;j<3;j++)r[j]+=up[j]*stroke;
      }
      for(let i=0;i<4;i++){
        const w=c.wheels[i],front=i<2,r=this.arms[i];
        const vx=v[0]+omega[1]*r[2]-omega[2]*r[1];
        const vy=v[1]+omega[2]*r[0]-omega[0]*r[2];
        const vz=v[2]+omega[0]*r[1]-omega[1]*r[0];
        const edge=abs(c.x+r[0])-(roadRef.berm||Infinity);
        const setup=axles[i>>1],twist=w.compression-c.wheels[i^1].compression;
        const bump=max(0,w.travel-.066); // progressive bump stop, last 47 mm
        const force=mass*9.81*.25+setup.spring*w.travel+setup.bar*twist
          +bump*bump*2250000-setup.damper*vy;
        const load=w.travel<-.08?0:cap(force,0,20000);
        w.load=load;
        if(!load){
          w.angle=(w.angle+w.spin*dt)%tau;w.slip=w.scrub=w.sideSpeed=w.watts=0;continue
        }
        n++;
        const angle=heading+w.steer,cs=cos(angle),sn=sin(angle);
        const along=vx*sn+vz*cs,side=vx*cs-vz*sn;
        const alpha=Math.atan2(-side,max(2.85,abs(along)));
        if(front)c.frontSlip+=.5*alpha;else c.rearSlip+=.5*alpha;
        const peak=lookup(tires.peak,load/250)*(front?1:.846);
        const response=lookup(tires.curve,abs(alpha)*32/peak);
        const available=lookup(tires.grip,load/250)*w.grip;
        const locked=c.parking&&!front;
        const drive=pullN*(front?.20:.30)*(1-.74*smooth(.4,2.25,edge));
        const resistance=(rolling+smooth(.15,1.45,edge)*5.5)*load/9.81+brakeN*(front?.31:.19);
        // Brake and drive consume the same contact budget as cornering.
        let fl=drive-cap(along*mass/(dt*6),-resistance,resistance);
        let fs=sign(alpha)*response*available;
        if(locked){
          const k=.82*available/max(.55,Math.hypot(side,along));
          fl=-k*along;fs=-k*side;
        }else{
          const share=abs(fl)/max(1,available);
          const reserve=1/(1+share**4)**.25;
          fl*=reserve;
          const budget=Math.sqrt(max(0,available*available-fl*fl));
          const slideBias=front?1:cap(1-(c.flair-1)*.23*(c.throttle+.65*c.brake),.81,1.12);
          fs*=slideBias;
          fs=cap(fs,-budget,budget);
        }
        // At parking speeds oppose lateral velocity without reversing it.
        const maxSide=abs(side)*mass/(dt*7);
        fs=cap(fs,-maxSide,maxSide);
        if(parked){
          fl+=cap((slopeX*sn+slopeZ*cs-along*.14/dt)*load/9.81,-available*.4,available*.4);
          fs+=cap((slopeX*cs-slopeZ*sn)*load/9.81,-available*.4,available*.4)
        }
        const bankLoad=edge>0?cap((outside(c.s+r[2],c.x+r[0]+.05)-outside(c.s+r[2],c.x+r[0]-.05))*10,-.72,.72):w.slope*.22;
        const x=sn*fl+cs*fs-bankLoad*load,y=load,z=cs*fl-sn*fs;
        fx+=x;fy+=y;fz+=z;
        tx+=r[1]*z-r[2]*y;ty+=r[2]*x-r[0]*z;tz+=r[0]*y-r[1]*x;
        const spin=locked?0:along/.35*(1+.23*cap((abs(drive)-.73*available)/max(1,available)));
        // Read-only input to the airborne material model, in m/s and watts.
        const skidSpeed=along-.35*spin;
        w.sideSpeed=side;w.scrub=Math.hypot(skidSpeed,side);
        w.watts=Math.abs(fl*skidSpeed)+Math.abs(fs*side);
        w.spin=spin;w.angle=(w.angle+spin*dt)%tau;
        const skid=locked?1:cap((abs(alpha)/peak-.46)*.87+max(0,(abs(drive)-available*.79)/max(1,available)));
        w.slip=chase(w.slip,skid,dt,.042);slip=max(slip,w.slip)
      }
      // Equal/opposite axle forces above also provide yaw damping. There
      // is no angular alignment with the road, even after a collision.
      v[0]+=dt*fx*inv;v[1]+=dt*fy*inv;v[2]+=dt*fz*inv;
      this.L[0]+=tx*dt;this.L[1]+=ty*dt;this.L[2]+=tz*dt;
      c.ax=chase(c.ax,(fx*f[0]+fz*f[2])*inv,dt,.056);
      c.ay=chase(c.ay,(fx*right[0]+fz*right[2])*inv,dt,.056);
      c.slip=slip;c.grounded=n;
    }
    // Sweep the post in the vehicle's local frame, where the door and bumper
    // segments are stationary. The first tangent to an expanded edge or its
    // round cap supplies the impact normal, even between sample times.
    post(c,ob,curve){
      const position=(s,x,B)=>{
        const k=curve/max(.38,1-curve*x);
        const z=(ob.s0-s)*max(.38,1-curve*ob.x);
        const t=ob.x-x+.5*k*z*z;
        const y=cap(this.y,ob.bottom,ob.top)-this.y;
        return [B[0][0]*t+B[0][1]*y+B[0][2]*z,B[2][0]*t+B[2][1]*y+B[2][2]*z]
      };
      const prev=position(this.oldS,this.oldX,this.oldBasis),end=position(c.s,c.x,this.basis);
      const u=end[0]-prev[0],v=end[1]-prev[1],r=ob.radius+.011;
      const speed2=u*u+v*v;
      let earliest=2,contact=null;
      const accept=(a,b,f,t)=>{
        if(t<-.000001||t>1||t>=earliest)return;
        const p=[lerp(a[0],b[0],f),lerp(a[1],b[1],f),lerp(a[2],b[2],f)];
        const arm=this.offset(p),y=arm[1]+this.y;
        if(y>ob.top+.285||y<ob.bottom-.245)return;
        const dx=p[0]-prev[0]-t*u,dz=p[2]-prev[1]-t*v;
        const d=Math.hypot(dx,dz);
        if(d<.00001)return;
        const nx=dx/d,nz=dz/d;
        const n=this.offset([nx,0,nz]);n[1]=0;
        arm[1]=cap(y,ob.bottom,ob.top)-this.y;
        earliest=t;contact=[max(0,r-d+(1-t)*(u*nx+v*nz)),p,arm,Vnorm(n)]
      };
      for(let j=0;j<outline.length;j++){
        const a=this.hull[outline[j]],b=this.hull[outline[(j+1)%outline.length]];
        const ax=a[0]-prev[0],az=a[2]-prev[1],dx=b[0]-a[0],dz=b[2]-a[2];
        const len=Math.hypot(dx,dz),d0=(dx*az-dz*ax)/len,dv=(dx*v-dz*u)/len;
        const closest=cap(-(ax*dx+az*dz)/(len*len));
        if((ax+closest*dx)**2+(az+closest*dz)**2<r*r-1e-9){
          accept(a,b,closest,0);continue
        }
        if(speed2<1e-15)continue;
        if(abs(dv)>1e-9){
          const time=(d0-sign(dv)*r)/dv;
          const f=((time*u-ax)*dx+(time*v-az)*dz)/(len*len);
          if(f>=0&&f<=1)accept(a,b,f,time)
        }
        const projection=ax*u+az*v;
        const discr=r*r*speed2-(ax*v-az*u)**2;
        if(discr>=0)accept(a,b,0,(projection-Math.sqrt(discr))/speed2)
      }
      return contact
    }
    // Fit a rounded concrete barrier along its spine, or a low, irregular
    // stone with a shorter vertical radius. Work in the local road frame.
    // At most 82 mm of travel per substep, below either obstacle's radius.
    solid(c,ob,curve,pts){
      const block=ob.kind==='block',R=ob.radius+.012;
      const scale=max(.38,1-curve*ob.x),s=(ob.s0+ob.s1)*.5;
      const height=(ob.top-ob.bottom)*.5,H=max(.05,block?min(height,.15):height)+.012;
      const k=R/H,lz=.5*(ob.s1-ob.s0)*scale,ly=max(0,height+.012-H)*k;
      const dx=c.x-ob.x,dy=(this.y-.5*(ob.bottom+ob.top))*k,dz=(c.s-s)*scale;
      const bend=curve/scale;
      let best=R*R,hit;
      for(let a=0;a<trunkEdges.length;a+=2){
        const i=trunkEdges[a],j=trunkEdges[a+1],p=pts[i],q=pts[j];
        const x=p[0]+dx-.5*bend*p[2]*p[2],y=p[1]*k+dy,z=p[2]+dz;
        const u=q[0]+dx-.5*bend*q[2]*q[2]-x,v=(q[1]-p[1])*k,w=q[2]-p[2];
        if(min(x,x+u)>R||max(x,x+u)<-R||min(y,y+v)>ly+R||max(y,y+v)<-ly-R||
           min(z,z+w)>lz+R||max(z,z+w)<-lz-R)continue;
        // Squared distance along a hull edge is piecewise quadratic. A
        // change of slab selects a different pair of cap coordinates.
        let t=cap(-(x*u+y*v+z*w)/max(1e-12,u*u+v*v+w*w));
        if(block)for(let m=0;m<4;m++){
          const Y=y+t*v,Z=z+t*w,vy=abs(Y)>ly?v:0,wz=abs(Z)>lz?w:0;
          const denom=u*u+vy*vy+wz*wz;if(denom<1e-12)break;
          const next=cap(-(x*u+(y-sign(Y)*ly)*vy+(z-sign(Z)*lz)*wz)/denom);
          if(abs(t-next)<1e-6)break;
          t=next
        }
        const X=x+t*u,Y=y+t*v-cap(y+t*v,-ly,ly),Z=z+t*w-cap(z+t*w,-lz,lz);
        const d2=X*X+Y*Y+Z*Z;
        if(d2>=best||d2<1e-12)continue;
        const point=this.hull[i].map((e,f)=>lerp(e,this.hull[j][f],t));
        const r=this.offset(point),n=[X,Y*k,Z-bend*r[2]*X];
        const distance=Math.sqrt(d2);
        best=d2;
        hit=[(R-distance)*distance/magnitude(n),point,r,Vnorm(n)]
      }
      return hit
    }
    // Contact candidates are measured at the actual support points. A post
    // sees a continuous bumper or door edge, not the gaps between vertices.
    collide(c,lane,road,g,h,near){
      const hits=[],side=sign(c.x)||1,curve=lane.curvature||0;
      const up=this.basis[1],floor=up[1]<.94||this.y<.516||abs(this.basis[2][1])>.107||abs(this.basis[0][1])>.12;
      const soft=road.berm||Infinity;
      const push=(gap,p,r,n,e,mu,kind,ob)=>{
        if(gap>=-.0003)hits.push({gap,p,r,n,e,mu,kind,ob})
      };
      const footprint=this.hull,pts=footprint.map(p=>this.offset(p));
      // Wheel springs handle ordinary ground contact. The lower hull,
      // sills, glasshouse and roof can all contact the ground independently.
      if(floor||abs(c.x)>soft-2.5){
        for(let i=0;i<pts.length;i++){
          const p=footprint[i],r=pts[i],x=c.x+r[0],z=c.s+r[2],edge=abs(x)-soft;
          // Tyre proxy points represent fully extended wheels only for
          // edge collisions. On the road the strut already supports them.
          if(i>=pts.length-4&&edge<=0&&up[1]>.45)continue;
          const depth=g?signedRut(z,x):0;
          const slope=edge>0?(outside(z,x+.05)-outside(z,x-.05))*10:0;
          const rise=edge>0?outside(z,x)-planeHeight(x):0;
          const gap=planeHeight(x)-depth+rise+softRadius-this.y-r[1];
          if(gap>-.0003)push(gap,p,r,Vnorm([-slope,1,0]),slope?.14:.095,g?.62:.48,edge>0?'bank':'floor')
        }
      }
      if(near){
        const denom=max(.37,1-curve*c.x);
        const items=road.obstacles?road.obstacles(c.s,c.x):[{kind:'wall',side,x:side*(lane.width||5.02),s0:-Infinity,s1:Infinity,bottom:-10,top:10,radius:0}];
        for(const ob of items){
          if(ob.broken||ob.kind==='berm')continue;
          if(abs(ob.x)-ob.radius>abs(c.x)+2.59)continue;
          if(ob.kind==='rock'||ob.kind==='block'){
            if(abs(ob.x-c.x)>ob.radius+2.59||max(ob.s0-c.s,c.s-ob.s1)*denom>2.59+ob.radius)continue;
            const contact=this.solid(c,ob,curve,pts),stone=ob.kind==='rock';
            if(contact)push(...contact,stone?.21:.085,stone?.43:.56,ob.kind,ob);
            continue
          }
          if(ob.kind==='post'||ob.kind==='end'){
            if(abs(ob.s0-c.s)*denom>2.72)continue;
            const contact=this.post(c,ob,curve);
            if(contact)push(...contact,.12,.3,ob.kind,ob);
            continue
          }
          const dir=ob.kind==='rail'&&side*(c.x-ob.x)>0?-side:side;
          const bound=dir*ob.x-ob.radius;
          const kappa=curve/max(.4,1-curve*dir*bound);
          const flex=ob.kind==='rail'&&road.obstacleX;
          const slope=flex?(road.obstacleX(ob,ob.s1)-road.obstacleX(ob,ob.s0))/(ob.s1-ob.s0):0;
          const group=[];
          for(let i=0;i<pts.length;i++){
            const p=footprint[i],r=pts[i],z=c.s+r[2]/denom;
            if(z<ob.s0||z>ob.s1)continue;
            const bow=flex?road.obstacleX(ob,z)-ob.x:0;
            const gap=dir*(c.x+r[0]-.5*kappa*r[2]*r[2]-bow)-bound;
            if(gap<-.0003)continue;
            let arm=r;
            if(ob.kind==='rail'){
              // Steel has two faces. A point already clear of the far face
              // must not push the whole shell back across the rail.
              if(gap>2*ob.radius+.10)continue;
              const y=this.y+r[1],t=(z-ob.s0)/(ob.s1-ob.s0);
              const dropped=ob.a&&ob.b?lerp(ob.a.drop,ob.b.drop,t):0;
              const top=ob.a?ob.top+min(ob.a.drop,ob.b.drop)-dropped:ob.top;
              const bottom=ob.a?ob.bottom+max(ob.a.drop,ob.b.drop)-dropped:ob.bottom;
              if(y<bottom-.32||y>top+.02)continue;
              const topGap=top+.02-y;
              if(topGap<.11&&gap<=2*ob.radius+.02){
                const b=this.oldBasis;
                const prevY=this.oldY+b[0][1]*p[0]+b[1][1]*p[1]+b[2][1]*p[2];
                if(prevY>=top+.013&&topGap<gap+.003){
                  push(topGap,p,r,[0,1,0],.105,.28,ob.kind,ob);
                  continue
                }
              }
              arm=[r[0],cap(y,bottom,top)-this.y,r[2]]
            }
            const n=Vnorm([-dir,0,dir*(kappa*r[2]+slope/denom)]);
            group.push({gap,p,r:arm,n,e:flex?.061:.159,mu:.19,kind:ob.kind,ob})
          }
          // Merge paired supports into their common centre of pressure at
          // broadside / square hits. Tiny changes in incidence must not pick
          // opposite corners to bear the full impulse.
          if(group.length){
            group.sort((a,b)=>b.gap-a.gap);
            const dominant=group[0],closing=-dot3(this.v,dominant.n);
            if(group.length>1&&(closing>2||flex)){
              const eps=min(.045,closing*h+.002);
              let total=0,center=[0,0,0],local=[0,0,0];
              for(const a of group){
                const w=1-smooth(0,eps,dominant.gap-a.gap);
                center=add(center,a.r,w);local=add(local,a.p,w);total+=w
              }
              hits.push({...dominant,p:Vmul(local,1/total),r:Vmul(center,1/total)});
              if(!flex)for(const a of group)if(dominant.gap-a.gap>=eps)hits.push(a);
            }else hits.push(...group)
          }
        }
      }
      if(near&&this.nearTrees.length){
        const start=treeFrame(road(this.oldS),this.oldX,this.oldY),end=treeFrame(road(c.s),c.x,this.y);
        for(const tree of this.nearTrees){
          if(min(start.center[1],end.center[1])>tree.top+2.6||max(start.center[1],end.center[1])<tree.base-2.6)continue;
          const impact=stemHit(this,tree,start,end);
          if(impact)hits.push(impact)
        }
      }
      if(!hits.length)return false;
      const normalMass=(n,r,inv=0)=>{const a=cross3(r,n);return 1/(1/mass+inv+dot3(a,this.inertia(a)))};
      const velocity=hit=>{
        const v=add(this.v,cross3(this.inertia(this.L),hit.r));
        return hit.other?add(v,hit.other,-1):v
      };
      const impulse=(axis,r,j)=>{
        this.v=add(this.v,axis,j/mass);
        this.L=add(this.L,cross3(r,axis),j)
      };
      hits.sort((a,b)=>b.gap-a.gap);
      let floorGap=0,wallGap=0,onGround=false;
      const correction=[0,0,0];
      for(const hit of hits){
        const {r,n,ob,kind}=hit;
        hit.limit=Infinity;hit.inv=0;
        // A loose obstacle takes an equal and opposite impulse. Include
        // its trial velocity in every solver pass so a light rock cannot
        // oppose the car like a rigid wall or gain speed on each iteration.
        if(ob?.mass>0&&(kind==='rock'||kind==='block')&&road.yieldObstacle){
          hit.inv=1/ob.mass;hit.other=[ob.vx||0,ob.vy||0,ob.vs||0]
        }
        hit.before=dot3(velocity(hit),n);
        hit.goal=hit.e*max(0,-hit.before-.55);
        hit.me=normalMass(n,r,hit.inv);
        let gap=hit.gap*(1-hit.inv*hit.me);
        if(ob?.strength>0&&road.yieldObstacle&&hit.before<0&&!hit.other){
          // Spend a finite amount in plastic bending and local body crush.
          // Only the remaining closing velocity can entrain the freed mass.
          // Resolve v_after² = v_before² - 2W/m at the contact patch.
          hit.share=kind==='rail'?.34:kind==='end'?.23:.12;
          const cost=ob.strength/(1-hit.share),speed=-hit.before;
          const left=speed*speed-2*cost/hit.me;
          if(left>0){
            const residual=Math.sqrt(left);
            const kg=ob.mass||(kind==='rail'?68:kind==='end'?32:8);
            hit.anchor=2*cost/(speed+residual);
            hit.limit=hit.anchor+residual/(1/hit.me+1/kg);
            hit.goal=0;gap=0
          }
        }
        hit.normal=0;hit.tangent=[0,0,0];
        if(n[1]>.5){onGround=true;floorGap=max(floorGap,gap)}
        else if(gap>wallGap){wallGap=gap;correction[0]=gap*n[0];correction[2]=gap*n[2]}
      }
      // Sequential projected impulses at the contact point. Restitution acts
      // on closing speed only. Tangent impulse is bounded by contact friction.
      for(let pass=0;pass<6;pass++)for(const hit of hits){
        const {n,r}=hit;
        const vn=dot3(velocity(hit),n),jn=cap((hit.goal-vn)*hit.me,-hit.normal,hit.limit-hit.normal);
        if(abs(jn)>.000001){
          impulse(n,r,jn);hit.normal+=jn;
          if(hit.other)hit.other=add(hit.other,n,-jn*hit.inv)
        }
        if(hit.normal<.00001)continue;
        const vel=velocity(hit),along=add(vel,n,-dot3(vel,n)),length=magnitude(along);
        if(length<.00001)continue;
        const t=Vmul(along,1/length);
        let jt=add(hit.tangent,t,-length*normalMass(t,r,hit.inv));
        const friction=hit.normal*hit.mu,mag=magnitude(jt);
        if(mag>friction)jt=Vmul(jt,friction/mag);
        const change=add(jt,hit.tangent,-1);
        impulse(change,r,1);hit.tangent=jt;
        if(hit.other)hit.other=add(hit.other,change,-hit.inv)
      }
      for(const a of hits){
        const closing=-a.before,ob=a.ob;
        let work=.5*a.normal*max(0,closing-a.goal);
        if((a.other||a.share)&&a.normal>.01&&!ob.broken){
          const freed=a.anchor!==undefined&&a.normal>=a.anchor;
          const moving=freed?max(0,a.normal-a.anchor)/a.normal:1;
          const j=Vmul(add(a.tangent,a.n,a.normal),-moving);
          let spent;
          if(a.other){
            spent=work*(a.kind==='rock'?.51:.26);
            work-=spent
          }else if(freed){
            spent=ob.strength;
            work=spent*a.share/(1-a.share)+.5*(a.normal-a.anchor)*max(0,closing-a.anchor/a.me)
          }else{
            if(a.anchor!==undefined)work=a.normal*max(0,closing-.5*a.normal/a.me);
            spent=work*(1-a.share);work-=spent
          }
          if(a.other||spent>20||freed)
            road.yieldObstacle(ob,c.s+a.r[2]/max(.37,1-curve*c.x),ob.side||side,spent,j[0],j[2],j[1])
        }
        if(a.normal<1||closing<.5)continue;
        // The skid plate can scrape the crown of a rut. Friction already
        // consumed that energy, so reserve body damage for a harder strike.
        if(work>(a.kind==='floor'&&g?370:25)){
          c.hitKind=a.kind;c.hitX=c.x+a.r[0];c.hitS=c.s+a.r[2];c.hitY=this.y+a.r[1];
          c.dent(a.p,work,this.basis.map(axis=>dot3(axis,a.n)));
          if(work>26000)this.flash=max(this.flash,cap(work/160000,.46,1.6))
        }
      }
      // Split positional correction only removes overlap. It cannot change
      // the heading, supply a launch impulse or set a target exit velocity.
      const split=wallGap>.035?.0315/wallGap:.9;
      c.x+=correction[0]*split;c.s=cap(c.s+correction[2]*split,0,road.lengthMeters);
      this.y+=max(0,floorGap-.0008)*.81;
      return onGround
    }
    step(c,dt,road,g,lane){
      const v0=Math.hypot(this.v[0],this.v[2]),yaw0=c.yaw,travel=Math.atan2(this.v[0],this.v[2]);
      const reach=2.56+dt*(v0+1);
      const close=abs(c.x)+reach>(lane.width||5.02)||road.looseOnRoad&&
        road.obstacles(c.s,c.x).some(ob=>ob.mass&&abs(c.x-ob.x)<reach+ob.radius+1);
      const count=close?max(4,Math.ceil((v0+2.45*magnitude(this.inertia(this.L)))*dt/.082)):c.crashing?3:1;
      const h=dt/count;
      // Planted roots are at least 6.8 m from the road centre. Query once
      // per tick when close to a verge, covering the car, lean and travel.
      this.nearTrees.length=0;
      if(close&&road.trunks){
        const p=at(lane,c.x);
        road.trunks(p[0],p[2],4+2*dt*(v0+2),this.nearTrees)
      }
      this.flash=max(0,this.flash-dt);
      let ground=false;
      for(let j=0;j<count;j++){
        road.stepObstacles?.(h);
        const curvature=lane.curvature||0;
        this.tyres(c,h,g,this.inertia(this.L),lane,road);
        if(close){
          this.oldS=c.s;this.oldX=c.x;this.oldY=this.y;this.oldBasis=this.basis
        }
        const ds=this.v[2]*h/max(.45,1-curvature*c.x);
        c.s=cap(c.s+ds,0,road.lengthMeters);
        c.x+=h*this.v[0];this.y+=h*this.v[1];
        if((c.s===0&&this.v[2]<0)||(c.s===road.lengthMeters&&this.v[2]>0))this.v[2]=this.v[0]=0;
        const omega=this.inertia(this.L),rate=magnitude(omega),a=-ds*curvature;
        const axis=rate>1e-10?Vmul(omega,1/rate):[0,1,0];
        const co=cos(a),si=sin(a);
        const frame=p=>[co*p[0]+si*p[2],p[1],co*p[2]-si*p[0]];
        this.basis=this.basis.map(p=>frame(axisSpin(p,axis,h*rate)));
        this.L=frame(this.L);this.v=frame(this.v);
        const [r,u,f]=this.basis;
        c.yaw=Math.atan2(f[0],f[2]);
        if(close||u[1]<.94||this.y<.516||abs(f[1])>.107||abs(r[1])>.12||c.crashing)
          ground=this.collide(c,lane,road,g,h,close)||ground;
        this.air=c.grounded||ground?0:this.air+h
      }
      const [x,y,f]=this.basis;
      const pitch=Math.asin(cap(f[1],-1,1)),roll=Math.atan2(-x[1],y[1]);
      const d=this.y-baseY-planeHeight(c.x);
      const horiz=Math.hypot(this.v[0],this.v[2]),a=sin(c.yaw),b=cos(c.yaw);
      c.vLat=this.v[0]*b-this.v[2]*a;c.longSpeed=this.v[0]*a+this.v[2]*b;
      const forward=c.longSpeed<0?-1:1;
      c.speed=forward*horiz;
      c.course=horiz<1e-6?c.yaw:Math.atan2(forward*this.v[0],forward*this.v[2]);
      const slip=horiz<.06?0:wrap(c.yaw-c.course);
      c.slide=slip;
      c.turn=c.yawRate=this.inertia(this.L)[1];
      if(cos(c.yaw)*c.direction<-.16)c.direction*=-1;
      const airborne=this.air>.085&&d>.12;
      const violent=this.flash>0||airborne||y[1]<.86;
      if(violent&&!c.crashing&&c.impactBlend<=0){
        c.crashTime=0;c.crashHeading=(lane.heading||0)+(v0>1?travel:yaw0);
        c.crashSide=sign(c.x)||1;c.crashDirection=cos(yaw0)<0?-1:1;
      }
      c.crashing=violent;
      c.impactBlend=cap(c.impactBlend+(violent?dt/.12:-dt/.65));
      if(violent||c.impactBlend>0)c.crashTime+=dt;
      c.heave=violent?0:d;c.pitch=violent?0:pitch;c.roll=violent?0:roll;
      c.lift=violent?d:0;c.tumbleRoll=violent?roll:0;c.tumblePitch=violent?pitch:0;
      if(ground&&y[1]<.70&&horiz<.09&&abs(this.v[1])<.14&&magnitude(this.inertia(this.L))<.17)this.quiet+=dt;
      else this.quiet=0;
      if(this.quiet>.5)c.wrecked=true;
    }
  }
  globalThis.Car=Car;
})();
