  // A bent corner follows the tyre that is drawn. All offsets before b.offset
  // are in vehicle axes, relative to the centre of mass. Positive spring
  // stroke raises the centre along body up. Keep the intact solver hot.
  function bent(c,w,i){
    const h=c.structure.hubs,k=i*3;
    return w.hubDamage||w.set||w.camberBias||w.knuckle[0]||w.knuckle[1]||w.knuckle[2]||h[k]||h[k+1]||h[k+2]
  }
  function cornerMap(w){
    return w.contact||(w.contact={active:true,lanes:[0,0,0],local:[0,0,0],normal:[0,1,0],samples:new Float64Array(7*5)})
  }
  function openPatch(w,m,lost=false){
    m.type=lost?'lost':'air';m.grip=0;m.lanes.fill(0);
    w.load=w.slip=w.scrub=w.sideSpeed=w.watts=w.kappa=0;
    w.patchLocal=w.patchNormal=null;
    if(lost){m.reach=false;m.gap=null;w.travel=w.grip=0}
  }
  const traction=w=>w.contact?.active?w.contact.grip:1;
  // Band coordinates, from negative to positive axle. The last two points
  // on either side run down the rounded shoulder onto the sidewall.
  const bands=[-.50,-.464,-.38,0,.38,.464,.50];
  const shoulders=[.061,.012,.0015,0,.0015,.012,.061];
  const arc=[0,-.14,.14,-.28,.28,-.42,.42,-.56,.56].map(t=>[cos(t),sin(t)]);
  function patchBed(c,b,g,x,z){
    if(c.off)return b.terrain(x,c.runout+z);
    const s=c.s+z;
    if(abs(x)>6.35)return outside(s,x);
    const p=roadSurface(s,x,g);
    coating.contact(p,s,x,g,c.speed);
    return outside(s,x,p.height)
  }
  function readPatch(c,b,w,i,g,kit,dt){
    const m=cornerMap(w),r=b.arms[i],h=c.structure.hubs,k=i*3,kn=w.knuckle;
    const x=w.x+w.set+h[k]+kn[0],y=kit.radius-baseY-c.ride+h[k+1]+kn[1],z=w.z+h[k+2]+kn[2];
    const [right,up,forward]=b.basis,d=w.hubDamage,side=sign(w.x);
    const lo=-.08/kit.damp*(1-.62*d*d),hi=.113/kit.damp;
    const seat=kit.radius-.348-.035-c.ride,prior=cap(w.compression-seat,lo,hi);
    const cs=cos(w.steer),sn=sin(w.steer),ca=cos(w.camberBias),sa=sin(w.camberBias);
    const spin=w.angle+(w.bendAngle||0),cy=cos(spin),cz=sin(spin);
    const crush=smooth(.18,.95,d),a=m.samples;
    m.active=true;
    w.shiftH=(w.shiftH||0)+cap(-(w.shiftH||0),-.36*dt,.36*dt);
    // Smooth the arrival of a new layer. Removing it never creates
    // support above the actual bed.
    const shim=min(0,w.shiftH);
    let nx=0,nz=0;
    const X=c.x+right[0]*x+up[0]*y+forward[0]*z,Z=right[2]*x+up[2]*y+forward[2]*z;
    const off=c.off,far=off&&b.y+right[1]*x+up[1]*y+forward[1]*z-b.terrain(X,c.runout+Z)>1.6;
    if(off&&!far)[nx,nz]=b.gradient(X,c.runout+Z);
    else if(!off&&abs(X)<5.95)nx=-.012*sign(X)+w.slope;
    const norm=1/Math.hypot(1,nx,nz),proj=v=>(v[1]-v[0]*nx-v[2]*nz)*norm;
    const nr=proj(right),nu=proj(up),nf=proj(forward);
    const lateral=nr*cs-nf*sn,tilt=abs(lateral*ca-nu*sa);
    let qy=-(lateral*sa+nu*ca),qz=-(nr*sn+nf*cs);
    const len=Math.hypot(qy,qz);
    if(len<1e-6){qy=-1;qz=0}else{qy/=len;qz/=len}
    // The kink rotates with the rim. Support can move out to either lip
    // when the deepest part passes underneath the axle.
    let by=qy,bz=qz,dent=0,best=-Infinity;
    if(crush&&cy*qy+cz*qz>.24){
      for(const [co,si] of arc){
        const u=qy*co-qz*si,v=qz*co+qy*si;
        const t=crush*smooth(.72,.985,u*cy+v*cz);
        const reach=kit.radius*co-.058*t*(qy*cy+qz*cz);
        if(reach>best){best=reach;by=u;bz=v;dent=t}
      }
    }
    const vertical=up[1]>.44&&!far,fall=far||!vertical;
    const full=kit.radius+.008;
    let peak=-Infinity,win=3;
    // One broad test in high flight. Close to the road, cast each band
    // separately into the current height field, including the snow ledger.
    for(let j=far?3:0;j<=(far?3:6);j++){
      const axial=bands[j]*kit.width,ax=axial-side*.021*dent*smooth(-.058,.126,axial*side);
      const rad=full-shoulders[j],dy=by*rad-.058*cy*dent,dz=bz*rad-.058*cz*dent;
      const lat=ca*ax+sa*dy;
      const px=x+cs*lat+sn*dz,py=y-sa*ax+ca*dy,pz=z-sn*lat+cs*dz;
      const rx=right[0]*px+up[0]*py+forward[0]*pz,ry=right[1]*px+up[1]*py+forward[1]*pz,rz=right[2]*px+up[2]*py+forward[2]*pz;
      const bed=patchBed(c,b,g,c.x+rx+up[0]*prior,rz+up[2]*prior);
      const need=bed-b.y-ry;
      const t=5*j;a[t]=need;a[t+1]=px;a[t+2]=py;a[t+3]=pz;a[t+4]=bed;
      if(need>peak){peak=need;win=j}
    }
    // A slack belt extends 8 mm. Compress the rubber progressively before
    // loading the spring. A positive gap at full droop always opens it.
    const strokeFor=h=>vertical?cap((h+shim-.008*smooth(0,.036,h+shim-up[1]*lo))/up[1],lo,hi):lo;
    const t=5*win,px=a[t+1],py=a[t+2],pz=a[t+3];
    const rx=right[0]*px+up[0]*py+forward[0]*pz,rz=right[2]*px+up[2]*py+forward[2]*pz;
    let stroke=strokeFor(peak),bed=a[t+4];
    if(vertical&&abs(stroke-prior)*(abs(up[0])+abs(up[2]))>.0005){
      bed=patchBed(c,b,g,c.x+rx+up[0]*stroke,rz+up[2]*stroke);
      peak+=bed-a[t+4];stroke=strokeFor(peak)
    }
    m.gap=max(0,up[1]*lo-peak);m.reach=!fall&&peak+shim>=up[1]*lo;
    w.travel=!m.reach?lo-.001:cap((peak+shim-.008*smooth(0,.036,peak+shim-up[1]*lo))/up[1],lo,.205);
    w.compression=stroke+seat;
    m.x=px;m.z=pz;m.y=bed;m.s=c.s+rz+up[2]*stroke;m.across=c.x+rx+up[0]*stroke;
    r[0]=m.across-c.x;r[1]=bed-b.y;r[2]=m.s-c.s;
    m.local[0]=px;m.local[1]=cm+(r[1]-right[1]*px-forward[1]*pz)/(vertical?up[1]:1);m.local[2]=pz;
    m.normal[0]=nr;m.normal[1]=nu;m.normal[2]=nf;
    m.heading=Math.atan2(right[0]*sn+forward[0]*cs,right[2]*sn+forward[2]*cs);
    m.radius=max(.18,kit.radius-.058*dent*(qy*cy+qz*cz));
    if(!m.reach){openPatch(w,m);return}
    const pad=.019+.005*cap(1-w.pressure/kit.kPa);
    const cover=j=>cap(1-(a[t]-a[j*5])/pad);
    const l=m.lanes;
    l[0]=max(cover(2),.48*cover(1));l[1]=cover(3);l[2]=max(cover(4),.48*cover(5));
    const fraction=(l[0]+l[1]+l[2])/3;
    const flank=tilt>.76||win===0||win===6;
    m.type=flank?(d>.76&&tilt>.88?'rim':'sidewall'):fraction<.68||tilt>.22?'edge':'tread';
    // Use the pressure centroid on continuous tread. Keep the winning
    // point on an edge, so a rut or a ledge cannot lend support across air.
    if(m.type==='tread'){
      const weights=l[0]+l[1]+l[2],tread=j=>(a[10+j]*l[0]+a[15+j]*l[1]+a[20+j]*l[2])/weights;
      const mx=tread(1),mz=tread(3),my=m.local[1]-cm+(nr*(px-mx)+nf*(pz-mz))/max(.22,nu);
      const ox=right[0]*mx+up[0]*my+forward[0]*mz,oz=right[2]*mx+up[2]*my+forward[2]*mz;
      const height=patchBed(c,b,g,c.x+ox,oz);
      if(abs(height-bed)<.008){
        m.x=m.local[0]=mx;m.z=m.local[2]=mz;m.y=height;
        m.s=c.s+oz;m.across=c.x+ox;
        r[0]=ox;r[1]=height-b.y;r[2]=oz;
        // The clamp plane stays on the highest supporting band.
        m.local[1]=cm+my
      }
    }
    if(flank)l.fill(0);
    m.grip=flank?0:cap(Math.sqrt(fraction)*(1-.84*tilt*tilt)*(1-.46*d*d)*(1-.35*dent));
    w.patchLocal=m.local;w.patchNormal=m.normal
  }
  // Re-evaluate after integration, including a break on the very last
  // collision substep. This read cannot apply a second impulse or acquire
  // a load before the next solver step.
  function finishPatches(c,b,g){
    let n=0;
    for(let i=0;i<4;i++){
      const w=c.wheels[i];
      if(w.lost)openPatch(w,cornerMap(w),true);
      else if(c.damage>0||bent(c,w,i)){
        readPatch(c,b,w,i,g,c.kit,0);
        if(!w.load)openPatch(w,w.contact)
      }
      if(w.load>0)n++
    }
    c.grounded=n
  }
