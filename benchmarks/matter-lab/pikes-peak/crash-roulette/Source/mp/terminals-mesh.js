 function terminal(bits,bidx,r,end,f,right){
  const p=at(r,end.x),u=end.drive||(roadsideAt(end.s0,end.side)?.rail?1:-1);
  const part=(x,y,z,w,h,d,color,k=4)=>box(bits,bidx,Vadd(Vadd(Vadd(p,Vmul(right,x)),[0,y,0]),Vmul(f,z*u)),Vmul(right,w),[0,h,0],Vmul(f,d),color,k);
  const steel=[.51,.54,.55],dark=[.12,.115,.107];
  part(0,.085,0,.071,.42,.071,[.38,.34,.29],3);
  part(0,.544,-.093,.201,.284,.05,steel);
  part(0,.544,-.153,.18,.263,.014,dark);
  for(let j=-1;j<=1;j++)part(0,.544+.17*j,-.173,.179,.041,.009,[.99,.63,.091],5);
  for(const y of [.426,.804])part(0,y,.194,.147,.024,.258,steel);
  part(-end.side*.132,.615,.194,.018,.166,.255,[.27,.29,.31]);
  for(const x of [-.157,.157])for(const y of [.309,.779])
   part(x,y,-.175,.013,.014,.009,steel)
  // All cross-sections start coincident inside the outlet. Two creases
  // in the strip retain specular edges as the head runs along the steel.
  let prev;
  for(const joint of end.ribbon){
   attachment=joint.id;
   const a=bits.length/10;
   for(const y of [-.16,-.119,.119,.16]){
    const edge=Math.abs(y)>.12,normal=Vnorm(Vadd(Vmul(right,end.side),[0,edge?Math.sign(y)*.47:0,0]));
    vert(bits,at(r,joint.x+(edge?.017:0)*end.side,.598+y),normal,.61,.63,.65,4)
   }
   if(prev)for(let j=0;j<3;j++)bidx.push(prev+j,prev+j+1,a+j,a+j,a+j+1,prev+j+1);
   prev=a
  }
  attachment=end.id
 }
