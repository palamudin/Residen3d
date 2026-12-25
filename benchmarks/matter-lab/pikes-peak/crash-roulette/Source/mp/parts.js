// HT15 attachment groups. Centre, half extents, dissipated work to failure
// (kJ, game tuning), hinge point, flex axis and matching authored mesh IDs.
// The beam cage continues to carry load beneath the removable skins.
const skins=[
 [[0,.46,2.11],[.88,.26,.29],37,[0,.63,1.75],[1,0,0],[341,335,331,332]],
 [[0,.51,-2.12],[.88,.28,.29],35,[0,.67,-1.77],[-1,0,0],[362,363,364,365]],
 [[0,.90,1.59],[.74,.115,.60],72,[0,.98,1.05],[-1,0,0],[333]],
 [[0,1.01,-2.08],[.81,.28,.27],67,[0,1.09,-1.81],[1,0,0],[334,371,373]],
 ...[-1,1].map((s,i)=>[[s*.828,.67,.34],[.091,.39,.55],94,[s*.81,.66,.85],[0,-s,0],[337+2*i,344+i,354+i,376+i,78+i,34+i,36+i,38+i,91+3*i]]),
 ...[-1,1].map((s,i)=>[[s*.823,.69,-.71],[.094,.38,.50],88,[s*.8,.64,-.22],[0,-s,0],[358+2*i,346+i,378+i,84+i,53+i,55+i,57+i,93+3*i]]),
 ...[-1,1].map((s,i)=>[[s*.817,.71,1.35],[.1,.31,.50],46,[s*.80,.88,.91],[0,s,0],[380+i,348+i]])
];
const tearIds=new Uint8Array(394);
skins.forEach((s,i)=>s[5].forEach(k=>tearIds[k]=1+i));
function turnPiece(v,axis,r){
 const co=Math.cos(r);
 return Vadd(Vmul(v,co),Vadd(Vmul(cross3(axis,v),Math.sin(r)),Vmul(axis,dot3(axis,v)*(1-co))))
}
const partVector=(m,v)=>Vadd(Vmul(m[0],v[0]),Vadd(Vmul(m[1],v[1]),Vmul(m[2],v[2])));
function loadSeams(c,p,J,n){
 if(!n||J<1800)return;
 const loads=c.seams||(c.seams=new Float32Array(skins.length+8));
 const bias=railBias(p[0],...n,c.hitKind);
 for(let i=0;i<skins.length;i++){
  const bit=1<<i;if(c.partMask&bit)continue;
  const [o,h,cost]=skins[i];
  const x=Math.max(0,Math.abs(p[0]-o[0])-h[0])/.72;
  const y=Math.max(0,Math.abs(p[1]+.56-o[1])-h[1])/.73;
  const z=Math.max(0,Math.abs(p[2]-o[2])-h[2])/.76;
  const reach=1-x*x-y*y-z*z;
  if(reach<=0)continue;
  const normal=Math.abs(n[i<2?2:i<4?1:0]);
  const work=J*reach*(.78+.22*normal)-1600;
  if(work<=0)continue;
  const q=work/(1000*cost);
  if(i<4){
   // Each full-width part has two mount banks. A single peeled corner
   // travels with the cage until both banks let go. Later hits and the
   // service-lane rewind use the same accumulated fastener loads.
   const j=skins.length+2*i;
   const cross=(i<2?.075:.036)*Math.abs(n[2]);
   const l=loads[j]=Math.min(1,loads[j]+q*(1-(1-cross)*Math.max(0,bias)));
   const r=loads[j+1]=Math.min(1,loads[j+1]+q*(1-(1-cross)*Math.max(0,-bias)));
   loads[i]=Math.min(l,r)+.18*Math.abs(l-r)
  }else loads[i]=Math.min(1,loads[i]+q*(1-Math.max(0,-Math.sign(o[0])*bias)));
  if(loads[i]>=1){
   c.partMask|=bit;
   (c.breakDir??=[])[i]=n.slice();
   // A side pane cannot remain floating in the aperture.
   if(i>=4&&i<=7)c.structure.glass[[1,4,3,6][i-4]]=1
  }
 }
}
function looseWheelPose(car,i){return loosePose(car,i+10)}
function loosePose(c,i){
 const a=c.fragments?.[i];
 if(!a)return null;
 let p=a.p,[right,up,forward]=a.axes;
 if(c.presentPhase!=null&&a.old&&!a.sleep){
  p=p.map((x,k)=>lerp(a.old[k],x,c.presentPhase));
  const back=a.radians*(c.presentPhase-1);
  if(back)[right,up,forward]=a.axes.map(v=>turnPiece(v,a.axis,back))
 }
 return {center:p,right,up,forward}
}
// Once the fasteners fail, carry the component's point velocity, including
// body rotation and wheel spin. Loose parts never feed an impulse back into
// the parent. Their world coordinates survive a hairpin or camera change.
const pickupGroups=[
 ['front_bumper'],['rear_bumper','rear_valance'],['bonnet'],['boot'],
 ['door_L','door_card_FL','mirror_L'],['door_R','door_card_FR','mirror_R'],
 ['door_rear_L','door_card_RL'],['door_rear_R','door_card_RR'],['front_wing_L'],['front_wing_R']
];
function releasedShape(c,i){
 const {id,groups,rest,firstSkin}=VIREK_RIG,d=c.structure.delta;
 const lo=[9,9,9],hi=[-9,-9,-9],points=[];
 for(let j=firstSkin;j<id.length;j++)if(pickupGroups[i].includes(groups[id[j]])){
  for(let k=0;k<3;k++){
   const v=rest[3*j+k]+d[3*j+k];
   lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);
   points.push(v)
  }
 }
 const pivot=Vmul(Vadd(lo,hi),.5);
 for(let k=0;k<points.length;k++)points[k]-=pivot[k%3];
 return {pivot,h:Vmul(Vsub(hi,lo),.5),points:new Float32Array(points)}
}
function pieceStep(c,dt,surface){
 const flags=c.partMask|(c.hubMask<<10);
 if(!flags)return;
 const pieces=c.fragments??=[];
 let frame,axes;
 for(let i=0;i<14;i++){
  if(!(flags&(1<<i)))continue;
  let a=pieces[i];
  if(!a){
   const b=c.rigid;if(!b)continue;
   if(!frame){
    const t=c.off?fallLane(c):surface(c.s),u=Vnorm(cross3(t.right,t.d)),f=Vnorm(t.d);
    frame=[Vnorm(cross3(f,u)),u,f];axes=b.basis.map(v=>partVector(frame,v));
   }
   const wheel=i>=10,j=i-10,w=wheel?c.wheels[j]:null,h=c.structure.hubs;
   const shape=wheel?null:releasedShape(c,i);
   const offset=wheel?[w.x+w.set+h[3*j],.35+w.compression+h[3*j+1],w.z+h[3*j+2]].map((x,k)=>x+(w.knuckle?.[k]||0)):shape.pivot;
   const r=partVector(b.basis,Vsub(offset,[0,.56,0])),omega=b.inertia(b.L);
   const p=Vadd(at(c.off?fallLane(c):surface(c.s),c.x,b.y),partVector(frame,r));
   const v=partVector(frame,Vadd(b.v,cross3(omega,r)));
   const out=wheel?[Math.sign(w.x),.28,0]:Vnorm([offset[0],i===2||i===3?1.44:.3,offset[2]*.46]);
   const n=c.breakDir?.[i]||out;
   const toss=partVector(axes,Vadd(Vmul(out,wheel?2.6:2.15),Vmul(n,1.05)));
   let tri=axes,spin=Vmul(partVector(frame,omega),-1);
   if(wheel){
    const steer=w.steer||0;
    tri=axes.map(q=>turnPiece(q,axes[1],-steer)).map((q,k,m)=>turnPiece(q,m[2],w.camberBias||0)).map((q,k,m)=>turnPiece(q,m[0],-(w.angle||0)));
    spin=Vsub(spin,Vmul(tri[0],w.spin||0))
   }else{
    const k=skins[i][4];
    spin=Vsub(spin,partVector(axes,Vadd(Vmul(k,5.1),Vmul(cross3(n,out),3.9))))
   }
   a=pieces[i]={p,v:Vadd(v,toss),axes:tri,spin,wheel,r:c.kit?.radius||.35,h:shape?.h,pivot:offset,points:shape?.points,age:0,quiet:0};
   continue
  }
  if(a.sleep)continue;
  a.old=a.p.slice();a.age+=dt;
  const speed=Math.hypot(...a.v);
  const drag=1/(1+(a.wheel?.0035:.024)*speed*dt);
  a.v[1]-=9.81*dt;
  a.axis=Vnorm(a.spin);a.radians=Math.hypot(...a.spin)*dt;
  a.axes=a.axes.map(v=>turnPiece(v,a.axis,a.radians));
  for(let k=0;k<3;k++){
   a.v[k]*=drag;a.p[k]+=a.v[k]*dt;
   a.spin[k]*=Math.exp(-dt*(a.wheel?.09:.74))
  }
  const [x,y,z]=a.p;
  const floor=(x,z)=>{
   const near=nearest(x,z,true);
   return near[0]<7.75&&near[2]>0&&near[2]<END?near[1]-apronDrop(near[0])+.035:ground(x,z,near)
  };
  const h=floor(x,z);
  if(y>h+1.8)continue;
  const n=Vnorm([h-floor(x+.14,z),.14,h-floor(x,z+.14)]);
  const proj=a.axes.map(q=>dot3(q,n));
  const rim=Math.sqrt(Math.max(0,1-proj[0]*proj[0]));
  let span=.114*Math.abs(proj[0])+a.r*rim;
  if(!a.wheel){
   span=0;
   const pts=a.points;
   for(let k=0;k<pts.length;k+=3)span=Math.max(span,-pts[k]*proj[0]-pts[k+1]*proj[1]-pts[k+2]*proj[2]);
   span+=.012
  }
  const overlap=span-(y-h)*n[1];
  if(overlap<=0)continue;
  const dp=Math.min(.33,overlap);
  a.p=Vadd(a.p,Vmul(n,dp));
  const vn=dot3(a.v,n),bounce=a.wheel?.38:.17;
  if(vn<0)a.v=Vsub(a.v,Vmul(n,vn*(vn<-.85?1+bounce:1)));
  const tangent=Vsub(a.v,Vmul(n,dot3(a.v,n)));
  const friction=a.wheel&&rim>.82?.24:.61;
  a.v=Vsub(a.v,Vmul(tangent,Math.min(1,friction*Math.max(.055,-vn)/(Math.hypot(...tangent)+.001))));
  // Low sides catch first and turn the fragment onto its broad face.
  const k=a.wheel?0:a.h.indexOf(Math.min(...a.h)),axis=a.axes[k];
  const face=Vmul(axis,Math.sign(proj[k])||1);
  const flatten=cross3(face,n);
  const rolling=a.wheel&&rim>.82&&Math.hypot(...tangent)>1.4;
  if(rolling){
   const rate=dot3(tangent,cross3(axis,n))/a.r;
   a.spin=Vadd(Vmul(a.spin,.89),Vmul(axis,.11*rate))
  }else{
   a.spin=Vadd(Vmul(a.spin,Math.exp(-dt*12)),Vmul(flatten,Math.min(1.35,.72-vn*.055)));
  }
  if(speed<.28&&Math.hypot(...a.spin)<.28&&overlap<.03)a.quiet+=dt;else a.quiet=0;
  if(a.quiet>.28)a.sleep=true
 }
}
