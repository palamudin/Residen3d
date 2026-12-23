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
function nearest(x,z,project=false){
 let best=1e12,ix=-1,n=0;
 const li=buckets.get(key64(x,z));if(!li)return project?[1000,0,-1,1000]:[1000,0];
 for(let j=0;j<li.length;j++){
  let i=li[j],a=ROUTE[i],b=ROUTE[i+1],dx=b[0]-a[0],dz=b[2]-a[2],X=x-a[0],Z=z-a[2];
  let f=lim((X*dx+Z*dz)/(dx*dx+dz*dz)),u=X-dx*f,v=Z-dz*f,dist=u*u+v*v;
  if(dist<best){best=dist;ix=i;n=f}
 }
 let a=ROUTE[ix],b=ROUTE[ix+1],side=((x-a[0])*(a[2]-b[2])+(z-a[2])*(b[0]-a[0]))/ds;
 const distance=Math.sqrt(best),y=lerp(a[1],b[1],n)+side*bankAt(lerp(bend[ix],bend[ix+1],n));
 return project?[distance,y,(ix+n)*ds,side<0?-distance:distance]:[distance,y];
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
// Terrain worker, Lite renderer and contact solver allocate the same anchors
// in course order. Motion never changes the original mesh or the scenery RNG.
const roadsideAnchors=[null];
const stageMarks=[8,24,40,4592,7369,9170,11384,13696,15044,17490,END-9,END-2];
function pinObstacle(o){
 o.id=roadsideAnchors.length;
 roadsideAnchors.push(o);
 return o
}
function insertBarrier(inventory,o){
 const {bins,bin}=inventory;
 for(let i=bin(o.s0-5-o.radius);i<=bin(o.s1+5+o.radius);i++){
  bins[i].push(o);
  if(o.mass)o.bins.push(bins[i])
 }
}
function buildRoadside(side){
 const count=Math.ceil(END/2),pieces=new Uint8Array(count);
 const nodes=new Array(count),bins=Array.from({length:Math.ceil(END/8)},()=>[]);
 const bin=s=>lim(Math.floor(s/8),0,bins.length-1);
 const node=i=>nodes[i]||(nodes[i]={});
 function barrier(kind,s0,s1,x,radius,bottom,top){
  const obstacle={kind,side,s0,s1,x:x*side,radius,bottom,top,broken:false};
  if(kind==='rock'||kind==='block'){
   obstacle.bins=[];
   obstacle.mass=kind==='block'?1190:Math.round(8500*radius**3);
   obstacle.vx=obstacle.vy=obstacle.vs=0
  }
  if(kind!=='rail'&&kind!=='berm')pinObstacle(obstacle);
  if(kind==='end')obstacle.strength=21000;
  if(kind==='post')obstacle.strength=radius===.071?7000:2000;
  // Pad both ends of the query for a moving, rotating hull. Overlapping
  // bins reference one object so an impact can be tracked through a seam.
  insertBarrier({bins,bin},obstacle);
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
  // Adjacent spans share the joint, even across separate 96 m draw calls.
  // Only the two actual terminals have end faces.
  const joint=j=>pinObstacle({s0:j*2,x:5.15*side,drop:0});
  let a=joint(first);
  for(let j=first;j<i;j++){
   const rail=node(j).rail=barrier('rail',2*j,2*j+2,5.15,.066,.445,.797);
   rail.a=a;rail.b=a=joint(j+1);
   rail.start=j===first;rail.finish=j===i-1;rail.strength=90000
  }
  for(const j of [first,i])node(j).end=barrier('end',2*j,2*j,5.175,.122,-.31,.81)
 }
 for(let i=1;i<count;i++){
  const k=i*2,n=nodes[i];
  if(n?.end)continue;
  if(n?.rail){
   if(k%4===0||n.arrow)n.post=barrier('post',k,k,5.286,.071,-.34,n.arrow?1.38:.758)
  }else if(n?.arrow) n.post=barrier('post',k,k,5.15,.048,-.44,1.38);
  else if(k%24===0)node(i).post=barrier('post',k,k,5.15,.074,-.32,.955);
  else if(k>48&&k<END-30&&!nodes[i-1]&&!nodes[i+1]){
   // Sparse cast safety segments on open shoulders. Angular talus gets
   // more frequent uphill. Smaller visual chips stay in the static mesh.
   const h=hash01(i,side*7717);
   if(h<.008)node(i).block=barrier('block',k-.72,k+.72,5.28,.28,-.18,.76);
   else if(h<.025+.034*smooth(4800,15500,k)){
    const rad=.27+.23*hash01(i,side*331);
    node(i).rock=barrier('rock',k,k,5.10+rad+.21*hash01(i,side*37),rad,-.18,rad*1.27)
   }
  }
 }
 for(const pos of stageMarks){
  const flag=node(Math.round(pos*.5)).flag=barrier('post',pos,pos,5.38,.038,-.35,4.15);
  flag.strength=820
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
road.obstacleX=(o,s)=>o.kind==='rail'?lerp(o.a.x,o.b.x,lim((s-o.s0)*.5)):o.x;
// The GPU and Lite share these column-vector transforms. Static geometry
// has id 0. An empty active list costs one length check per solver tick.
(()=>{
 const identity=[1,0,0,0, 0,1,0,0, 0,0,1,0];
 const matrix=road.damageTransforms=new Float32Array(12*roadsideAnchors.length);
 for(let i=0;i<matrix.length;i+=12)matrix.set(identity,i);
 const moved=new Map(),active=new Set(),falling=new Map(),intrusions=new Set();
 road.damageRevision=0;road.damageBegin=Infinity;road.damageEnd=-1;
 road.damageDirty=new Set();
 road.looseOnRoad=false;
 const center=o=>o.s1===undefined?o.s0:(o.s0+o.s1)*.5;
 road.damagePoint=id=>{
  const o=roadsideAnchors[id];
  return at(road(center(o)),o.x)
 };
 function dirty(id){
  road.damageDirty.add(id);
  road.damageBegin=Math.min(road.damageBegin,id);
  road.damageEnd=Math.max(road.damageEnd,id);
  road.damageRevision++
 }
 function remember(o){
  if(!moved.has(o))moved.set(o,{...o});
  return moved.get(o)
 }
 // Rotation around an anchored base (pole), or the current mass centre
 // (tumbling stone). Compose the pivot translation in double precision.
 function pose(o,dx=0,ds=0,angle=0){
  const base=moved.get(o),r=road(center(base));
  const lift=o.mass?(base.top+base.bottom)*.5:0;
  const dy=o.mass?o.bottom-base.bottom:-(o.drop||0);
  const a=at(r,base.x,lift),b=at(road(center(o)),o.x,lift+dy);
  const mat=identity.slice();
  if(angle){
   const u=Vadd(Vmul(r.right,dx),Vmul(r.d,ds)),l=Math.hypot(u[0],u[2])||1;
   const x=u[0]/l,z=u[2]/l,s=Math.sin(angle),c=Math.cos(angle),v=c-1;
   mat[0]+=v*x*x;mat[1]=s*x;mat[2]=v*x*z;
   mat[4]=-s*x;mat[5]=c;mat[6]=-s*z;
   mat[8]=v*x*z;mat[9]=s*z;mat[10]+=v*z*z
  }
  for(let j=0;j<3;j++){
   const i=j*4;
   mat[i+3]=b[j]-mat[i]*a[0]-mat[i+1]*a[1]-mat[i+2]*a[2]
  }
  matrix.set(mat,12*o.id);dirty(o.id)
 }
 function reindex(o){
  for(const bin of o.bins)bin.splice(bin.indexOf(o),1);
  o.bins.length=0;
  if(o.x<3.5)insertBarrier(roadside[0],o);
  if(o.x> -3.5)insertBarrier(roadside[1],o);
  if(Math.abs(o.x)<5.05)intrusions.add(o);else intrusions.delete(o);
  road.looseOnRoad=intrusions.size>0
 }
 function bendRail(ob,s,energy,ix){
  const side=ob.side,dir=Math.sign(ix)||side;
  const depth=energy/90000*1.24;
  // Tension spreads a dent beyond the loaded span. Shared joints never
  // separate at a splice. A torn span folds down between the surviving runs.
  for(let k=ob.s0-4;k<=ob.s1+4;k+=2){
   const node=roadsideAt(k,side),prev=roadsideAt(k-2,side)?.rail;
   const joint=node?.rail?.a||prev?.b;
   if(!joint)continue;
   const base=remember(joint),core=k===ob.s0||k===ob.s1;
   const scale=1-smooth(.2,5.2,Math.abs(k-s));
   joint.x=base.x+lim(joint.x-base.x+depth*dir*scale,-1.5,1.5);
   joint.drop=ob.broken&&core?.78:Math.max(joint.drop,.17*Math.abs(joint.x-base.x));
   pose(joint);
   for(const span of [prev,node?.rail])if(span){
    const orig=remember(span);
    span.x=(span.a.x+span.b.x)*.5;
    span.top=orig.top-Math.min(span.a.drop,span.b.drop);
    span.bottom=orig.bottom-Math.max(span.a.drop,span.b.drop)
   }
   const pole=node.end||node.post;
   if(!pole||pole.broken)continue;
   const orig=remember(pole),shift=joint.x-base.x;
   pole.x=orig.x+shift*.45;
   if(Math.abs(shift)>.6||joint.drop>.48){
    pole.broken=true;pole.strength=0
   }
   const angle=pole.broken?1.57:Math.atan(Math.abs(shift)*.94);
   pole.top=orig.top*Math.cos(angle);
   pose(pole,Math.sign(shift)||dir,0,angle)
  }
 }
 road.yieldObstacle=(o,s,side,energy,ix=0,is=0,iy=0)=>{
  if(o.broken||o.kind==='berm')return 0;
  const base=remember(o);
  if(o.mass){
   o.vx+=ix/o.mass;o.vs+=is/o.mass;o.vy+=iy/o.mass;
   active.add(o);
   return energy
  }
  const spent=lim(energy,0,o.strength);
  o.strength-=spent;o.broken=o.strength<=0;
  if(o.kind==='rail')bendRail(o,lim(s,o.s0,o.s1),spent,ix);
  else{
   const dx=ix||(!is?side:0),len=Math.hypot(dx,is)||1;
   if(o.broken){
    // The root has failed. Spin down about the foot, then stay down until
    // the course resets. A short lightweight marker falls faster than a mast.
    const inertia=(o.kind==='end'?32:8)*base.top*base.top/3;
    falling.set(o,{dx,is,angle:Math.acos(lim(o.top/base.top)),omega:lim(.5*len/inertia,2.1,27)});
    return spent
   }
   const angle=.74*(1-o.strength/base.strength);
   o.top=base.top*Math.cos(angle);
   o.x=base.x+base.top*.45*Math.sin(angle)*dx/len;
   pose(o,dx,is,angle)
  }
  return spent
 };
 road.stepObstacles=dt=>{
  if(!active.size&&!falling.size)return;
  for(const [o,t] of falling){
   const base=moved.get(o);
   t.omega+=dt*14.715*Math.sin(t.angle)/base.top;
   t.angle=Math.min(PI*.5,t.angle+dt*t.omega);
   o.top=base.top*Math.cos(t.angle);
   pose(o,t.dx,t.is,t.angle);
   if(t.angle>=PI*.5)falling.delete(o)
  }
  for(const o of active){
   const base=moved.get(o),rock=o.kind==='rock';
   const speed=Math.hypot(o.vx,o.vs),s=center(o),x=o.x;
   o.x+=o.vx*dt;o.s0+=o.vs*dt;o.s1+=o.vs*dt;
   o.vy-=9.81*dt;
   // Slide down from the partially embedded footing onto the lane. Blunt
   // blocks skid to a stop while angular stones bounce and roll.
   const edge=Math.abs(o.x),travel=Math.hypot(o.x-base.x,center(o)-center(base));
   let floor=-.012*edge;
   if(edge>road.berm){
    const k=center(o),p=at(road(k),o.x),land=ground(p[0],p[2],[edge,p[1]])-p[1];
    const lip=bermCrest(2*Math.floor(k*.5),Math.sign(o.x));
    if(edge<6.35)floor+=lip*(edge-road.berm)/.4;
    else floor=edge>7.22?land:Math.max(land,floor+lerp(lip,-.4,(edge-6.35)/.87))
   }
   const rest=lerp(base.bottom,floor,smooth(.02,.45,travel));
   o.bottom+=o.vy*dt;
   if(o.bottom<=rest){
    o.bottom=rest;o.vy=o.vy<-.9?-o.vy*(rock?.34:.12):0;
    // Rough shoulder contacts shear off speed fastest at high slip.
    const drag=Math.max(0,1-((rock?5.2:7.3)+(rock?.21:.17)*speed*speed)*dt/(speed||1));
    o.vx*=drag;o.vs*=drag
   }
   o.top=o.bottom+base.top-base.bottom;
   if(s!==center(o)||x!==o.x)reindex(o);
   pose(o,o.x-base.x,center(o)-center(base),rock?travel/o.radius:0);
   if(speed<.05&&!o.vy){
    o.vx=o.vs=0;active.delete(o)
   }
  }
 };
 road.resetObstacles=()=>{
  for(const [o,base] of moved){
   Object.assign(o,base);
   if(o.mass)reindex(o);
   if(o.id){matrix.set(identity,12*o.id);dirty(o.id)}
  }
  active.clear();falling.clear();moved.clear();intrusions.clear();road.looseOnRoad=false
 }
})();
// Piled shoulder material has a gentle, irregular crest beyond the gravel.
function bermCrest(k,side){
 return .255+.055*(valnoise(k*.112,side*6.35)-.5)+.03*(hash01(k,side)-.5)
}
// WebGPU, its worker and headless drives consume the same deterministic
// placement stream. A separate road projection leaves the instance data
// untouched. The signed lateral distance separates opposite verges.
const scatterStep=(x,z)=>{let d=nearest(x+32,z+32)[0];return d<54?2:d<87?4:16};
function mountainRandom(){
 let seed=59628;
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function plantPatch(plants,rand,X,Z,center,nearPatch){
 if(center>=3730)return;
 const trees=[],distance=[],station=[],cnt=nearPatch?1850:285;
 for(let j=0;j<cnt;j++){
  let x=X+rand()*256,z=Z+rand()*256,ne=nearest(x,z,true),y=ground(x,z,ne);
  let dens=1-smooth(3250,3640+130*(valnoise(x*.014,z*.014)-.6),y);
  if(ne[0]<6.8||rand()>dens*(.21+1.18*valnoise(x*.022,z*.022)))continue;
  let ht=(6+16*rand()**.8)*(.5+.5*dens);
  if(ne[0]<12)ht*=.75;
  trees.push(x,y-.69,z,ht,rand(),rand(),Math.floor(4*rand()),rand());
  distance.push(ne[3]);station.push(ne[2])
 }
 if(trees.length)plants.push({buf:new Float32Array(trees),x:X+128,y:center,z:Z+128,r:300,
   roadDistance:new Float32Array(distance),roadStation:new Float32Array(station)})
}
// Only needed if a physics-only drive leaves the road without a renderer.
function forestOnly(){
 const plants=[],rand=mountainRandom();
 for(let Z=-1536;Z<11520;Z+=256)for(let X=-5632;X<1792;X+=256){
  let near=false;
  for(let z=Z;z<Z+256&&!near;z+=64)for(let x=X;x<X+256;x+=64)if(scatterStep(x,z)<16){near=true;break}
  plantPatch(plants,rand,X,Z,dem(X+128,Z+128),near)
 }
 return plants
}
// Spatial hashing in world XZ makes switchbacks, changing camera LOD and
// reversed travel irrelevant. Each occupied 256 m square owns a 32² page
// of eight-metre bins. One uint per tree links back into its original buffer.
let treeGrid;
road.bindTrees=(plants,lite=false)=>{
 const pages=new Map(),chunks=[];
 let count=0;
 for(const group of plants){
  const buf=group.buf,n=buf.length/8;
  if(n>65536||chunks.length>=65535)throw Error('Forest group exceeds trunk index range');
  const next=new Uint32Array(n);
  const id=(chunks.push({buf,next})<<16)>>>0;
  for(let i=0;i<n;i++){
   const x=Math.floor(buf[i*8]/8),z=Math.floor(buf[i*8+2]/8);
   const key=(x>>5)*4096+(z>>5),cell=(x&31)+32*(z&31);
   let heads=pages.get(key);
   if(!heads)pages.set(key,heads=new Uint32Array(1024));
   next[i]=heads[cell];heads[cell]=id+i
  }
  count+=n
 }
 // Stem segments occupy the first 18 slots of each of the 16 recipes.
 // Their taper and lean share the live tree's transform. Lite's sprite
 // trunks are straight, with the same taper law and a shorter buried root.
 const recipe=!lite&&typeof pineRecipes==='function'?pineRecipes().parts:null;
 const stems=recipe&&Array.from({length:16},(_,i)=>recipe.slice(i*12288,i*12288+216));
 return treeGrid={count,query(x,z,r,out){
  out.length=0;
  const X=Math.floor((x+r)/8),Z=Math.floor((z+r)/8);
  for(let b=Math.floor((z-r)/8);b<=Z;b++)for(let a=Math.floor((x-r)/8);a<=X;a++){
   const page=pages.get((a>>5)*4096+(b>>5));
   if(!page)continue;
   for(let q=page[(a&31)+32*(b&31)];q;){
    const {buf,next}=chunks[(q>>>16)-1],j=q&65535,i=j*8;
    q=next[j];
    const px=buf[i],pz=buf[i+2],height=buf[i+3],base=buf[i+1];
    if((px-x)**2+(pz-z)**2>r*r)continue;
    const s=buf[i+7]%1,k=4*buf[i+6]+Math.floor(4*s);
    const stem=stems?.[k],yaw=buf[i+5]*6.283185+s*3.18,scale=(.82+.36*buf[i+4])*height;
    out.push({x:px,z:pz,base,height,stem,rx:Math.cos(yaw)*scale,rz:Math.sin(yaw)*scale,
      top:base+(stem?stem[209]:.96)*height})
   }
  }
  return out
 }}
};
road.trunks=(x,z,r,out)=> (treeGrid||road.bindTrees(forestOnly())).query(x,z,r,out);
function worldData(plantField=false){
 const rand=mountainRandom();
 const meshes=[],plants=[],blocks=[];
 let attachment=0;
 const vert=(a,p,n,t,u,v,k)=>{
  const i=a.length/10;
  a.push(p[0],p[1],p[2],n[0],n[1],n[2],t,u,v,k+64*attachment);
  return i
 };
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
 // Terrain and understory sample the same 64 m cell resolution. A tuft
 // needs a triangle lookup, not another nearest-road search for its LOD.
 const cellStep=new Map();
 function step(x,z){
  const key=key64(x,z);
  let q=cellStep.get(key);
  if(!q){q=scatterStep(x,z);cellStep.set(key,q)}
  return q
 }
 // Grass and the terrain use the same triangle diagonal and the same
 // 64 m patch grid. Two words per original sample, no per-blade database.
 // The first 116*204 words index pages with 4, 16 or 32 intervals.
 let soil,soilEnd=116*204;
 if(plantField){
  let length=soilEnd;
  for(let z=-1536;z<11520;z+=64)for(let x=-5632;x<1792;x+=64)
   length+=2*(64/step(x,z)+1)**2;
  soil=new Uint32Array(length)
 }
 for(let Z=-1536;Z<11520;Z+=256)for(let X=-5632;X<1792;X+=256){
  let a=[],id=[];
  let center=dem(X+128,Z+128),nearPatch=false;
  const point=(x,z,regular=false)=>{
   let p=nearest(x,z,plantField&&regular),h=ground(x,z,p),u=dem(x-7,z)-dem(x+7,z),v=dem(x,z-7)-dem(x,z+7);
   if(soil&&regular){
    // Millimetre vertical precision. Road level follows banking. Keep
    // the embankment crest so the narrow verge can sit on the road mesh.
    const rim=p[0]<12?bermCrest(2*Math.floor(p[2]/2),p[3]>0?1:-1):.25;
    soil[soilEnd++]=Math.round(lim(h-1024,0,4095)*512)+2097152*Math.round(Math.min(63.96,p[0])*32);
    soil[soilEnd++]=Math.round(lim(p[1]-1024,0,4095)*512)+2097152*Math.round(rim*1024);
   }
   return vert(a,[x,h,z],Vnorm([u,14,v]),Math.min(80,p[0]),valnoise(x/46,z/46),valnoise(x/12,z/12),0)
  };
  for(let z=Z;z<Z+256;z+=64)for(let x=X;x<X+256;x+=64){
   let q=step(x,z),n=64/q,st=a.length/10;
   if(q<16)nearPatch=true;
   if(soil)soil[(z/64+24)*116+x/64+88]=64*soilEnd+n;
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)point(x+i*q,z+j*q,true);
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
  plantPatch(plants,rand,X,Z,center,nearPatch);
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
 function footing(x,z,height=ground){
  const q=step(Math.floor(x/64)*64,Math.floor(z/64)*64);
  let X=Math.floor(x/q)*q,Z=Math.floor(z/q)*q,u=(x-X)/q,v=(z-Z)/q;
  let s=q;
  if(u+v>1){X+=q;Z+=q;u=1-u;v=1-v;s=-q}
  const y=height(X,Z),a=height(X+s,Z)-y,b=height(X,Z+s)-y;
  return [y+u*a+v*b,a/s,b/s]
 }
 // A seven-point shard is enough for small chips. Its top is a broken
 // triangular slab with three different edge heights.
 const chip=(()=>{
  const p=[[-1,-1,-.71],[.91,-1,-1],[.94,-1,.66],[-.68,-1,.96],[-.62,.8,-.48],[.82,.41,-.25],[-.18,1,.64]];
  return [[0,1,2,3],[4,6,5],[0,4,5],[0,5,1],[1,5,2],[2,5,6],[2,6,3],[3,6,4],[3,4,0]].map(f=>f.map(i=>p[i]))
 })();
 // Keep a sparse footprint of exposed granite while seeding the ground cover.
 // The shorter radius leaves pockets along the sunken sides of each shard.
 const outcrops=new Map();
 function rockFootprint(x,z,r){
  if(r<.22)return;
  r*=.76;
  for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++)
   for(let j=Math.floor((z-r)/4);j<=Math.floor((z+r)/4);j++){
    const key=i*8192+j;
    if(!outcrops.has(key))outcrops.set(key,[]);
    outcrops.get(key).push(x,z,r*r)
   }
 }
 function onRock(x,z){
  const list=outcrops.get(Math.floor(x/4)*8192+Math.floor(z/4));
  if(list)for(let i=0;i<list.length;i+=3)
   if((x-list[i])**2+(z-list[i+1])**2<list[i+2])return true;
  return false
 }
 function shard(a,id,x,z,radius,heading,tone,warm){
  rockFootprint(x,z,radius);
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
 // The mobile pieces use the same granite prototypes as static talus. Their
 // dimensions and tint come from the anchor, independent of the scatter RNG.
 function looseStone(a,id,r,o,right,f){
  const R=o.radius,base=at(r,o.x,(o.top+o.bottom)/2);
  const faces=granite[o.id%granite.length],tone=.39+.19*hash01(o.id,57);
  for(const face of faces){
   // Local +Z points back down the road to preserve outward winding.
   const p=face.map(([x,y,z])=>Vadd(base,Vadd(Vmul(right,x*R),Vadd([0,y*(o.top-o.bottom)*.5,0],Vmul(f,-z*R)))));
   const n=Vnorm(cross3(Vsub(p[1],p[0]),Vsub(p[2],p[0]))),v=a.length/10;
   for(let i=0;i<face.length;i++){
    const b=tone*(.85+.17*face[i][1]);
    vert(a,p[i],n,b*1.07,b*.954,b*.872,8);
    if(i>=2)id.push(v,v+i-1,v+i)
   }
  }
 }
 function concrete(a,id,r,o,right,f){
  // Battered precast sides, low foot, narrow top, and amber end reflectors.
  const profile=[[-.28,o.bottom],[.28,o.bottom],[.28,.09],[.128,.37],[.096,o.top],[-.096,o.top],[-.128,.37],[-.28,.09]];
  const p=(i,z)=>at(r,o.x+profile[i][0],profile[i][1]).map((v,j)=>v+f[j]*z);
  for(let i=0;i<profile.length;i++){
   const j=(i+1)%profile.length,u=p(i,-.945),v=p(j,-.945),w=p(i,.945);
   const n=Vnorm(cross3(f,Vsub(v,u))),l=a.length/10;
   for(const q of [u,w,v,p(j,.945)])vert(a,q,n,.64,.613,.56,3);
   id.push(l,l+1,l+2,l+1,l+3,l+2)
  }
  for(const sign of [-1,1]){
   const v=a.length/10;
   for(let i=0;i<profile.length;i++)vert(a,p(i,.945*sign),Vmul(f,sign),.54,.52,.465,3);
   for(let i=1;i<profile.length-1;i++)id.push(v,v+i,v+i+1);
   box(a,id,Vadd(at(r,o.x,.617),Vmul(f,sign*.95)),Vmul(right,.075),[0,.049,0],Vmul(f,.008),[1,.42,.083],5)
  }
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
 // Associate low growth with the actual stand, independent of camera or LOD.
 // Keep the rock/tree random stream intact: all additional variation comes
 // from the location of the parent tree and the grass seeds already sampled.
 const underwood=[];
 for(const {buf,roadDistance,roadStation} of plants)for(let i=0;i<roadStation.length;i++){
  const span=Math.abs(roadDistance[i]);
  if(span>29)continue;
  const j=i*8,x=buf[j],z=buf[j+2],s=roadStation[i];
  const wet=valnoise(x*.083,z*.083),sun=valnoise(x*.022,z*.022);
  if(buf[j+4]>.22+.68*wet-.14*sun)continue;
  const bucket=Math.floor((s+24)/96);
  (underwood[bucket]??=[]).push([x,z,wet])
 }
 // Cache shared terrain corners when placing clusters. The DEM alone can
 // differ from a rendered triangle by several blade lengths on a steep bank.
 const roots=new Map(),beds=new Map();
 function floorAt(x,z){
  const key=x*16384+z;
  if(!roots.has(key))roots.set(key,ground(x,z));
  return roots.get(key)
 }
 // Retain the same eight floats per card. A cell stays compact even on a
 // switchback where route stations on opposite sides of a slope are adjacent.
 function sprig(x,z,ne,foot,h,seed,dry,kind,turn,count){
  const span=ne[0],slope=foot[1]**2+foot[2]**2;
  if(span<(kind===8?8.25:kind===6?6.92:5.43)||h<.082||slope>1.66-.65*seed||onRock(x,z))return;
  let y=foot[0],grade=0;
  if(kind===9)grade=Math.cos(tau*turn)*foot[1]+Math.sin(tau*turn)*foot[2];
  if(span<7.22){
   // Match the shoulder strip, including its irregular crest.
   const k=2*Math.floor(ne[2]/2),side=ne[3]>0?1:-1;
   const top=lerp(bermCrest(k,side),bermCrest(k+2,side),(ne[2]-k)/2);
   const lip=span<5.95?.14*(span-5.95)/.62:span<6.35?top*(span-5.95)/.4:
              lerp(top,-.4,(span-6.35)/.87);
   const shoulder=ne[1]+lip-.012*span;
   if(kind===9&&shoulder>y){
    const r=road(ne[2]),crossSlope=(span<5.95 ? .14/.62 : span<6.35 ? top/.4 : (-.4-top)/.87)-.012;
    const delta=tau*turn-r.heading;
    grade=(r.bank+crossSlope*side)*Math.cos(delta)-r.grade*Math.sin(delta)
   }
   y=Math.max(y,shoulder)
  }
  const key=Math.floor(x/40)*4096+Math.floor(z/40);
  let bed=beds.get(key);
  if(!bed){bed={chunks:[],used:0};beds.set(key,bed)}
  // Sink the root mat on steep ground so its outer blades meet the hillside.
  y-=.012+h*(.015+.064*Math.sqrt(slope));
  for(let i=0;i<count;i++){
   const phase=(seed+i*.382)%1,angle=tau*turn+i*(PI/count+.32*(seed-.5));
   const offset=bed.used&511;
   if(!offset)bed.chunks.push(new Float32Array(512));
   const a=bed.chunks[bed.chunks.length-1];
   a[offset]=x;a[offset+1]=y;a[offset+2]=z;
   a[offset+3]=h*(i&&kind!==8 ? .73+.22*phase : 1);
   a[offset+4]=phase;a[offset+5]=dry;
   // Wide strips carry their signed grade in the species' fractional bits.
   a[offset+6]=kind===9?9.5+.25*lim(grade,-1.9,1.9):kind;
   a[offset+7]=angle;
   bed.used+=8
  }
 }
 // Pikes Peak goes from dry montane forest through spruce, stunted conifers
 // and short sedge mats to mainly bare talus. South-facing slopes lose water
 // faster (world +Z points south). Use independent scales for drainage, scree
 // and the close, irregular edges of each clump. No camera or clock input.
 function tuft(x,z,ne,size,seed,pair,turn,wood=false,shade=0){
  const span=ne[0];
  if(span<5.43||size<.09)return;
  const foot=footing(x,z,floorAt),y=foot[0],slope=foot[1]**2+foot[2]**2;
  if(slope>1.66)return;
  const patch=valnoise(x*.47,z*.47),wash=valnoise(x*.059,z*.059);
  const wet=lim(.64*wash+.36*valnoise(x*.18,z*.18)+.22*foot[2]+.15*shade-.14*slope);
  const treeline=smooth(3340,3600,y+110*(.5-wash));
  const scree=smooth(3600,4250,y+155*(valnoise(x*.042,z*.042)-.5));
  const verge=smooth(5.39,6.25,span);
  const density=(.16+.81*wet+.31*patch+.13*shade)*(.31+.69*verge)*(1-.96*scree);
  if(pair>density||onRock(x,z))return;
  const dry=lim(.79-.82*wet+.34*treeline+.25*scree+.28*(seed-.5)+.15*slope-.1*shade);
  const id=Math.floor(seed*2147483647),roll=hash01(id,31);
  const alpine=treeline>hash01(id,39);
  const kind=alpine?5:wood?(shade&&span>8.25&&roll<.23?8:6):4;
  const height=(.55+.36*patch+.34*wet)*(.66+.34*verge);
  const h=kind===8?(.62+1.23*seed)*height:kind===5?(.112+.245*size)*height*(1-.33*scree):
          size*height*(kind===6?1.13:.88);
  sprig(x,z,ne,foot,h,seed,dry,kind,turn,kind>=6?3:2);
  // An irregular skirt of shorter tufts and occasional flowering stems.
  // Each satellite samples its own triangle (including the berm), rather
  // than sharing one floating horizontal plane across a road cut.
  const n=Math.floor(.56+1.43*patch+1.47*wet+.72*shade+hash01(id,43));
  const bloom=wet>.51&&shade<.75&&scree<.48&&valnoise(x*.24+17,z*.24)>.71;
  for(let j=0;j<n;j++){
   const t=turn+j*.381966+.14*hash01(id,j),angle=t*tau;
   const radius=(.21+.41*hash01(id,7+j))*(1+.35*j)*(kind>=6?1.58:.9);
   const u=x+Math.cos(angle)*radius,v=z+Math.sin(angle)*radius;
   // Beyond the berm only the distance threshold matters. A satellite
   // cannot be closer to any section of road than span minus its radius.
   const edge=span-radius>7.22?ne:nearest(u,v,true);
   if(edge[0]<5.43)continue;
   const p=hash01(id,17+j),flower=bloom&&p>.78;
   const scale=flower ? .32+.27*p : (alpine ? .16 : .24)+.13*patch;
   const small=scale*(.51+.54*p)*(1-.31*treeline)*smooth(5.28,5.86,edge[0]);
   sprig(u,v,edge,footing(u,v,floorAt),small,p,lim(dry+.22*(p-.5)),flower?7:alpine?5:4,
     t+.11,p<.36||flower?2:1)
  }
 }
 // Connected strips of fine blades fill the forest verge between the
 // individual bunches. Breaks follow runoff and exposed cuts over metres
 // rather than tossing a separate coin for each blade.
 function verge(k,side){
  const r=road(k),low=1-smooth(3380,3790,r.p[1]);
  if(!low)return;
  const wash=valnoise(k*.067,side*8.05);
  const vigor=low*smooth(.065,.44,wash+.11*valnoise(k*.26,side*11.2));
  if(vigor<.04)return;
  const id=(k+83)*side;
  for(let j=0;j<7;j++){
   const seed=hash01(id,69+j),edge=j<4;
   if(hash01(id,83+j)>vigor*(j===0 ? .64 : edge ? 1.13 : .91))continue;
   const span=edge ? 5.58+j*.255+.22*(seed-.5) : 6.7+(j-4)*1.55+seed*1.1;
   const shift=hash01(id,97+j),lean=(hash01(id,113+j)-.5)*(edge ? .56 : 1.9);
   const x=r.p[0]+r.right[0]*side*span+r.d[0]*shift,z=r.p[2]+r.right[2]*side*span+r.d[2]*shift;
   const ne=nearest(x,z,true),foot=footing(x,z,floorAt);
   const wet=lim(.57*wash+.43*valnoise(x*.34,z*.34)+.15*foot[2]);
   const dry=lim(.68-.66*wet+.26*(1-low)+.13*(seed-.5));
   const h=(.17+.22*wet+.17*hash01(id,129+j))*(j===0 ? .65 : 1)*(.54+.46*low);
   sprig(x,z,ne,foot,h,seed,dry,9,(r.heading-PI*.5+lean)/tau,1)
  }
 }
 function grove(fol,patches){
  if(!patches)return;
  for(const [x,z,wet] of patches){
   const root=Math.round(x*169),salt=Math.round(z*127);
   const a=tau*hash01(root,salt),spacing=.81+2.3*wet;
   const X=x+spacing*Math.cos(a),Z=z+spacing*Math.sin(a);
   const density=3+6*wet,scale=.57+.56*hash01(root-7,salt);
   for(let i=0;i<density;i++){
    const angle=a+i*2.4+hash01(root,salt+i);
    const r=Math.sqrt(i)*(.32+.63*hash01(root+i,salt));
    const u=X+Math.cos(angle)*r,v=Z+Math.sin(angle)*r;
    const seed=hash01(root+i,salt+13),sage=i<2||seed>.69;
    const reach=(sage?scale:.61)*(.61+.39*seed)*(1-i*.045);
    fol.push([u,v,nearest(u,v,true),reach,seed,hash01(root+i,salt-7),angle/tau,sage,.63+.37*wet])
   }
  }
 }
 // Continuous road ribbons, banks, barrier runs, roadside talus and alpine grasses.
 for(let s=-24;s<END+20;s+=96){
  let a=[],id=[],r0=road(s+48),fol=[],bits=[],bidx=[];
  grove(fol,underwood[(s+24)/96]);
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
       attachment=(u===r?entry.rail.a:entry.rail.b).id;
       const adj=section[Math.min(section.length-1,a+1)],pr=section[Math.max(0,a-1)];
       const norm=Vnorm(Vadd(Vmul(u.right,-sign*(adj[0]-pr[0])),[0,adj[1]-pr[1],0]));
       last=vert(bits,at(u,entry.rail.x+sign*xx,hh),norm,.62,.64,.65,4);
      }
      if(a)bidx.push(last-3,last-2,last,last-3,last,last-1);
     }
     if(entry.post){
      attachment=entry.rail.a.id;
      box(bits,bidx,at(r,5.058*sign,.679),Vmul(right,.024),[0,.022,0],Vmul(f,.022),[.19,.173,.156]);
      if(k%12===0)box(bits,bidx,at(r,5.067*sign,.761),Vmul(right,.017),[0,.029,0],Vmul(f,.08),[.99,.41,.079],5)
     }
    }
    if(entry?.end){attachment=entry.end.id;terminal(bits,bidx,r,entry.end,f,right)}
    if(entry?.post){
     attachment=entry.post.id;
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
    if(entry?.rock){attachment=entry.rock.id;looseStone(bits,bidx,r,entry.rock,right,f)}
    if(entry?.block){attachment=entry.block.id;concrete(bits,bidx,r,entry.block,right,f)}
    attachment=0;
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
    // Above the old cutoff use a separate stream so granite placement and
    // all collision anchors remain identical below and above treeline.
    const high=r.p[1]>=3840;
    if(r.p[1]<4260)for(let h=0;h<5;h++){
     let serial=h*8;
     const draw=high?()=>hash01((k+61)*sign,serial++):rand;
     const u=sign*(5.28+draw()**1.8*8.4),q=at(road(k+draw()),u),ne=nearest(q[0],q[2],true);
     if(ne[0]>5.25){
      const size=.21+draw()**2*.74,seed=draw(),pair=draw(),turn=draw();
      const sage=ne[0]>7.1&&size>.56&&seed>.68;
      fol.push([q[0],q[2],ne,size*smooth(5.23,5.8,ne[0]),seed,pair,turn,sage])
     }
    }
   }
  }
  // Paired rally flags, at the start, split controls and summit.
  for(let pos of stageMarks)if(pos>=s&&pos<s+96)for(let sign of [-1,1]){
    attachment=roadsideAt(Math.round(pos*.5)*2,sign).flag.id;
    let r=road(pos),center=at(r,sign*5.38),right=Vnorm(r.right),f=r.d;
    box(bits,bidx,Vadd(center,[0,1.9,0]),Vmul(right,.038),[0,2.25,0],Vmul(f,.038),[.09,.1,.11]);
    for(let i=0;i<=8;i++){
     for(let j=0;j<2;j++){
      let l=vert(bits,Vadd(center,Vadd(Vmul(right,sign*j*.76),[0,1.1+i*.368,.13*Math.sin(i*.84)*j])),Vmul(f,-1),j,i/8,sign,7);
      if(j&&i) bidx.push(l-3,l-2,l,l-3,l,l-1)
     }
    }
    attachment=0;
  }
  storeMesh(a,id,...r0.p,66,1);meshes.at(-1).start=s;storeMesh(bits,bidx,...r0.p,112,2);
  for(const seed of fol)tuft(...seed);
  if(r0.p[1]<3810)for(let k=s;k<s+96;k++){verge(k,-1);verge(k,1)}
  roots.clear()
 }
 // Tight three-dimensional bounds matter at hairpins. Include the tallest
 // card, its full horizontal spread and its wind excursion in the sphere.
 for(const bed of beds.values()){
  const buf=new Float32Array(bed.used);
  for(let i=0;i<bed.chunks.length;i++)buf.set(bed.chunks[i].subarray(0,bed.used-i*512),i*512);
  bed.chunks.length=0;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<buf.length;i+=8){
   x0=Math.min(x0,buf[i]);x1=Math.max(x1,buf[i]);
   y0=Math.min(y0,buf[i+1]);y1=Math.max(y1,buf[i+1]+buf[i+3]);
   z0=Math.min(z0,buf[i+2]);z1=Math.max(z1,buf[i+2])
  }
  const x=(x0+x1)*.5,y=(y0+y1)*.5,z=(z0+z1)*.5;
  blocks.push({buf,x,y,z,r:Math.hypot(x-x0,y-y0,z-z0)+3})
 }
 if(soil&&soilEnd!==soil.length)throw Error('Inconsistent field page size');
 return {meshes,plants,blocks,field:soil?[{buf:soil}]:[]}
}
