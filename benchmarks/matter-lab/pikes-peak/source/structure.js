// Permanent crush in body coordinates. Collision work drives the local set.
// A dent loads the frame first, then the attached outer sheets and interior.
// No spring toward the showroom pose. The undamaged path only checks dirty.
const Structure=(()=>{
 const {abs,min,max,sqrt,sign,exp}=Math;
 const {rest:r,link,mount,groups,id,hubs,firstSkin:F,frameEdges:E}=VIREK_RIG;
 const N=id.length,cap=(a,l=0,h=1)=>max(l,min(h,a));
 const smooth=a=>(a=cap(a),a*a*(3-2*a));
 const length=new Float32Array(link.length/2);
 const stiffness=new Float32Array(length.length);
 const panel=new Uint8Array(N),resist=new Float32Array(N),attachment=new Float32Array(N);
 const panes=['rear','L_front','L_quarter','L_rear','R_front','R_quarter','R_rear','windshield'].map(()=>[]);
 const interiors=[[],[],[]];
 const G=i=>groups[id[i]];
 // Station types. Reinforced members, exterior sheets and equipment respond
 // differently to the same incident work. All tuning here is for this game.
 for(let i=0;i<N;i++){
  const g=G(i),glazing=g.startsWith('glass_');
  let k=1,hold=.41,t=0;
  if(i<F){
   k=.86;
   if(g==='core')k=0;
   if(/sill|floor_|tunnel|firewall|heel_board|bulkhead/.test(g))k=.46;
   if(/pillar|roof_rail/.test(g))k=.74;
   if(/rail|impact_|carrier|apron|bridge/.test(g))t=1;
   if(/door_beam/.test(g))t=2;
   if(g.startsWith('seat_')){k=.36;interiors[g.endsWith('_L')?0:g.endsWith('_R')?1:2].push(i)}
  }else if(glazing){
   hold=.62;t=3;
   panes[['rear','L_front','L_quarter','L_rear','R_front','R_quarter','R_rear','windshield'].indexOf(g.slice(6))].push(i)
  }else if(g==='bonnet'){t=4;hold=.18}
  else if(g==='boot'){t=5;hold=.22}
  else if(/wing|quarter/.test(g)){t=6;hold=.23}
  else if(/bumper|valance/.test(g)){t=7;hold=.19}
  else if(g.startsWith('door_card')){t=8;hold=.54}
  else if(g.startsWith('door')){t=9;hold=.29}
  else if(g==='roof'){t=10;hold=.24}
  else if(/liner|pillar|channel|rocker/.test(g)){hold=.62}
  else if(/console|dashboard|floor_skin/.test(g)){hold=.74;k=.74}
  panel[i]=t;resist[i]=k;attachment[i]=hold
 }
 for(let e=0;e<length.length;e++){
  const i=link[2*e],j=link[2*e+1],a=3*i,b=3*j;
  length[e]=Math.hypot(r[a]-r[b],r[a+1]-r[b+1],r[a+2]-r[b+2]);
  stiffness[e]=e<E?(panel[i]===1?.13:.19):panel[i]===3?.22:.105
 }
 // Jacobi passes preserve the symmetry of a square impact. Compression can
 // shorten a member plastically. Extension is resisted much more strongly.
 function relax(d,buf,begin,end,from,to,passes){
  for(let n=0;n<passes;n++){
   buf.fill(0,from*3,to*3);
   for(let e=begin;e<end;e++){
    const i=link[2*e]*3,j=link[2*e+1]*3;
    const u=d[j]-d[i],v=d[j+1]-d[i+1],w=d[j+2]-d[i+2];
    if(u*u+v*v+w*w<1e-12)continue;
    const x=r[j]-r[i]+u,y=r[j+1]-r[i+1]+v,z=r[j+2]-r[i+2]+w;
    const l=sqrt(x*x+y*y+z*z),diff=l-length[e];
    const k=stiffness[e]*(diff<0?.26:.91)*diff/max(.001,l);
    const s=e<E?.019:.032;
    const dx=k*x+s*u,dy=k*y+s*v,dz=k*z+s*w;
    buf[i]+=dx;buf[i+1]+=dy;buf[i+2]+=dz;
    buf[j]-=dx;buf[j+1]-=dy;buf[j+2]-=dz
   }
   for(let i=3*from;i<3*to;i++){
    if(resist[i/3|0])d[i]+=cap(buf[i],-.032,.032)
   }
  }
 }
 function tether(i,d,k){
  const j=(i-F)*8;
  return (d[mount[j]*3+k]*mount[j+4]+d[mount[j+1]*3+k]*mount[j+5]+
   d[mount[j+2]*3+k]*mount[j+6]+d[mount[j+3]*3+k]*mount[j+7])/255
 }
 // Least-squares in the pane's long and short axes. Unbroken tempered glass
 // can shift and tilt with its guides, but it cannot wrinkle like sheet metal.
 const fittings=panes.map((a,p)=>{
  const x=p===0||p===7?0:2;
  let u=0,v=0;
  for(let i of a){u+=r[3*i+x]/a.length;v+=r[3*i+1]/a.length}
  let uu=0,vv=0,uv=0;
  for(let i of a){const du=r[3*i+x]-u,dv=r[3*i+1]-v;uu+=du*du;vv+=dv*dv;uv+=du*dv}
  const inv=1/max(1e-8,uu*vv-uv*uv);
  return {a,x,u,v,uu:uu*inv,vv:vv*inv,uv:uv*inv}
 });
 function seat(nodes,d){
  for(let j=0;j<3;j++){
   let avg=0;for(const i of nodes)avg+=d[3*i+j]/nodes.length;
   for(const i of nodes)d[3*i+j]=.23*d[3*i+j]+.77*avg
  }
 }
 class Cage{
  constructor(){
   this.delta=new Float32Array(3*N);this.target=new Float32Array(3*N);
   this.hubs=new Float32Array(12);this.glass=new Float32Array(8);
   this.version=0;this.dirty=false;this.pending=[];this.work=0;
   this.maxFrame=0;this.maxCabin=0;this.yielded=0;
  }
  hit(x,y,z,normal,joules,kind){
   if(joules<=25||!Number.isFinite(joules))return;
   const [nx,ny,nz]=normal;
   this.dirty=true;this.work+=joules;
   // Consecutive contact impulses on the same spot share the indentation.
   for(const h of this.pending){
    if(h.kind===kind&&(h.x-x)**2+(h.y-y)**2+(h.z-z)**2<.052&&h.nx*nx+h.ny*ny+h.nz*nz>.93){
     h.energy+=joules;return
    }
   }
   this.pending.push({x,y,z,nx,ny,nz,energy:joules,kind})
  }
  load(h){
   const {x,y,z,nx,ny,nz,kind,energy}=h,post=kind==='post'||kind==='end';
   const ax=abs(nx),ay=abs(ny),az=abs(nz);
   const vertical=ay>max(ax,az),side=ax>az&&!vertical,roof=vertical&&ny<0;
   // Local work-to-shortening curves, in metres. Cut the front and rear
   // rails progressively from their free ends toward the bulkheads.
   const limit=vertical?(roof?.57:.22):side?.65:1.13;
   const energyScale=vertical?(roof?101000:160000):side?150000:331000;
   const depth=limit*(1-exp(-Math.pow(energy*(post?1.16:1)/energyScale,.79)));
   const growth=sqrt(depth/limit);
   const square=!post&&!vertical&&!side&&abs(x)<.25&&az>.93;
   const broad=!post&&side&&abs(z)<.45&&ax>.95;
   const cw=(post?.48:.69)+growth*.98;
   const cz=broad?3.65:(post?.55:.69)+growth*1.29;
   const cy=(post?.69:.56)+growth*.93;
   const px=square?0:x,py=vertical?y:square?.63:side?cap(y,.5,.99):cap(y,.44,.93);
   const target=this.target;
   for(let i=0,j=0;i<N;i++,j+=3){
    const X=r[j],Y=r[j+1],Z=r[j+2],dx=X-px,dy=Y-py,dz=Z-z;
    const t=panel[i],along=dx*nx+dy*ny+dz*nz;
    const lx=(dx-nx*along)/(square?3.2:cw),ly=(dy-ny*along)/cy,lz=(dz-nz*along)/cz;
    const dist=lx*lx+ly*ly+lz*lz;
    if(dist>1.58||!resist[i])continue;
    const patch=smooth(1.10-.9*dist);
    let w=patch,fold=0,bend=0;
    if(vertical){
     // Downward strikes load the roof bows, then the A/B/C posts.
     const span=roof?(.59+.51*growth):(.41+.22*growth);
     w*=smooth(1.03-max(0,along)/span);
     if(roof){
      const pillar=abs(X)>.51&&Y>.73;
      if(pillar)bend=sign(X)*.27*smooth((Y-.72)/.34)*smooth((1.54-Y)/.29);
      if(t===10)fold=-.16*smooth((.66-abs(X))/.38)
     }
    }else if(side){
     w*=smooth(1.05-max(0,along)/(.55+.59*growth));
     const door=t===2||t===8||t===9;
     if(door){
      // The belt line and sill carry the boundaries of the door. The skin
      // caves between them. The pressed beam and card buckle less.
      const mid=smooth((Y-.24)/.28)*smooth((1.05-Y)/.32);
      w*=t===9?.75+.46*mid:t===8?.72+.22*mid:.97;
      fold=.096*mid*(Y>.61?1:-1)
     }
     if(t===6)fold=.17*smooth((Y-.38)/.47);
     if(t===7)fold=-.095*(1-smooth((Y-.32)/.32))
    }else{
     const front=nz<0,l=front?Z:-Z;
     const end=front?2.30:2.36;
     const root=(front?1.07:1.19)-.41*growth;
     const q=cap((l-root)/(end-root));
     const field=q*(1.38-.38*q);
     w*=field;
     // Buckling ridge at the bonnet's unsupported span, a smaller fold
     // above the wheelhouse, and a separate kick in each boxed rail.
     const station=front?1.60:1.82;
     const peak=cap(1-abs(l-station-.09*X*sign(px))/.59);
     if(t===4||t===5){
      fold=(t===4?.94:.63)*peak*(.93-.26*abs(X));
      bend=.045*sign(X)*peak
     }else if(t===6){
      bend=sign(X)*.235*peak;
      fold=.33*peak*smooth((Y-.4)/.38)
     }else if(t===1){
      bend=sign(X)*.13*peak;fold=.22*peak
     }else if(t===7){
      fold=.24*(Y-.43)+.09*smooth((.44-Y)/.16);
      bend=.12*sign(X)*smooth((abs(X)-.38)/.38)
     }
    }
    if(w<.0001)continue;
    const scale=depth*w*resist[i]*(i<F?(.32+.68*smooth((energy-250)/13500)):1);
    // A second strike compacts the remaining space instead of resetting
    // the old one. Cap travel before opposite sides pass through each other.
    const sumX=nx+bend*growth,sumY=ny+fold*growth;
    const roomX=.16+abs(X)*.69,roomY=(sumY<0?min(.61,.47*Y):.41),roomZ=.08+max(0,abs(Z)-.52)*.68;
    target[j]+=roomX*Math.tanh(scale*sumX/roomX)*(1-cap(sign(sumX)*target[j]/roomX));
    target[j+1]+=roomY*Math.tanh(scale*sumY/roomY)*(1-cap(sign(sumY)*target[j+1]/roomY));
    target[j+2]+=roomZ*Math.tanh(scale*nz/roomZ)*(1-cap(sign(nz)*target[j+2]/roomZ));
   }
  }
  flush(){
   if(!this.dirty)return false;
   for(const h of this.pending)this.load(h);
   this.pending.length=0;this.dirty=false;this.version++;
   const d=this.delta,buf=this.buf??=new Float32Array(N*3);
   d.set(this.target);
   relax(d,buf,0,E,0,F,5);
   for(let i=0;i<4;i++){
    const a=3*hubs[i],b=3*i;
    this.hubs[b]=cap(d[a]*.83,-.21,.21);
    this.hubs[b+1]=cap(d[a+1],-.022,.095);
    this.hubs[b+2]=cap(d[a+2]*.86,-.34,.34)
   }
   for(const a of interiors)seat(a,d);
   // The engine and gearbox displace as a comparatively rigid assembly.
   seat([220,221,222,223,224,225,226,227],d);
   for(let i=F;i<N;i++){
    const hold=attachment[i];
    for(let k=0;k<3;k++)d[3*i+k]=d[3*i+k]*(1-hold)+hold*tether(i,d,k)
   }
   relax(d,buf,E,length.length,F,N,3);
   this.maxFrame=0;this.maxCabin=0;this.yielded=0;
   for(let i=0;i<F;i++){
    const a=3*i,mag=sqrt(d[a]**2+d[a+1]**2+d[a+2]**2);
    this.maxFrame=max(this.maxFrame,mag);
    if(/pillar_|roof_rail|door_beam|sill_|floor_|firewall|bulkhead/.test(G(i)))this.maxCabin=max(this.maxCabin,mag)
   }
   for(let e=0;e<E;e++){
    const a=link[2*e]*3,b=link[2*e+1]*3;
    const x=r[a]-r[b]+d[a]-d[b],y=r[a+1]-r[b+1]+d[a+1]-d[b+1],z=r[a+2]-r[b+2]+d[a+2]-d[b+2];
    if(abs(sqrt(x*x+y*y+z*z)-length[e])>.018*length[e]+.001)this.yielded++
   }
   for(let p=0;p<8;p++){
    const {a,x,u,v,uu,vv,uv}=fittings[p];
    let strain=0;
    for(let k=0;k<3;k++){
     let mean=0,du=0,dv=0;
     for(const i of a){
      const val=d[i*3+k];mean+=val;du+=(r[3*i+x]-u)*val;dv+=(r[3*i+1]-v)*val
     }
     mean/=a.length;
     const A=du*vv-dv*uv,B=dv*uu-du*uv;
     strain+=A*A+B*B;
     for(const i of a){
      const pred=mean+(r[3*i+x]-u)*cap(A,-.12,.12)+(r[3*i+1]-v)*cap(B,-.12,.12);
      d[i*3+k]=pred
     }
    }
    this.glass[p]=max(this.glass[p],smooth((sqrt(strain)-.026)/.108))
   }
   return true
  }
 }
 return Cage
})();
