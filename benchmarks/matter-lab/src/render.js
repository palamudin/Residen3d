const channels=['Shaded','Base color','Height','Normal','Roughness','Emission','Minerals','Damage','Heat','Occlusion','Pores'];
const legend=[[103,132,163],[177,213,235],[241,193,121],[106,89,147],[128,157,93],[213,107,60]];
const rgba=(a,b,c)=>(255<<24)|(clamp(c,0,255)|0)<<16|(clamp(b,0,255)|0)<<8|(clamp(a,0,255)|0);
const fire=Array.from({length:256},(_,i)=>{
 let u=i/255;return [Math.min(255,615*u),Math.min(255,Math.pow(u,1.85)*188),Math.pow(u,4)*62]});
function surface(s,water,face){
 const a=water?combine(s,water,face):{...s,hot:B(s.n*s.m),heat:B(s.n*s.m)};
 const {n,m,height:h,voids}=a,l=n*m,dx=F(l),dy=F(l),ao=F(l);
 // Finite differences and multi-scale horizon proxy. Wrap x,y on each exported map.
 const f=n/W,off=[1,Math.round(.55*f),Math.round(1.6*f),Math.round(4*f),Math.round(11*f)];
 for(let y=0,i=0;y<m;y++)for(let x=0;x<n;x++,i++){
   const z=h[i];let amb=0,du=0,dv=0;
   for(let j=0;j<5;j++){
     const d=off[j],scl=f/d;
     const west=h[i-d+(x<d?n:0)],east=h[i+d-(x+d>=n?n:0)];
     const north=h[i-n*d+(y<d?l:0)],south=h[i+n*d-(y+d>=m?l:0)];
     if(j<2){
       du+=(west-east)*scl*(j?.18:.32);dv+=(north-south)*scl*(j?.18:.32);
     }
     amb+=sat(((west+east+north+south)*.25-z)*scl)*.43/(j*.28+1);
   }
   ao[i]=clamp(1-amb-voids[i]/540,.14,1);dx[i]=du;dy[i]=dv;
 }
 return {...a,dx,dy,ao};
}
function pixels(s,channel=0,face=0,angle=.63,el=.64,light=-1.04){
 const {n,m,dx,dy,r,g,b,rough,height,hot,heat,phase,damage,ao,voids}=s,buf=new Uint32Array(n*m);
 const c=Math.cos(angle),v=Math.sin(angle),cz=Math.cos(el),sz=Math.sin(el);
 // World illumination, rotated into each face's local tangent frame.
 const lx=Math.sin(light)*.84,ld=Math.cos(light)*.84,lu=.543;
 const X=lx*c+ld*v,Y=-lx*v+ld*c;
 const sign=face===1?Math.sign(c):Math.sign(v);
 const Lx=face===2?Y:X,Ly=face?-lu:Y,Lz=face?(face===1?Y:X)*sign:lu;
 const Vx=(face===2?c:v)*cz,Vy=face?-sz:c*cz,Vz=face?Math.abs(face===1?c:v)*cz:sz;
 const f=1/Math.sqrt((Vx+Lx)**2+(Vy+Ly)**2+(Vz+Lz)**2);
 const hx=(Vx+Lx)*f,hy=(Vy+Ly)*f,hz=(Vz+Lz)*f;
 for(let i=0;i<buf.length;i++){
  const u=dx[i],w=dy[i],norm=1/Math.sqrt(1+u*u+w*w);
  let col;
  switch(channel){
   case 0:{
    let nl=Math.max(0,(Lx*u+Ly*w+Lz)*norm),nh=Math.max(0,(hx*u+hy*w+hz)*norm);
    let rr=rough[i]/255,a=.032+rr**4;
    let div=nh*nh*(a-1)+1;
    const spec=(a/(div*div))*(3.9+nl*3.3);
    const occ=ao[i],env=face?.47:.62;
    const illum=(env+nl*.79)*occ*(face?1-.24*i/buf.length:1);
    const glow=fire[hot[i]],s=spec*occ,fade=1-hot[i]/310;
    col=rgba((r[i]*illum*1.022+s)*fade+glow[0],(g[i]*illum+s)*fade+glow[1],(b[i]*illum*(face?1.095:1.022)+s*1.06)*fade+glow[2]);break;
   }
   case 1:col=rgba(r[i],g[i],b[i]);break;
   case 2:{let a=(height[i]+3)*42.5;col=rgba(a,a,a);break}
   case 3:col=rgba(127.5*(1+u*norm),127.5*(1-w*norm),127.5*(1+norm));break;
   case 4:col=rgba(rough[i],rough[i],rough[i]);break;
   case 5:{let a=fire[hot[i]];col=rgba(a[0],a[1],a[2]);break}
   case 6:{let a=legend[phase[i]],k=1-voids[i]/255;col=rgba(a[0]*k,a[1]*k,a[2]*k);break}
   case 7:{let a=damage[i];col=rgba(19+a*1.4,23+a*.84,27+a*.22);break}
   case 8:{let u=heat[i]/255;col=rgba(14+u*334,23+u**3*224,45+Math.sin(5*u)*62+u**7*109);break}
   case 9:{let a=ao[i]*255;col=rgba(a,a,a);break}
   case 10:{let a=voids[i];col=rgba(a,a,a);break}
  }
  buf[i]=col;
 }
 return buf
}
// Orthographic height-field renderer. Each image column marches along a ray
// across the height field, recording only visible fragments. Material on the
// cut sides is sampled in depth from the same periodic 3D crystal volume.
function raster(w,h,faces,colors,cam){
 const {angle,el,scale,cx,cy,flat,repeat,channel}=cam;
 const n=faces[0].n,top=faces[0],buf=new Uint32Array(w*h),pick=I(w*h);pick.fill(-1);
 const cos=Math.cos(angle),sin=Math.sin(angle),sv=Math.sin(el),cv=Math.cos(el);
 const base=colors[0],inv=n/scale;
 if(flat){
  const u=scale*(repeat?3:1),minx=Math.max(0,Math.floor(cx-u/2)),miny=Math.max(0,Math.floor(cy-u/2));
  for(let y=miny;y<Math.min(h,cy+u/2);y++)for(let x=minx;x<Math.min(w,cx+u/2);x++){
     let i=(((x-cx)*inv+4.5*n)|0)%n+((((y-cy)*inv+4.5*n)|0)%n)*n;
     buf[y*w+x]=base[i];pick[y*w+x]=i;
  }
  return {buf,pick}
 }
 const half=n*.5,rise=scale/W*cv,edge=top.height,sy=scale/n*sv,ss=scale/n*cv;
 const incr=Math.min(.87,1.0/sy),halfScreen=scale*(Math.abs(cos)+Math.abs(sin))*.5;
 for(let x=Math.max(0,Math.floor(cx-halfScreen));x<Math.min(w,cx+halfScreen);x++){
   const u=(x+.5-cx)*inv;
   const xx=cos*u+half,yy=-sin*u+half;
   const x1=-xx/sin,x2=(n-xx)/sin,y1=-yy/cos,y2=(n-yy)/cos;
   const ex=Math.max(x1,x2),ey=Math.max(y1,y2),near=Math.min(ex,ey),far=Math.max(Math.min(x1,x2),Math.min(y1,y2));
   if(near<=far)continue;
   const f=ex>ey?1:2,wall=faces[f],pix=colors[f];
   const col=clamp((f===1?xx+near*sin:yy+near*cos)|0,0,n-1);
   const nearY=cy+near*sy;
   const tap=clamp((xx+near*sin)|0,0,n-1)+n*clamp((yy+near*cos)|0,0,n-1);
   const z0=edge[tap]*rise,bevel=clamp(Math.min(col,n-1-col)/n/.025);
   let bottom=Math.floor(nearY+ss*wall.m-.33*z0-(1-bevel)*scale*.009);
   for(let row=Math.max(0,Math.floor(nearY-z0)-1);row<Math.min(bottom,h);row++){
    let q=clamp(Math.floor(((row-nearY+z0)/(bottom-nearY+z0))*wall.m),0,wall.m-1);
    buf[row*w+x]=pix[q*n+col];
   }
   let prev=Math.min(h,Math.floor(nearY-z0)+1);
   for(let d=near-.001;d>=far;d-=incr){
    const i=clamp((xx+d*sin)|0,0,n-1)+n*clamp((yy+d*cos)|0,0,n-1);
    let row=Math.max(0,Math.floor(cy+d*sy-edge[i]*rise));
    if(row>=prev)continue;
    const C=base[i];
    for(let j=row;j<prev;j++){buf[j*w+x]=C;pick[j*w+x]=i}
    if(!row)break;
    prev=row;
   }
 }
 return {buf,pick}
}
