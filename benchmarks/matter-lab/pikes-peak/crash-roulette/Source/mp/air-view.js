// Fixed horizontal axes at the departure station. runout is measured along
// that tangent, independent of any switchbacks or changing road cambers.
function fallLane(c,run=c.runout){
 const lane=road(c.s),a=lane.heading,x=Math.cos(a),z=Math.sin(a);
 lane.right=[x,0,z];lane.d=[z,0,-x];
 lane.bank=lane.grade=lane.curvature=0;
 lane.p=Vadd(lane.p,Vmul(lane.d,run));
 return lane
}
// Solver rotation order is Y(yaw) X(-pitch) Z(-roll). A nose-vertical
// crossing flips two Euler angles even though the car only turns a few degrees.
function attitude(c){
 const h=c.yaw*.5,p=-.5*(c.pitch+(c.tumblePitch||0)),r=-.5*(c.roll+(c.tumbleRoll||0));
 const C=Math.cos(h),S=Math.sin(h),a=Math.cos(p),b=Math.sin(p),d=Math.cos(r),e=Math.sin(r);
 return [C*b*d+S*a*e,S*a*d-C*b*e,C*a*e-S*b*d,C*a*d+S*b*e]
}
function mixAttitude(out,a,b,t){
 const A=attitude(a),B=attitude(b);
 let d=dot3(A,B)+A[3]*B[3],s=d<0?-1:1;
 const ang=Math.acos(lim(Math.abs(d))),sin=Math.sin(ang);
 const u=sin>1e-7?Math.sin((1-t)*ang)/sin:1-t,v=s*(sin>1e-7?Math.sin(t*ang)/sin:t);
 const [x,y,z,w]=A.map((n,i)=>u*n+v*B[i]);
 const pitch=Math.asin(lim(2*(y*z-w*x),-1,1));
 let yaw=Math.atan2(2*(x*z+y*w),1-2*(x*x+y*y)),roll=Math.atan2(-2*(x*y+w*z),1-2*(x*x+z*z));
 if(Math.abs(Math.cos(pitch))<1e-7){yaw=2*Math.atan2(y,w);roll=0}
 out.yaw=axangle(yaw);
 out.pitch=out.crashing?0:pitch;out.roll=out.crashing?0:roll;
 out.tumblePitch=out.crashing?pitch:0;out.tumbleRoll=out.crashing?roll:0
}
