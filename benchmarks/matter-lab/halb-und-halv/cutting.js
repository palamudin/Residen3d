// Knife coordinates use +Z towards the handle. All distances are in 55 mm units.
// The board, the view, and the pastry each have their own frame.
function cuttingFrame(s){
 const theta=s.angle-s.yaw;
 return {theta,nx:cos(theta),nz:sin(theta),d:s.d}
}
function worldBladePoint(s,along,y){
 const c=cos(s.yaw),t=sin(s.yaw);
 return [s.px+c*s.d+t*along,y,s.pz-t*s.d+c*along]
}
function activeKnife(s){
 const xyz=worldBladePoint(s,.18+s.stroke,Math.max(0,s.blade));
 return mul(T(...xyz),RY(s.yaw),S(.845,.846,.98))
}
function knifePose(s){
 if(s.drop===1)return activeKnife(s);
 const t=s.drop,a=s.slide,rest=1-t;
 const [x,y,z]=worldBladePoint(s,.18+s.stroke,Math.max(0,s.blade));
 const pos=T(mix(1.239+3.12*a,x,t),mix(.052-.14*a,y,t)+.68*sin(t*Math.PI),mix(-.852+1.85*a,z,t));
 return mul(pos,RY(mix(.251-.42*a,s.yaw,t)),RX(-.015*rest),RZ(-1.53*rest),S(.845,.846,.98))
}
// Project the working edge at its actual height to obtain the handle direction.
function strokeAxis(s,project,width,height){
 const a=project(worldBladePoint(s,-.65,s.blade)),b=project(worldBladePoint(s,.65,s.blade));
 const x=(b[0]-a[0])*width,y=(a[1]-b[1])*height,k=Math.hypot(x,y)||1;
 return [x/k,y/k]
}
// A point on the blade is an independent pivot. Swinging the handle keeps the
// chosen point in the same place on the board, even far from the centre.
function swingBlade(yaw,next,d,along){
 const a=next-yaw;
 return [d*cos(a)-along*sin(a),d*sin(a)+along*cos(a)]
}
function slideBlade(yaw,dx,dz){
 return [dx*cos(yaw)-dz*sin(yaw),dx*sin(yaw)+dz*cos(yaw)]
}
function portionPose(s,camera,side){
 const {theta,d}=cuttingFrame(s),pivot=d*.5+side*.447,t=s.slide;
 // At t=0 this is the original pastry transform. Once the blade clears,
 // turn both cut faces toward the guest for a consistent left/right weigh-in.
 const base=mul(T(s.px*(1-t),0,s.pz*(1-t)),RY(mix(s.yaw,camera.az,t)));
 return mul(base,T(pivot+side*.417*t,0,.01*t),RY(.398*side*t),T(-pivot,0,0),RY(theta))
}
