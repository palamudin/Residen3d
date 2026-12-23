"use strict";
const Vadd=(a,b)=>a.map((v,i)=>v+b[i]), Vsub=(a,b)=>a.map((v,i)=>v-b[i]), Vmul=(a,t)=>a.map(v=>v*t);
const Vnorm=a=>Vmul(a,1/(Math.hypot(...a)||1)), dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const lim=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
function smooth(l,h,t){t=lim((t-l)/(h-l));return t*t*(3-2*t)}
const PI=Math.PI, tau=2*PI, axangle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const END=19988.053,ds=END/(ROUTE.length-1),RW=4.56;
const knot=i=>ROUTE[lim(i,0,ROUTE.length-1)];
const tangent=ROUTE.map((p,i)=>Vnorm(Vsub(knot(i+1),knot(i-1))));
const bend=ROUTE.map((p,i)=>{
 const a=tangent[Math.max(0,i-1)],b=tangent[Math.min(i+1,tangent.length-1)];
 return Math.atan2(a[0]*b[2]-a[2]*b[0],a[0]*b[0]+a[2]*b[2])/(ds*(i===0||i===ROUTE.length-1?1:2))
});
const bankAt=k=>lim(-k*1.55,-.055,.055);
function road(s){
 const t=lim(s/ds,0,ROUTE.length-1), i=Math.min(ROUTE.length-2,t|0),f=t-i, a=ROUTE[i],b=ROUTE[i+1],l=tangent[i],r=tangent[i+1],ex=s-ds*t;
 const h=2*f*f*f-3*f*f+1,u=(f*f*f-2*f*f+f)*ds,v=(f*f*f-f*f)*ds;
 const p=[0,0,0],d=[0,0,0];
 for(let j=0;j<3;j++){
   d[j]=lerp(l[j],r[j],f);p[j]=a[j]*h+b[j]*(1-h)+u*l[j]+v*r[j]+ex*d[j]
 }
 const heading=Math.atan2(d[0],-d[2]),curvature=lerp(bend[i],bend[i+1],f),bank=bankAt(curvature);
 const right=[Math.cos(heading),bank,Math.sin(heading)];
 return {p,d,right,heading,bank,curvature,width:RW+.46,grade:d[1],rut:x=>rutAt(s,x)}
}
road.lengthMeters=END;
function at(r,x,h=0){return [r.p[0]+r.right[0]*x,r.p[1]+x*r.bank+h,r.p[2]+x*r.right[2]]}
// The saved byte is signed compaction about 128. Keep the exact history of
// older roads, but apply it to a thin layer of fines above a hard base.
// One count = .15 mm, shared by signedRut, the Lite renderer and WGSL tread.
const preGrid=48,rw=512,rh=262144,unit=.00015,rdata=new Uint8Array(typeof terrainWorker==="undefined"?rw*rh:0);
const pendingPages=new Set(),pageRows=128,pageSize=rw*pageRows;
let dirtyLow=rh,dirtyHigh=-1;
function markRange(z0,z1){
 dirtyLow=Math.min(dirtyLow,z0);dirtyHigh=Math.max(dirtyHigh,z1);
 for(let key=z0>>7;key<=z1>>7;key++)pendingPages.add(key)
}
function signedRut(s,x){
 const y=lim(s*12+preGrid,0,rh-2),u=lim(x*40+256,0,rw-2),i=(y|0)*rw+(u|0);
 const a=u-(u|0),b=y-(y|0);
 return (lerp(lerp(rdata[i],rdata[i+1],a),lerp(rdata[i+rw],rdata[i+rw+1],a),b)-128)*unit
}
const rutAt=(s,x)=>Math.max(0,signedRut(s,x));
function clearRuts(){
 bedResidue.fill(0);rdata.fill(128);dirtyLow=0;dirtyHigh=rh-1;pendingPages.clear()
}
// One shared, deterministic mask. Chips concentrate beside the cut banks,
// in occasional swept fans at the apex, and in loose ribbons along both verges.
let gritMap;
function buildGrit(){
 if(gritMap)return gritMap;
 gritMap=new Uint8Array(65536*64);
 for(let j=0;j<65536;j++){
  const s=j/3;
  const k=bend[Math.min(bend.length-1,Math.round(s/ds))];
  const tight=smooth(.009,.051,Math.abs(k));
  for(let side of [-1,1]){
   const key=side===1?16:69;
   const cut=tight*(side*k>0?1:.39);
   const spill=smooth(.48,.895,valnoise(key,s*.039))*(.92+1.6*cut);
   const bank=4.41-.17*valnoise(key+2,s*.19)-spill-.22*cut;
   const dust=smooth(.67,.94,valnoise(key+7,s*.065))*.49;
   const u=2.9+valnoise(key+13,s*.057)*1.2;
   for(let m=0;m<32;m++){
    const col=side===1?32+m:31-m,x=Math.abs(col-32)*.2;
    const edge=smooth(bank-.54,bank+.18,x+.29*(valnoise(x*2.8,j*.24+key)-.5));
    const fan=dust*(1-smooth(.08,.57,Math.abs(x-u)));
    const drift=smooth(.74,.92,valnoise(key+21,s*.094))*(.36+.27*cut)*(1-smooth(.05,.84,Math.abs(x-2.34-.73*valnoise(key,s*.18))));
    const grit=lim(Math.max(edge,fan,drift)*(.6+.53*valnoise(x*1.53+key,j*.123))+smooth(4.18,4.93,x)*.51);
    gritMap[j*64+col]=Math.round(grit*255)
   }
  }
 }
 return gritMap
}
function gritAt(s,x){
 const a=buildGrit(),y=lim(s*3,0,65534),u=lim(x*5+32,0,62),i=(y|0)*64+(u|0);
 return lerp(lerp(a[i],a[i+1],u%1),lerp(a[i+64],a[i+65],u%1),y%1)/255
}
const bedPatch=(s,x)=>valnoise(.751*x+.105*s,s*.294-.286*x);
function roadSurface(s,x,gravel){
 const grit=gritAt(s,x),d=gravel?signedRut(s,x):0,cut=Math.max(0,d);
 const slope=gravel?lim((signedRut(s,x-.065)-signedRut(s,x+.065))/.13,-.45,.45):0;
 const coarse=valnoise(x*1.54,s*.83),ripples=valnoise(x*5,s*3);
 const rough=gravel?lim(.2+.52*coarse+.21*grit+.31*Math.abs(slope)):.055+.045*coarse+.68*grit;
 const bed=gravel?(coarse-.5)*(.007+.003*grit)+(ripples-.5)*.004:(ripples-.5)*(.003+.009*grit);
 // Supply available to THIS tyre before its sweep. Swept lines have fewer
 // fines, while material pushed to a lip can be lifted on the next pass.
 const fines=gravel?lim(.37+.49*bedPatch(s,x)+.14*ripples+.29*grit+.18*smooth(.00015,.003,-d))*
                    (1-.54*smooth(.00045,.015,cut)):grit;
 return {cut,height:bed-d,grit,fines,grip:gravel?lim(1-.081*grit-.66*cut-.082*Math.abs(slope),.72,1):1-.28*grit,rough,slope}
}
// Keep the small, active strip of bed properties resident. These are samples
// in fixed road coordinates, independent of the wheel, tick rate and direction.
// Residue carries sub-quantum pressure between contacts in the same strip.
const bedCells=32768,bedKey=new Uint32Array(bedCells),bedResidue=new Float32Array(bedCells);
const bedSoft=new Float32Array(bedCells),bedCrumb=new Float32Array(bedCells),bedWidth=new Float32Array(bedCells);
function sampleBed(index,c,z,j){
 const x=(c-256)*.025,s=(z-preGrid)/12;
 const patch=bedPatch(s,x)-.5;
 const seam=valnoise(2.51*x-.683*s,1.251*s+.71*x)-.5;
 const clump=valnoise(8.31*x+.84*s,3.72*s-1.32*x)-.5;
 const chips=hash01(c,z)-.5;
 bedSoft[j]=lim(1+.84*patch+.58*seam+.18*clump+.071*chips,.44,1.65);
 bedCrumb[j]=lim(.52+.4*seam+1.18*clump+.32*chips);
 bedWidth[j]=.048*seam+.056*clump+.026*chips;
 bedResidue[j]=0;bedKey[j]=index+1
}
// Normalized integral of the tyre's longitudinal contact pressure (1-t²)².
// Adjacent sweeps telescope exactly rather than repeating a stamp every tick.
function wheelCDF(t){
 if(t<=-1)return 0;
 if(t>=1)return 1;
 const q=t*t;return .5+t*(.9375+q*(.1875*q-.625))
}
function imprint(car,dt){
 if(!(dt>0))return;
 const yaw=car.yaw,course=car.course??yaw,ds=car.speed*dt;
 const px0=car.prevX??car.x-ds*Math.sin(course),ps0=car.prevS??car.s-ds*Math.cos(course);
 const turn=axangle(yaw-(car.prevYaw??yaw));
 // Recovery and a quick turnaround must never carve a line through the road.
 if(Math.abs(turn)>.35||Math.hypot(car.x-px0,car.s-ps0)>Math.max(1.35,Math.abs(ds)*1.5))return;
 const y=Math.cos(yaw),q=Math.sin(yaw),y0=Math.cos(yaw-turn),q0=Math.sin(yaw-turn);
 let first=rh,last=-1;
 for(const w of car.wheels){
  const s=car.s+w.z*y-w.x*q,x=car.x+w.x*y+w.z*q;
  const x0=px0+w.x*y0+w.z*q0,s0=ps0+w.z*y0-w.x*q0;
  const sx=x-x0,sz=s-s0,move=Math.hypot(sx,sz);
  if(move<.00005||w.load<=0)continue;
  const m=lim(w.load/700,0,17.999),i=m|0,t=m-i;
  const response=lerp(RESPONSE[i][0],RESPONSE[i+1][0],t),ridge=lerp(RESPONSE[i][1],RESPONSE[i+1][1],t);
  const strength=lim(w.slip||0),load=lim(w.load/3250,.38,1.9);
  const tx=sx/move,tz=sz/move;
  // Project the tyre ellipse into the direction of the actual sweep. Lateral
  // scrub pushes more material to the outside of a slide than to the inside.
  const theta=yaw-.5*turn+w.steer,cs=Math.cos(theta),sn=Math.sin(theta);
  const cross=sn*tz-cs*tx,along=cs*tz+sn*tx;
  const radius=.144+.022*strength+.012*(load-1),length=.181+.032*load;
  const width=Math.hypot(radius*along,length*cross);
  const shear=(length*length-radius*radius)*cross*along/(width*width);
  const invLen=width/(length*radius);
  const push=lim(-1.32*cross*along+.13*Math.sign(w.x)*Math.sign(along),-.78,.78);
  // RESPONSE is the original loose-bed profile in mm. Convert it to a
  // pressure dose in counts and shed some of the displaced fines as dust.
  const force=response*(1.39+1.13*strength)*radius/(1.25*width);
  const lift=ridge*(.44+.68*strength)*(.84+.16*load)/1.25;
  const extent=width+.26,reach=1/invLen+Math.abs(shear)*extent;
  const reachX=extent*Math.abs(tz)+reach*Math.abs(tx);
  const reachS=extent*Math.abs(tx)+reach*Math.abs(tz);
  const low=Math.max(0,Math.ceil((Math.min(s0,s)-reachS)*12)+preGrid);
  const high=Math.min(rh-1,Math.floor((Math.max(s0,s)+reachS)*12)+preGrid);
  const left=Math.max(0,Math.ceil((Math.min(x0,x)-reachX)*40)+256);
  const right=Math.min(rw-1,Math.floor((Math.max(x0,x)+reachX)*40)+256);
  for(let z=low;z<=high;z++){
   const dz=(z-preGrid)/12-s0;
   for(let c=left;c<=right;c++){
    const dx=(c-256)*.025-x0,side=dx*tz-dz*tx,a=Math.abs(side);
    if(a>=extent)continue;
    const b=dx*tx+dz*tz-shear*side;
    if(b*invLen<=-1||(b-move)*invLen>=1)continue;
    const index=z*rw+c,j=index&(bedCells-1);
    if(bedKey[j]!==index+1)sampleBed(index,c,z,j);
    const soft=bedSoft[j],crumb=bedCrumb[j],rim=width+bedWidth[j]+.023*(soft-1);
    const old=rdata[index]-128;
    let next=old+bedResidue[j];
    if(a<rim){
     // Soft pockets pack sooner. Existing cuts from harder runs never recover.
     const pressure=1-smooth(.27*rim,rim,a);
     const hardpan=lim(99+31*(soft-1)+9*crumb,75,112); // 11.25–16.8 mm
     if(next>=hardpan)continue;
     const dose=wheelCDF(b*invLen)-wheelCDF((b-move)*invLen);
     const packed=-Math.expm1(-dose*pressure*force*soft/hardpan);
     next+=(hardpan-next)*packed
    }else if(next<=0){
     const bias=push*Math.sign(side);
     const spread=.041+.058*crumb+.018*bias;
     const offset=Math.abs(a-rim-.027-.045*crumb-.018*bias);
     if(offset>=spread)continue;
     const fill=1-smooth(0,spread,offset);
     const loose=crumb*crumb*1.79+.12;
     const dose=wheelCDF(b*invLen)-wheelCDF((b-move)*invLen);
     next+=(40+next)*Math.expm1(-dose*fill*lift*loose*soft*(1+bias)/40)
    }else continue;
    const rounded=Math.round(next);
    bedResidue[j]=next-rounded;
    if(rounded!==old){
     rdata[index]=128+rounded;
     first=Math.min(first,z);last=Math.max(last,z)
    }
   }
  }
 }
 if(last>=first)markRange(first,last)
}

clearRuts();
function hash01(x,z){let t=Math.imul(x,1597334677)^Math.imul(z,3812015801);t=Math.imul(t^(t>>>16),2246822519);return ((t^(t>>>13))>>>0)/4294967296}
function valnoise(x,z){let i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);return lerp(lerp(hash01(i,j),hash01(i+1,j),u),lerp(hash01(i,j+1),hash01(i+1,j+1),u),v)}
const buckets=new Map(),key64=(x,z)=>Math.floor(x/64)*4096+Math.floor(z/64);
for(let i=0;i<ROUTE.length-1;i++){
 let [x,_,z]=ROUTE[i];
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
  let k=key64(x+a*64,z+b*64);
  if(!buckets.has(k))buckets.set(k,[]);
  buckets.get(k).push(i)
 }
}
function nearest(x,z){
 let best=1e12,ix=-1,n=0;
 const li=buckets.get(key64(x,z));if(!li)return [1000,0];
 for(let j=0;j<li.length;j++){
  let i=li[j],a=ROUTE[i],b=ROUTE[i+1],dx=b[0]-a[0],dz=b[2]-a[2],X=x-a[0],Z=z-a[2];
  let f=lim((X*dx+Z*dz)/(dx*dx+dz*dz)),u=X-dx*f,v=Z-dz*f,dist=u*u+v*v;
  if(dist<best){best=dist;ix=i;n=f}
 }
 let a=ROUTE[ix],b=ROUTE[ix+1],side=((x-a[0])*(a[2]-b[2])+(z-a[2])*(b[0]-a[0]))/ds;
 return [Math.sqrt(best),lerp(a[1],b[1],n)+side*bankAt(lerp(bend[ix],bend[ix+1],n))];
}
function ground(x,z,near=nearest(x,z)){
 let [d,h]=near;
 let edge=Math.max(0,DEM_BOUNDS[0]-x,x-DEM_BOUNDS[1],DEM_BOUNDS[2]-z,z-DEM_BOUNDS[3]);
 let y=dem(x,z)+smooth(0,2600,edge)*((valnoise(x*.00084,z*.00084)-.61)*1300-500);
 let bump=(valnoise(x*.057,z*.057)-.5)*2.1+(valnoise(x*.256,z*.256)-.5)*.52;
 y+=bump*smooth(4.7,14,d);
 if(d>25)return y;
 return lerp(h-.18,y,smooth(5.5,19,d));
}
// The terrain worker, Lite renderer and contact solver all build this same
// immutable road inventory. The rails are continuous capsules in road space.
// A mesh splice every two metres must never turn into a physical rail end.
function buildRoadside(side){
 const count=Math.ceil(END/2),pieces=new Uint8Array(count);
 const nodes=new Array(count),bins=Array.from({length:Math.ceil(END/8)},()=>[]);
 const bin=s=>lim(Math.floor(s/8),0,bins.length-1);
 const node=i=>nodes[i]||(nodes[i]={});
 function barrier(kind,s0,s1,x,radius,bottom,top){
  const obstacle={kind,side,s0,s1,x:x*side,radius,bottom,top};
  // Pad both ends of the query for a moving, rotating hull. Overlapping
  // bins reference one object so an impact can be tracked through a seam.
  for(let k=bin(s0-5-radius);k<=bin(s1+5+radius);k++)bins[k].push(obstacle);
  return obstacle
 }
 for(let i=16;i<count-6;i++){
  const k=2*i,r=road(k),pt=at(r,17*side);
  if(r.p[1]-dem(pt[0],pt[2])>3.7||side*r.curvature<-.029)
   pieces.fill(1,Math.max(14,i-2),i+3);
  if(k%14===0&&side*r.curvature<-.017)node(i).arrow=true;
 }
 // Extend runs over short breaks in the sampled terrain. Each end has a
 // distinct rounded terminal with a reflector facing approaching traffic.
 let previous=-100;
 for(let i=0;i<count;i++)if(pieces[i]){
  if(i-previous<=5)pieces.fill(1,previous,i);
  previous=i
 }
 for(let i=0;i<count;){
  if(!pieces[i]){i++;continue}
  const first=i;
  while(pieces[i])i++;
  const rail=barrier('rail',2*first,2*i,5.15,.066,.445,.797);
  for(let j=first;j<i;j++)node(j).rail=rail;
  for(const j of [first,i])node(j).end=barrier('end',2*j,2*j,5.175,.122,-.31,.81)
 }
 for(let i=1;i<count;i++){
  const k=i*2,n=nodes[i];
  if(n?.end)continue;
  if(n?.rail){
   if(k%4===0||n.arrow)n.post=barrier('post',k,k,5.286,.071,-.34,n.arrow?1.38:.758)
  }else if(n?.arrow) n.post=barrier('post',k,k,5.15,.048,-.44,1.38);
  else if(k%24===0)node(i).post=barrier('post',k,k,5.15,.074,-.32,.955)
 }
 const berm=barrier('berm',-24,END+24,6.3,.35,-.46,.255);
 return {nodes,bins,bin,berm}
}
const roadside=[buildRoadside(-1),buildRoadside(1)];
road.berm=5.95;
road.obstacles=(s,x)=>{
 const inventory=roadside[x<0?0:1];
 return inventory.bins[inventory.bin(s)]
};
function roadsideAt(k,side){return roadside[side<0?0:1].nodes[k*.5]}
// Piled shoulder material has a gentle, irregular crest beyond the gravel.
function bermCrest(k,side){
 return .255+.055*(valnoise(k*.112,side*6.35)-.5)+.03*(hash01(k,side)-.5)
}
function worldData(){
 let seed=59628;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const meshes=[],plants=[],blocks=[];
 const vert=(a,p,n,t,u,v,k)=>{let i=a.length/10;a.push(...p,...n,t,u,v,k);return i};
 function box(a,id,p,R,U,F,col,kind=3){
  const axes=[R,U,F];for(let i=0;i<3;i++)for(let s of [-1,1]){
   let axis=Vmul(axes[i],s),center=Vadd(p,axis),b=axes[(i+1)%3],c=axes[(i+2)%3],l=a.length/10;
   for(const [u,v] of [[-1,-1],[1,-1],[-1,1],[1,1]])vert(a,Vadd(center,Vadd(Vmul(b,u),Vmul(c,v))),Vnorm(axis),...col,kind);
   id.push(l,l+1,l+2,l+1,l+3,l+2);
  }
 }
 function storeMesh(a,id,x,y,z,r,cat=0){
  if(a.length)meshes.push({buf:new Float32Array(a),ind:new Uint32Array(id),x,y,z,r,cat})
 }
 // Static LOD terrain patches. Split border triangles wherever a finer neighbour needs a shared vertex.
 const step=(x,z)=>{let d=nearest(x+32,z+32)[0];return d<54?2:d<87?4:16};
 for(let Z=-1536;Z<11520;Z+=256)for(let X=-5632;X<1792;X+=256){
  let a=[],id=[],trees=[],under=[];
  let center=dem(X+128,Z+128),nearPatch=false;
  const point=(x,z)=>{
   let p=nearest(x,z),h=ground(x,z,p),u=dem(x-7,z)-dem(x+7,z),v=dem(x,z-7)-dem(x,z+7);
   return vert(a,[x,h,z],Vnorm([u,14,v]),Math.min(80,p[0]),valnoise(x/46,z/46),valnoise(x/12,z/12),0)
  };
  for(let z=Z;z<Z+256;z+=64)for(let x=X;x<X+256;x+=64){
   let q=step(x,z),n=64/q,st=a.length/10;
   if(q<16)nearPatch=true;
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)point(x+i*q,z+j*q);
   let edges=[step(x,z-64),step(x+64,z),step(x,z+64),step(x-64,z)];
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let b=st+j*(n+1)+i,A=b+1,B=b+n+1,C=B+1;
    if((j===0&&edges[0]<q)||(i===n-1&&edges[1]<q)||(j===n-1&&edges[2]<q)||(i===0&&edges[3]<q)){
     let e=[b,A,C,B],border=[j===0,i===n-1,j===n-1,i===0],c=point(x+(i+.5)*q,z+(j+.5)*q);
     for(let k=0;k<4;k++){
      let start=e[k],last=start,to=e[(k+1)%4];
      if(border[k]&&edges[k]<q)for(let m=edges[k];m<q;m+=edges[k]){
       let h=point(lerp(a[start*10],a[to*10],m/q),lerp(a[start*10+2],a[to*10+2],m/q));
       id.push(c,last,h);last=h
      }
      id.push(c,last,to)
     }
    }else id.push(b,A,B,B,A,C)
   }
  }
  storeMesh(a,id,X+128,center,Z+128,420);
  if(center<3730){
   let cnt=nearPatch?1850:285;
   for(let j=0;j<cnt;j++){
    let x=X+rand()*256,z=Z+rand()*256,ne=nearest(x,z),y=ground(x,z,ne);
    let dens=1-smooth(3250,3640+130*(valnoise(x*.014,z*.014)-.6),y);
    if(ne[0]<6.8||rand()>dens*(.21+1.18*valnoise(x*.022,z*.022)))continue;
    let ht=(6+16*rand()**.8)*(.5+.5*dens);
    if(ne[0]<12)ht*=.75;
    trees.push(x,y-.69,z,ht,rand(),rand(),Math.floor(4*rand()),rand());
   }
  }
  if(trees.length)plants.push({buf:new Float32Array(trees),x:X+128,y:center,z:Z+128,r:300});
 }
 // Fractured granite. Clip a block along joint planes once per prototype, then
 // stamp with independent scale, shear and heading. Keep flat normals per face.
 const granite=Array.from({length:48},()=>{
  let pt=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]];
  let faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(f=>f.map(i=>pt[i]));
  function fracture(n,d){
   const cut=[],out=[];
   for(const f of faces){
    let poly=[],p=f[f.length-1],a=dot3(n,p)-d;
    for(const q of f){
     const b=dot3(n,q)-d;
     if((a>0)!=(b>0)){
      const t=a/(a-b),v=[lerp(p[0],q[0],t),lerp(p[1],q[1],t),lerp(p[2],q[2],t)];
      poly.push(v);
      if(!cut.some(w=>Math.abs(v[0]-w[0])+Math.abs(v[1]-w[1])+Math.abs(v[2]-w[2])<1e-7))cut.push(v)
     }
     if(b<=0)poly.push(q);
     p=q;a=b
    }
    if(poly.length>2)out.push(poly)
   }
   if(cut.length>2){
    let c=Vmul(cut.reduce(Vadd),1/cut.length),u=Vsub(cut[0],c),v=Vnorm(cross3(n,u));
    const polar=p=>{const q=Vsub(p,c);return Math.atan2(dot3(q,v),dot3(q,u))};
    cut.sort((a,b)=>polar(a)-polar(b));out.push(cut)
   }
   faces=out
  }
  for(let x of [-1,1])for(let z of [-1,1])fracture([x,.44*rand()-.1,z*(.75+.5*rand())],1.17+.61*rand());
  const phase=rand()*tau;
  for(let i=0;i<4;i++){
   let t=phase+1.57*i+.65*rand(),h=.55+rand()*.74;
   fracture([Math.cos(t),h,Math.sin(t)],.69+h*(.19+.58*rand()))
  }
  fracture([rand()-.5,1,rand()-.5],.68+.41*rand());
  return faces.map(f=>{
   let n=cross3(Vsub(f[1],f[0]),Vsub(f[2],f[0]));
   if(dot3(n,f[0])<0)f.reverse();
   return f
  })
 });
 // Sample the rendered terrain triangles. Even a small offset above the grid
 // is conspicuous on an exposed slope, especially with the sun behind it.
 function footing(x,z){
  const q=step(Math.floor(x/64)*64,Math.floor(z/64)*64);
  let X=Math.floor(x/q)*q,Z=Math.floor(z/q)*q,u=(x-X)/q,v=(z-Z)/q;
  let s=q;
  if(u+v>1){X+=q;Z+=q;u=1-u;v=1-v;s=-q}
  const y=ground(X,Z),a=ground(X+s,Z)-y,b=ground(X,Z+s)-y;
  return [y+u*a+v*b,a/s,b/s]
 }
 // A seven-point shard is enough for small chips. Its top is a broken
 // triangular slab with three different edge heights.
 const chip=(()=>{
  const p=[[-1,-1,-.71],[.91,-1,-1],[.94,-1,.66],[-.68,-1,.96],[-.62,.8,-.48],[.82,.41,-.25],[-.18,1,.64]];
  return [[0,1,2,3],[4,6,5],[0,4,5],[0,5,1],[1,5,2],[2,5,6],[2,6,3],[3,6,4],[3,4,0]].map(f=>f.map(i=>p[i]))
 })();
 function shard(a,id,x,z,radius,heading,tone,warm){
  const [height,gx,gz]=footing(x,z);
  const c=Math.cos(heading),s=Math.sin(heading);
  const w=radius,d=radius*(.46+.48*rand()),h=radius*(.39+.62*rand());
  const tx=lim(.65*gx,-.52,.52)+.4*rand()-.2,tz=lim(.65*gz,-.52,.52)+.4*rand()-.2;
  const y=height+h*(.11+.28*rand());
  const prototype=granite[(rand()*granite.length)|0],rock=radius<.29?chip:prototype;
  function project(p){
   const dx=w*c*p[0]-d*s*p[2],dz=w*s*p[0]+d*c*p[2];
   return [x+dx,y+h*p[1]+tx*dx+tz*dz,z+dz]
  }
  for(const face of rock){
   const p=face.map(project),n=Vnorm(cross3(Vsub(p[1],p[0]),Vsub(p[2],p[0])));
   const v=a.length/10,albedo=tone*(.94+.11*rand());
   for(let i=0;i<face.length;i++){
    let b=albedo*lim(.862+.18*face[i][1],.65,1);
    vert(a,p[i],n,b*(1.028+.075*warm),b*(.976-.036*warm),b*(.943-.084*warm),8);
    if(i>=2)id.push(v,v+i-1,v+i)
   }
  }
  // The low-detail choice does not move downstream rock groups.
  for(let i=rock.length;i<prototype.length;i++)rand();
 }
 // Rolled steel end shoe. Its face and sides are rounded about the same
 // centreline as the collider. A pair of bands makes each end legible.
 function terminal(bits,bidx,r,end,f,right){
  const p=at(r,end.x),up=[0,1,0],R=end.radius,top=end.top;
  box(bits,bidx,Vadd(p,[0,.1,0]),Vmul(right,.071),[0,.42,0],Vmul(f,.071),[.38,.34,.29]);
  const palette=[[.28,.36,.39],[.99,.62,.095],[.12,.11,.10],[.99,.62,.095],[.12,.11,.10],[.99,.62,.095]];
  const steps=[.30,.355,.452,.531,.629,.707,top];
  for(let i=0;i<10;i++){
   const a=i*tau/10,b=(i+1)*tau/10,normal=theta=>Vadd(Vmul(right,Math.cos(theta)),Vmul(f,Math.sin(theta)));
   const n=normal((a+b)/2),pa=Vadd(p,Vmul(normal(a),R)),pb=Vadd(p,Vmul(normal(b),R));
   for(let j=0;j<palette.length;j++){
    const l=bits.length/10;
    for(const h of [steps[j],steps[j+1]])for(const pt of [pa,pb])
     vert(bits,Vadd(pt,[0,h,0]),n,...palette[j],j%2?5:3);
    bidx.push(l,l+1,l+2,l+1,l+3,l+2)
   }
   const l=bits.length/10;
   for(const pt of [p,pa,pb])vert(bits,Vadd(pt,[0,top,0]),up,.37,.39,.41,4);
   bidx.push(l,l+1,l+2)
  }
 }
 // Continuous road ribbons, banks, barrier runs, roadside talus and alpine grasses.
 for(let s=-24;s<END+20;s+=96){
  let a=[],id=[],r0=road(s+48),fol=[],bits=[],bidx=[];
  const lip=[-1,-1];
  const rows=[-6.6,-5.6,-4.85,-4.56,-3.4,-2.3,-1.5,-.8,0,.8,1.5,2.3,3.4,4.56,4.85,5.6,6.6];
  for(let j=0;j<=96;j++){
   let k=s+j,r=road(k),n=Vnorm(cross3(r.right,r.d));
   for(let i=0;i<rows.length;i++){
    let u=rows[i],h=-.012*Math.abs(u)-.25*smooth(4.8,6.6,Math.abs(u));
    let l=vert(a,at(r,u,h),n,u,k,0,1);
    if(i&&j)id.push(l-rows.length-1,l-1,l,l,l-rows.length,l-rows.length-1)
   }
   if(k%2===0)for(const sign of [-1,1]){
    // The shoulder rises from the toe to the top of the bank in 40 cm.
    // Keep the strip in the scenery mesh when the road changes LOD.
    const side=sign<0?0:1,old=lip[side],start=bits.length/10;
    const crest=bermCrest(k,sign),tint=valnoise(k*.31,sign*4.25);
    for(const [width,height,slope] of [[5.33,-.14,.18],[road.berm,0,.48],[6.35,crest,.12],[7.22,-.4,-.61]]){
     const l=vert(bits,at(r,width*sign,height-.012*width),
      Vnorm(Vadd(n,Vmul(r.right,-sign*slope))),width,.36+.32*tint,.41+.29*tint,0);
     if(old!==-1&&l>start){const u=old+l-start;bidx.push(u-1,l-1,l,l,u,u-1)}
    }
    lip[side]=start
   }
   if(j===96)continue;
   for(let sign of [-1,1]){
    const entry=k%2===0?roadsideAt(k,sign):undefined;
    const f=Vnorm(r.d),right=Vnorm(r.right);
    if(entry?.rail){
     // Continuous corrugated steel. Shared cross-sections close the rail around tight bends.
     const next=road(k+2),section=[[.445,.027],[.484,-.054],[.538,-.066],[.610,.022],[.681,-.066],[.746,-.057],[.785,.027],[.797,.054]];
     let last=0;
     for(let a=0;a<section.length;a++){
      const [hh,xx]=section[a];
      for(const u of [r,next]){
       const adj=section[Math.min(section.length-1,a+1)],pr=section[Math.max(0,a-1)];
       const norm=Vnorm(Vadd(Vmul(u.right,-sign*(adj[0]-pr[0])),[0,adj[1]-pr[1],0]));
       last=vert(bits,at(u,entry.rail.x+sign*xx,hh),norm,.62,.64,.65,4);
      }
      if(a)bidx.push(last-3,last-2,last,last-3,last,last-1);
     }
     if(entry.post){
      box(bits,bidx,at(r,5.058*sign,.679),Vmul(right,.024),[0,.022,0],Vmul(f,.022),[.19,.173,.156]);
      if(k%12===0)box(bits,bidx,at(r,5.067*sign,.761),Vmul(right,.017),[0,.029,0],Vmul(f,.08),[.99,.41,.079],5)
     }
    }
    if(entry?.end)terminal(bits,bidx,r,entry.end,f,right);
    if(entry?.post){
     const {x,radius,bottom,top}=entry.post;
     if(entry.arrow||entry.rail){
      box(bits,bidx,at(r,x,(top+bottom)/2),Vmul(right,radius),[0,(top-bottom)/2,0],Vmul(f,radius),[.34,.32,.29])
     }else{
      box(bits,bidx,at(r,x,.28),Vmul(right,.065),[0,.6,0],Vmul(f,.055),[.86,.84,.75]);
      box(bits,bidx,at(r,x,.79),Vmul(right,radius),[0,.165,0],Vmul(f,.062),[.98,.26,.025],5)
     }
    }
    if(entry?.arrow&&entry.post){
     let pos=at(r,entry.post.x,1.44);
     for(let y=0;y<3;y++)for(let u=0;u<3;u++)vert(bits,Vadd(pos,Vadd(Vmul(right,(u-1)*.47),[0,(y-1)*.52,0])),Vmul(f,-1),u-1,y-1,-sign,6);
     let l=bits.length/10-9;for(let i of [0,1,3,4])bidx.push(l+i,l+i+1,l+i+3,l+i+3,l+i+1,l+i+4)
    }
    // Small chips at the shoulder. Intermittent bands of jointed rock and
    // groups of fallen blocks extend farther out into the alpine talus.
    for(let j=0;j<2;j++){
     const u=sign*(j?10+rand()*34:5.83+rand()**1.65*17);
     const x=r.p[0]+right[0]*u+f[0]*rand(),z=r.p[2]+right[2]*u+f[2]*rand();
     const dist=nearest(x,z)[0];if(dist<5.83)continue;
     const alpine=smooth(3270,3750,r.p[1]),field=valnoise(x*.042,z*.042);
     const band=smooth(.21,.81,field+.2*valnoise(x*.12,z*.12)-.1);
     if(rand()>(.14+.28*alpine)*(.27+1.47*band))continue;
     const reach=smooth(6.1,23,dist),outcrop=.45+.71*alpine;
     const radius=.115+rand()**2.66*(.22+1.59*reach)*outcrop*(.26+1.12*band);
     const tone=.411+.23*rand(),warm=rand()*1.18-.27;
     const angle=tau*valnoise(x*.013,z*.013)+1.08*rand();
     shard(bits,bidx,x,z,radius,angle,tone,warm);
     if(radius>.33){
      const n=Math.floor(rand()*3.7);
      for(let l=0;l<n;l++){
       const t=rand()*tau,off=radius*(.66+rand()*1.14),u=x+Math.cos(t)*off,v=z+Math.sin(t)*off;
       if(nearest(u,v)[0]>5.85+radius*.51)
        shard(bits,bidx,u,v,radius*(.18+.39*rand()),angle+rand()*.93,tone*(.92+.15*rand()),warm)
      }
     }
    }
    if(r.p[1]<3840)for(let h=0;h<5;h++){
     let u=sign*(5.28+rand()**1.8*8.4),q=at(road(k+rand()),u),ne=nearest(q[0],q[2]);
     q[1]=ground(q[0],q[2],ne)-.07;
     if(ne[0]>5.25)fol.push(...q,.18+rand()**2*.81,rand(),rand(),4,rand())
    }
   }
  }
  // Paired rally flags, at the start, split controls and summit.
  for(let pos of [8,24,40,4592,7369,9170,11384,13696,15044,17490,END-9,END-2])if(pos>=s&&pos<s+96)for(let sign of [-1,1]){
    let r=road(pos),center=at(r,sign*5.38),right=Vnorm(r.right),f=r.d;
    box(bits,bidx,Vadd(center,[0,1.9,0]),Vmul(right,.038),[0,2.25,0],Vmul(f,.038),[.09,.1,.11]);
    for(let i=0;i<=8;i++){
     for(let j=0;j<2;j++){
      let l=vert(bits,Vadd(center,Vadd(Vmul(right,sign*j*.76),[0,1.1+i*.368,.13*Math.sin(i*.84)*j])),Vmul(f,-1),j,i/8,sign,7);
      if(j&&i) bidx.push(l-3,l-2,l,l-3,l,l-1)
     }
    }
  }
  storeMesh(a,id,...r0.p,66,1);meshes.at(-1).start=s;storeMesh(bits,bidx,...r0.p,112,2);
  if(fol.length)blocks.push({buf:new Float32Array(fol),x:r0.p[0],y:r0.p[1],z:r0.p[2],r:105});
 }
 return {meshes,plants,blocks}
}
