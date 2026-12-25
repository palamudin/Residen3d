  // Upright damage is driven by the contact's dissipated work, not total
  // vehicle damage or spin rate. Transfer along the end rails reaches
  // both strut towers in a square hit. The opposite corner is unloaded
  // in a glancing side strike. Units are metres, radians and joules.
  function strikeHubs(c,p,J,n){
    if(!n||J<=1350||p[1]>=.42)return;
    const [x,y,z]=p,[nx,ny,nz]=n;
    const low=1-smooth(-.05,.42,y),bias=railBias(x,nx,ny,nz,c.hitKind);
    const fore=smooth(-.67,.67,z),right=smooth(-.64,.64,x);
    const broad=1-smooth(.05,.73,abs(x));
    // A narrow hit on the end of the crash box must travel through it
    // before loading the upright. A wheel-opening hit bypasses that box.
    const stem=c.hitKind==='tree'||c.hitKind==='post'||c.hitKind==='end';
    const box=stem?1-.66*smooth(2.025,2.28,abs(z)):1;
    for(let i=0;i<4;i++){
      const w=c.wheels[i];if(w.lost)continue;
      const side=sign(w.x),end=sign(w.z);
      const span=(side>0?right:1-right)*(end>0?fore:1-fore);
      if(!span)continue;
      const dz=z-w.z,near=1-smooth(.21,1.19,abs(dz));
      const axial=box*abs(nz)*smooth(1.40,2.04,abs(z));
      // The impulse solver merges a flat wall strike at the sill centre.
      // Spread its share to both mounts along that same rocker panel.
      const rocker=.27*abs(nx)*(1-smooth(.56,1.18,abs(z)));
      const path=near*(1-.56*broad)+((.55+.17*broad)*axial+rocker)*(1-near);
      const load=low*span*path*(1-max(0,-side*bias))*(.61+.58*abs(nx)+.32*abs(nz));
      // Initial compliance leaves ordinary scrapes unchanged. The
      // remaining plastic strain accumulates across separate strikes.
      const excess=J*load-2050;
      if(excess<=0)continue;
      if(excess>(w.bendForce||0)){w.bendForce=excess;w.bendAngle=Math.atan2(-nz,-.25-abs(ny))-(w.angle||0)}
      const before=w.hubDamage,d=w.hubDamage=cap(before+excess/(i<2?49900:45200));
      const bend=d-before,k=w.knuckle;
      k[0]=cap(k[0]+bend*(.116*nx-.039*side),-.155,.155);
      k[1]=cap(k[1]+bend*(.083+.058*ny),0,.14);
      k[2]=cap(k[2]+bend*(.194*nz-.036*end*abs(nx)),-.196,.196);
      w.camberBias=cap(w.camberBias+bend*(.31*side-.28*nx+.13*side*ny),-.67,.67);
      const toe=w.toeBias;
      w.toeBias=cap(toe+bend*(.49*nx*cap(dz*2.3,-1,1)-.35*nz*side-.14*side),-.68,.68);
      w.steer+=w.toeBias-toe;
      w.shaft=1-smooth(.36,.86,d);
      if(d>=1){
        c.hubMask|=1<<i;w.lost=true;
        if(w.load>0)c.grounded=max(0,c.grounded-1);
        w.load=w.travel=w.grip=w.slip=w.scrub=w.sideSpeed=w.watts=w.kappa=0;
      }
      c.hubDirty=true
    }
  }
  function fittedShell(c){
    const hull=c.structure.version?contactShell(c.structure.delta):footprint;
    if(!c.hubMask&&!c.wheels.some(w=>w.hubDamage))return hull;
    // Keep the topology used by the post/tree sweeps. Move missing-wheel
    // probes back to the exposed sill, so no invisible tyres support it.
    const out=hull.slice();
    for(let i=0;i<4;i++){
      const w=c.wheels[i],at=hull.length-4+[1,3,0,2][i];
      if(w.lost)out[at]=hull[(i%2)*13+(i<2?3:5)].slice();
      else if(w.hubDamage)out[at]=hull[at].map((v,j)=>v+w.knuckle[j])
    }
    return out
  }
