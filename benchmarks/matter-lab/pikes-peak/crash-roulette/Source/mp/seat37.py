"""Fixed-step driver seat. Exterior onboard cameras stay rigid on the sprung body."""
def apply(s):
    def change(old,new):
        nonlocal s
        assert s.count(old)==1, old
        s=s.replace(old,new)
    marker='function rig(car,cam,gravel,time){'
    change(marker,'''// Head displacement relative to the sprung cabin. Update only the viewed
// car, at simulation cadence, then sample the same two poses as the body.
let head37;
function seatStep37(c,dt){
 let b=head37;
 if(c.crashing||c.wrecked||c.off){head37=null;return}
 const h=c.heave+.30*c.roll+.09*c.pitch-.012*Math.abs(c.x);
 if(!b||b.w!==c.wheels||Math.abs(c.s-b.s)>2||Math.abs(c.x-b.x)>2||Math.abs(h-b.last[0])>.12){
  head37={w:c.wheels,s:c.s,x:c.x,last:[h,c.pitch,c.roll],rate:[0,0,0],v:[0,0,0,0,0],q:[0,0,0,0,0],prev:[0,0,0,0,0]};return
 }
 b.s=c.s;b.x=c.x;
 for(let i=0;i<5;i++){
  const q=b.prev[i]=b.q[i],k=i===0?32:22;
  let v=b.v[i]+dt*(-k*k*q-1.46*k*b.v[i]);
  if(i<3){
   const m=i===0?h:i===1?c.pitch:c.roll,r=(m-b.last[i])/dt;
   v-=.78*(r-b.rate[i]);b.rate[i]=r;b.last[i]=m
  }else v-=dt*((i===3?c.ay:c.ax)||0);
  const a=i===2?.028:.02,p=q+dt*v;
  b.q[i]=lim(p,-a,a);b.v[i]=p===b.q[i]?v:0
 }
}
'''+marker)
    anchor='     renderer.dust.tick(rr.active?rr.focus:car,'
    change(anchor, '     if(cam.mode===7&&!cam.drone&&!(rr.active&&(rr.view||sky33.on)))seatStep37(rr.active?rr.focus:car,dt);else head37=null;\n'+anchor)
    change(''' const v=lim(Math.abs(car.speed)/55),w=(cam.photoGravel??gravel)?.019:.004;
 const wobble=(w*v*Math.sin(time*55)+car.impact*.092*Math.sin(time*72));''',''' const v=lim(Math.abs(car.speed)/55);
 let bank37=0;''')
    change('''  eye=Vadd(p,Vadd(Vmul(x,-.38),Vadd(Vmul(y,height+wobble*.09),Vmul(f,seat+advance))));
  aim=Vnorm(Vadd(f,Vmul(y,-tilt)));''','''  const b=head37&&head37.w===(car.viewOwner||car).wheels&&!car.crashing&&!car.wrecked&&!car.off?head37:null;
  const lag=i=>b?lerp(b.prev[i],b.q[i],car.presentPhase??1):0;
  const dx37=lag(3),dz37=lag(4);
  bank37=lag(2)+.54*dx37;
  eye=Vadd(p,Vadd(Vmul(x,-.38+dx37),Vadd(Vmul(y,height+lag(0)),Vmul(f,seat+advance+dz37))));
  aim=Vnorm(Vadd(f,Vmul(y,-tilt+lag(1)-.46*dz37)));''')
    change('cross3(aim,mounted?y:[0,1,0])','cross3(aim,bank37?Vadd(y,Vmul(x,bank37)):mounted?y:[0,1,0])')
    change('.45+wobble*.24','.45')
    change('.41+wobble*.23','.41')
    change('(hood?1.31:.51)+wobble','hood?1.31:.51')
    change("(cam.raise||0)+w*v*Math.sin(time*55)*recover-distance*slope","(cam.raise||0)-distance*slope")
    return s
