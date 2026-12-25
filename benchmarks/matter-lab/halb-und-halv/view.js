// Step parallel to the front of the counter, keeping the same depth.
// The nominal stance has the same slight right-handed offset as v3.
function chefView(cm,aspect,spread=0,stance=0){
 const portrait=aspect<=1.15,short=Math.min(aspect,1);
 const cmPerUnit=5.5,boardHeight=91,eyeOffset=11,reach=64;
 const center=[portrait?0:-.181,.255,0];
 const dx=reach*sin(.195)+stance,dz=reach*cos(.195);
 const az=Math.atan2(dx,dz),horizontal=Math.hypot(dx,dz);
 const above=cm-eyeOffset-boardHeight-center[1]*cmPerUnit;
 const elev=Math.atan2(above,horizontal),dist=Math.hypot(horizontal,above)/cmPerUnit;
 const look=mul(RY(az),RX(-elev)),E=apply(look,[0,0,dist]),eye=E.map((x,i)=>x+center[i]);
 const frame=(portrait?5.64:5.38)*(1+.15*spread)/short;
 const crop=dist/frame;
 const view=mul(makeViewProj(E,aspect),T(...center.map(x=>-x)));
 return {dist,elev,az,center,look,eye,view,short,crop,VP:mul(S(crop,crop,1),view)};
}
// Use the very same piece for the table and close-up. In camera space, the
// upright starting pose is Rx(elevation) Ry(yaw - azimuth). This permits
// independent tumbling without orbiting the kitchen or changing the cut.
function raisedLoaf(camera,s){
 const {elev,az,center,look,eye,dist,crop,short}=camera;
 const {panX,panY,angle,rx,ry,lift,zoom,midY}=s;
 const from=apply(mul(RX(elev),RY(-az)),[(s.px||0)-center[0],midY-center[1],s.pz||0]);
 const lens=mix(crop,zoom,lift),distance=lens*mix((dist-from[2])/crop,(3.99+.98*area(short-.71,.29))/(short*zoom),lift);
 const x=mix(from[0],panX,lift),y=mix(from[1],panY,lift)+.105*sin(Math.PI*lift);
 const m=mul(T(...eye),look,T(x,y,-distance),RX(mix(elev,rx,lift)),RY(angle-az+ry*lift),T(0,-midY,0));
 return {m,lens};
}
// Unproject one viewing ray and compare it with the actual top and underside.
// The spaces in a pretzel and the empty corners of the board shouldn't be clickable.
function onPastry(k,x,y,b,angle,px=0,pz=0){
 const a=k.at(x,y,b.peak+.035),c=k.at(x,y,0);
 a[0]-=px;a[2]-=pz;c[0]-=px;c[2]-=pz;
 const p=apply(RY(-angle),a),q=apply(RY(-angle),c);
 for(let n=0;n<=340;n++){
   const t=n/340,i=Math.round((mix(p[0],q[0],t)+1)*128),j=Math.round((mix(p[2],q[2],t)+1)*128);
   if(i<0||i>256||j<0||j>256)continue;
   const h=p[1]*(1-t),r=i+j*N;
   if(b.top[r]>b.bottom[r]&&h>=b.bottom[r]&&h<=b.top[r]+.022)return true
 }
 return false
}
