  // WOT table columns are crank rpm, Nm and fraction of rated boost.
  // Tuned for this simulation. Speed limits belong to the engine; physical
  // gear reduction stays fixed. All transients advance on the physics tick.
  function motor(name,idle,launch,inertia,pedal,tip,drag,boostBar,lag,curve){
    const limit=curve[curve.length-1][0],turbo=lag>0,blower=boostBar>0&&!turbo;
    let peakKw=0,peakNm=0;
    for(let j=1;j<curve.length;j++){
      const [r,t]=curve[j-1],[s,u]=curve[j],m=(u-t)/(s-r);
      // On a linear torque segment power can peak between samples.
      const x=m<0?cap(.5*(r-t/m),r,s):s;
      peakKw=max(peakKw,x*(t+(x-r)*m)*Math.PI/30000);
      peakNm=max(peakNm,t,u)
    }
    return Object.freeze({name,idle,launch,inertia,pedal,tip,drag,boostBar,lag,
      turbo,blower,limit,curve:Object.freeze(curve.map(Object.freeze)),peakKw:Math.round(peakKw),peakNm})
  }
  const engines=Object.freeze([
    motor('2.0 I4',980,2750,.16,.042,-.15,.71,0,0,
      [[980,116],[1800,151],[3100,182],[4300,197],[5100,226],[6200,245],[7350,237],[8050,210]]),
    motor('2.0 I4 Turbo',1040,3050,.185,.053,.06,.82,1.45,.265,
      [[1040,142,0],[1800,187,.04],[2400,247,.27],[3000,350,.70],[3700,425,1],[4550,418,.98],[5600,392,.91],[6550,361,.81],[7400,299,.66]]),
    motor('3.2 I6',870,2420,.226,.057,-.035,.96,0,0,
      [[870,187],[1800,244],[3050,289],[4250,329],[5100,354],[6100,343],[7020,315],[7750,267]]),
    motor('3.0 I6 Turbo',950,2650,.245,.064,.04,1,1.18,.33,
      [[950,209,0],[1600,281,.12],[2300,402,.55],[3050,508,.94],[3800,535,1],[4950,524,1],[5860,501,.96],[6600,466,.9],[7140,420,.79]]),
    motor('5.0 V8',840,2110,.31,.048,.17,1.28,0,0,
      [[840,320],[1550,398],[2400,465],[3300,514],[4600,565],[5480,547],[6470,510],[7500,416]]),
    motor('4.4 V8 Turbo',810,2010,.336,.069,.08,1.21,1.1,.225,
      [[810,311,0],[1450,431,.19],[2100,620,.70],[2800,735,.96],[3650,760,1],[4600,748,1],[5500,702,.95],[6300,630,.82],[6850,551,.73]]),
    motor('6.2 V8 Supercharged',890,1960,.38,.044,.21,1.47,.84,0,
      [[890,409,.26],[1500,520,.45],[2250,628,.65],[3200,691,.81],[4400,740,.95],[5320,726,1],[6000,682,.99],[6650,595,.96]])
  ]);
  function crank(c,dt,speed){
    const e=c.motorSpec,g=c.gear,d=c.demand=c.throttle*(1+e.tip*(1-c.throttle));
    const shaft=c.top?speed/c.top*e.limit:0;
    // Only positive driven-wheel slip raises revs. A sideways slide by itself
    // must not create boost or spin the engine. Fade into the hard road limit.
    let spin=0;
    for(const w of c.wheels)if(w.load&&!w.lost)spin+=max(0,sign(g)*(w.kappa||0));
    spin=cap(spin*.25-.055,0,.21)*(1-smooth(.76,.96,shaft/e.limit));
    const coupled=c.coupled,shift=c.shiftTime>0;
    const floor=e.idle+(e.launch-e.idle)*d/(1+.52*max(0,g-1));
    const free=!coupled&&!shift;
    // With the clutch open a fuel cut unloads the crank. In gear the
    // rolling wheels still impose shaft speed even on a closed throttle.
    const target=!free?max(floor,shaft*(1+spin)):c.limiter?e.limit-830:
      e.idle+d*(e.limit+250-e.idle);
    const time=coupled?.022+.105*e.inertia:shift?.036:.48*e.inertia;
    c.rpm=cap(chase(c.rpm,target,dt,time),e.idle,e.limit);
    c.limiter=coupled?shaft>=e.limit:free&&c.rpm>=e.limit-(c.limiter?205:0);
    const a=e.curve;
    let i=1;
    while(i<a.length-1&&c.rpm>a[i][0])i++;
    const l=a[i-1],h=a[i],f=(c.rpm-l[0])/(h[0]-l[0]);
    const rated=lerp(l[1],h[1],f);
    let available=rated;
    if(e.boostBar){
      const capBar=lerp(l[2],h[2],f);
      // A compressor driven by the crank responds with the throttle.
      // A turbine needs sustained exhaust flow. A quick gear change retains
      // much more pressure than a full lift. Free revs cannot spool the turbo.
      const goal=capBar*d*(e.blower?1:coupled&&!c.limiter?1:0);
      if(e.turbo){
        const tau=goal>c.boost?e.lag*(1.52-.68*capBar):shift?.42:.146;
        c.boost=chase(c.boost,goal,dt,tau)
      }else c.boost=goal;
      const pressure=.86*e.boostBar;
      available*= (1+pressure*min(capBar,c.boost))/(1+pressure*capBar)
    }
    c.bite=coupled?min(1,c.bite+dt/(.033+c.driveBox.shift*.39)):0;
    const shaftGain=(g<0?c.driveBox.reverseGain:c.driveBox.shaftRatio[g])*(.338/(c.kit?.radius||.338));
    // Reflect the crank inertia through the actual ratio and radius. The
    // contact model limits each wheel's force after the centre split.
    const gain=.925*shaftGain/(1+e.inertia*shaftGain*shaftGain/mass);
    c.capacity=abs(gain)*available/mass;
    c.torque=c.limiter?0:available*d*c.bite;
    c.driveN=max(-mass*5.6,gain*c.torque)*(1-.27*c.damage)
  }
