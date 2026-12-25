// Room authority only. Insert in the Surface Shift IIFE before exporting Car.
// Call once per complete fixed step, after individual cars and before imprints.
// A reset replaces the Body, so its previous contact pairs expire automatically.
const peakTouchTimes=new WeakMap();
function peakContacts(cars,tick,hit=()=>{},laneAt=road){
  if(cars.length<2)return 0;
  const zero=()=>[0,0,0];
  const local=(basis,v)=>[dot3(basis[0],v),dot3(basis[1],v),dot3(basis[2],v)];
  const rotate=(axes,v)=>add(add(Vmul(axes[0],v[0]),axes[1],v[1]),axes[2],v[2]);
  const bodies=cars.filter(c=>c.rigid).sort((a,b)=>a.netId-b.netId).map(c=>{
    const b=c.rigid,lane=laneAt(c.s),p=treeFrame(lane,c.x,b.y);
    // Invert scene Z to preserve the solver's right-handed cross products.
    p.center[2]*=-1;
    for(const a of p.axes)a[2]*=-1;
    return {c,b,lane,axes:p.axes,center:p.center};
  });
  // Keep the cheap distant case independent of hull density. Only close pairs
  // need both deformed shells and the world-space inverse inertial tensors.
  function prepare(p){
    if(p.hull)return;
    const world=v=>rotate(p.axes,v);
    p.basis=p.b.basis.map(world);
    p.v=world(p.b.v);p.L=world(p.b.L);p.shift=zero();
    p.hull=p.b.hull.map(v=>rotate(p.basis,v));
    p.normals=p.basis.slice();
    // Tapered bumper ends, windshield, hatch and side glass. The original
    // deformed solver probes determine all support distances.
    for(const side of [0,13]){
      for(const [a,b] of [[0,1],[5,6]]){
        p.normals.push(cross3(Vsub(p.hull[side+b],p.hull[side+a]),p.basis[1]));
      }
      p.normals.push(cross3(Vsub(p.hull[side+9],p.hull[side+5]),p.basis[2]));
    }
    for(const [a,b] of [[0,2],[2,10],[7,8]])
      p.normals.push(cross3(Vsub(p.hull[b],p.hull[a]),p.basis[0]));
  }
  const omega=(p,L)=>rotate(p.basis,local(p.basis,L).map((v,i)=>v/moment[i]));
  const atPoint=(p,r)=>add(p.v,cross3(omega(p,p.L),r));
  const relative=h=>Vsub(atPoint(h.b,h.rb),atPoint(h.a,h.ra));
  function inverse(p,r,n){
    const k=cross3(r,n);
    return 1/mass+dot3(k,omega(p,k))
  }
  const effective=(h,n)=>1/(inverse(h.a,h.ra,n)+inverse(h.b,h.rb,n));
  function impulse(h,j){
    h.a.v=add(h.a.v,j,-1/mass);h.b.v=add(h.b.v,j,1/mass);
    h.a.L=add(h.a.L,cross3(h.ra,j),-1);h.b.L=add(h.b.L,cross3(h.rb,j))
  }
  function contact(a,b,d){
    prepare(a);prepare(b);
    let depth=Infinity,normal,lo,hi;
    // Project both shells on face normals and edge axes. Track the least
    // translation separating the two bodies. Test dominant axes first.
    const axes=[...a.normals,...b.normals];
    for(const x of a.basis)for(const y of b.basis)axes.push(cross3(x,y));
    // On the road the two aligned crash beams engage. Their crash load must
    // not take the slope of the bonnet as a ramp, even at high closing speeds.
    const up=Vnorm(add(a.axes[1],b.axes[1]));
    const engaged=abs(dot3(up,d))<.22&&dot3(up,a.basis[1])>.95&&dot3(up,b.basis[1])>.95;
    for(const candidate of axes){
      const axis=engaged?add(candidate,up,-dot3(candidate,up)):candidate;
      const l=magnitude(axis);
      if(l<1e-7)continue;
      const n=Vmul(axis,(dot3(axis,d)<0?-1:1)/l);
      let A=-Infinity,B=Infinity;
      for(const v of a.hull)A=max(A,dot3(v,n));
      for(const v of b.hull)B=min(B,dot3(v,n));
      const overlap=A-B-dot3(n,d)+.012;
      if(overlap<=0)return;
      if(overlap<depth-.0005){
        depth=overlap;normal=n;lo=A;hi=B
      }
    }
    if(!normal)return;
    const n=normal;
    const u=Vnorm(cross3(n,abs(n[1])>.86?[0,0,1]:[0,1,0])),v=cross3(u,n);
    // A narrow front hitting a long side must apply its force near the
    // nose's footprint. Average the intersection of the two support patches.
    function span(p,dir,plane,sign){
      let l=Infinity,r=-Infinity;
      for(const x of p.hull){
        if(sign*(plane-dot3(x,n))>.145)continue;
        const t=dot3(x,dir);
        l=min(l,t);r=max(r,t)
      }
      return [l,r]
    }
    function center(t){
      const [a0,a1]=span(a,t,lo,1),[b0,b1]=span(b,t,hi,-1),o=dot3(d,t);
      const mid=.5*(max(a0,b0+o)+min(a1,b1+o));
      // A low bumper spreads impact through the rails. Limit its lever
      // arm when the cars are upright and level with one another.
      return t===v&&abs(dot3(v,a.basis[1]))>.93&&abs(dot3(v,b.basis[1]))>.93&&abs(o)<.28
        ?cap(mid,.5*o-.115,.5*o+.115):mid
    }
    const ra=add(add(Vmul(n,.5*(lo+hi+dot3(n,d))),u,center(u)),v,center(v));
    const h={a,b,ra,rb:Vsub(ra,d),n,depth,j:0,drag:zero()};
    h.initial=relative(h);
    h.closing=max(0,-dot3(h.initial,n));
    h.target=max(0,h.closing-.45)*(.065+.155/(1+h.closing*.17));
    h.mass=effective(h,n);
    return h
  }
  const pairs=[];
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
    const a=bodies[i],b=bodies[j],d=Vsub(b.center,a.center);
    if(dot3(d,d)>5.25**2)continue;
    const h=contact(a,b,d);
    if(h)pairs.push(h)
  }
  if(!pairs.length)return 0;
  // Projected impulses include the changing velocities of both cars in
  // every pass, including when a third driver hits an existing pair.
  for(let pass=0;pass<7;pass++)for(const h of pairs){
    const {a,b,n}=h;
    const delta=max(-h.j,(h.target-dot3(relative(h),n))*h.mass);
    h.j+=delta;
    if(abs(delta)>1e-6)impulse(h,Vmul(n,delta));
    if(h.j>.0001){
      const velocity=relative(h);
      const skid=add(velocity,n,-dot3(velocity,n)),speed=magnitude(skid);
      if(speed>.00001){
        let next=add(h.drag,skid,-effective(h,Vmul(skid,1/speed)));
        const friction=.23*h.j,l=magnitude(next);
        if(l>friction)next=Vmul(next,friction/l);
        impulse(h,Vsub(next,h.drag));h.drag=next
      }
    }else if(dot3(h.drag,h.drag)>0){impulse(h,Vmul(h.drag,-1));h.drag=zero()}
    // Separate positions without injecting a launch velocity.
    const overlap=min(1.22,h.depth-.001)-dot3(Vsub(b.shift,a.shift),n);
    if(overlap>0){
      a.shift=add(a.shift,n,-.4*overlap);b.shift=add(b.shift,n,.4*overlap)
    }
  }
  function dent(p,r,n,work){
    const {b,c}=p;
    const at=local(p.axes,r);
    c.hitKind='car';c.hitX=c.x+at[0];c.hitS=c.s+at[2]/max(.45,1-p.lane.curvature*c.x);
    c.hitY=b.y+at[1];
    c.dent(local(p.basis,r),work,local(p.basis,n));
    if(work>26000)b.flash=max(b.flash,cap(work/160000,.46,1.6))
  }
  const events=[];
  for(const h of pairs){
    if(h.j<=1)continue;
    const {a,b,n}=h;
    for(const p of [a,b])if(p.c.wrecked&&h.j>140){p.c.wrecked=false;p.b.quiet=0}
    if(h.closing<.5)continue;
    const normal=.5*h.j*max(0,h.closing-h.target);
    const drag=max(0,-.5*dot3(h.drag,add(h.initial,relative(h))));
    const work=normal+min(.25*normal,.12*drag);
    if(work<=50)continue;
    dent(a,h.ra,Vmul(n,-1),work/2);dent(b,h.rb,n,work/2);
    let times=peakTouchTimes.get(a.b);
    if(!times)peakTouchTimes.set(a.b,times=new WeakMap());
    const previous=times.get(b.b)??-Infinity;
    if(tick-previous>12)events.push([a.c,b.c,h.closing,work]);
    times.set(b.b,tick)
  }
  for(const p of bodies)if(p.hull){
    const {c,b}=p;
    const [dx,dy,dz]=local(p.axes,p.shift);
    c.s=cap(c.s+dz/max(.45,1-p.lane.curvature*c.x),0,laneAt.lengthMeters);
    c.x+=dx;b.y+=dy;
    b.v=local(p.axes,p.v);b.L=local(p.axes,p.L);
    const cs=cos(c.yaw),sn=sin(c.yaw),speed=Math.hypot(b.v[0],b.v[2]);
    c.longSpeed=b.v[0]*sn+b.v[2]*cs;c.vLat=b.v[0]*cs-b.v[2]*sn;
    const sign=c.longSpeed<0?-1:1;
    c.speed=sign*speed;c.course=speed<1e-6?c.yaw:Math.atan2(sign*b.v[0],sign*b.v[2]);
    c.slide=speed<.06?0:axangle(c.yaw-c.course);
    c.turn=c.yawRate=b.inertia(b.L)[1];
    const d=b.y-baseY-planeHeight(c.x);
    if(c.crashing)c.lift=d;else c.heave=d;
    if(c.structure.dirty){c.structure.flush();b.hull=contactShell(c.structure.delta)}
  }
  for(const event of events)hit(...event);
  return events.length
}
