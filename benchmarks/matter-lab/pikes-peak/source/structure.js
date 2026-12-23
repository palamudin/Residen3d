// Fractures live in a pane's undeformed material coordinates. The dimensions
// below cover HT15 parts 90–97, with room for curvature at the edges.
// The first six values describe the UV projection, the last four locate
// the pane in a 2048-square single-channel texture.
const glassAtlas=(()=>{
 const panes=[
  [1.10,.69,-.55,1.397,-1.277,-.93, 0,1216,704,432],
  [.88,.42,-.24,1.4,0,0, 704,1216,672,432],
  [.36,.42,-1.43,1.4,0,0, 1408,1648,320,400],
  [.72,.42,-1.03,1.4,0,0, 0,1648,704,400],
  [.88,.42,-.24,1.4,0,0, 1376,1216,672,432],
  [.36,.42,-1.43,1.4,0,0, 1728,1648,320,400],
  [.72,.42,-1.03,1.4,0,0, 704,1648,704,400],
  [1.368,.85,-.684,1.40,.35,.883, 0,0,2048,1216]
 ];
 const slots=panes.map(a=>a.slice(6));
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
 function uv(p,x,y,z){
  const [w,h,start,top,base,slope]=panes[p];
  return [((slope?x:z)-start)/w,((top-y)*(p===7?.468:p===0?.36:1)+(z-base)*slope)/h]
 }
 function texel(p,x,y,z){
  const [u,v]=uv(p,x,y,z),[a,b,w,h]=slots[p];
  return [(a+6+(w-12)*u)/2048,(b+6+(h-12)*v)/2048]
 }
 // Each event only appends to the existing graph. All length calculations
 // use metres. A spatial index lets later tips stop at earlier fractures.
 function strike(cage,p,u,v,power,angle,seed,extend=false){
  const [W,H]=panes[p],laminated=p===7;
  const g=cage.fractures[p]??={segments:[],origins:[],tips:[],cells:new Map(),end:0};
  const now=cage.time,segments=g.segments;
  const limit=laminated?5600:1650;
  if(segments.length>=limit)return;
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed*2.3283064365386963e-10};
  const signed=()=>rng()*2-1;
  const {sin,cos,hypot,min,max}=Math;
  const speed=laminated?5.4:11.7;
  let id=segments.length+1;
  function edge(x,y,X,Y,t,dt,width,shine,path,stop){
   let k=1;
   if(X<0)k=min(k,x/(x-X));else if(X>W)k=min(k,(W-x)/(X-x));
   if(Y<0)k=min(k,y/(y-Y));else if(Y>H)k=min(k,(H-y)/(Y-y));
   const left=min(x,X)*20|0,right=max(x,X)*20|0,top=min(y,Y)*20|0,bottom=max(y,Y)*20|0;
   if(stop)for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const set=g.cells.get(i+j*64);if(!set)continue;
    for(const e of set){
     if(e[4]===path)continue;
     const a=e[0]-x,b=e[1]-y,c=e[2],d=e[3],dx=X-x,dy=Y-y;
     const det=dx*d-dy*c;if(Math.abs(det)<1e-9)continue;
     const r=(a*d-b*c)/det,s=(a*dy-b*dx)/det;
     if(r>.002&&r<k&&s>=0&&s<=1)k=r
    }
   }
   if(k<.001||segments.length>=limit)return false;
   X=x+(X-x)*k;Y=y+(Y-y)*k;
   const end=t+dt*k;
   segments.push([x/W,y/H,X/W,Y/H,t,end,width,shine]);
   g.end=max(g.end,end);
   const e=[x,y,X-x,Y-y,path];
   for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const key=i+j*64;
    if(!g.cells.has(key))g.cells.set(key,[]);
    g.cells.get(key).push(e)
   }
   return k>=1
  }
  const forks=[];
  function run(x,y,a,len,t,width,depth=0){
   const path=id++,nodes=[[x,y,t]],step=depth?.012:.019;
   const bend=signed()*.42,pace=speed*(.68+rng()*.7)/(1+.26*depth);
   let s=0,dir=a,next=step*(1.25+rng()*2.7),shine=.63+.48*rng();
   while(s<len-.0001&&segments.length<limit){
    const l=min(len-s,step*(.39+rng()*.98)),q=s/len;
    // Short flaws deflect the tip, but tension keeps its long axis coherent.
    dir+=.21*(a+bend*q-dir)+signed()*(.09+.027*depth)+(rng()<.083?signed()*.43:0);
    const ray=dir+signed()*(.106+.054*depth);
    const X=x+cos(ray)*l,Y=y+sin(ray)*l,dt=l/pace;
    const wide=width*(.61+.39*(1-q))*(.84+.27*rng());
    if(!edge(x,y,X,Y,t,dt,wide,shine*(.79+rng()*.32),path,s>.002||depth>0))return nodes;
    x=X;y=Y;t+=dt;s+=l;nodes.push([x,y,t]);
    if(s>=next&&depth<2){
     next=s+step*(2.1+rng()*6.9);
     if(rng()<(depth?.26:.76)&&forks.length<110){
      const side=rng()<.5?-1:1;
      forks.push([x,y,dir+side*(.34+rng()*.96),min(.24,len*(.11+rng()*.34))*(1-.47*q),
       t+.002+rng()*.013,wide*(.42+rng()*.36),depth+1])
     }
    }
    if(rng()<.24)shine=.52+.63*rng()
   }
   if(depth===0&&g.tips.length<64)g.tips.push({x,y,a:dir,t,width});
   return nodes
  }
  if(extend&&g.tips.length){
   const tips=g.tips.splice(0);
   for(const tip of tips){
    if(rng()<.28){g.tips.push(tip);continue}
    run(tip.x,tip.y,tip.a+.21*signed(),(.10+power*.47)*(.42+rng()),max(now,tip.t),tip.width*.77)
   }
  }
  const cx=u*W,cy=v*H;
  const strength=clamp(power,.025,1);
  const reach=(laminated?.125: .094)+(laminated?1.14:.73)*Math.pow(strength,.82);
  const count=Math.floor((laminated?6:10)+strength*(laminated?10:14)+rng()*3);
  const rays=[],turn=Math.PI*2/count;
  const start=now+.0005;
  g.origins.push({u,v,power:strength,time:now,angle});
  for(let i=0;i<count;i++){
   const a=angle+(i+signed()*.312)*turn;
   // A few long runs carry most of the fracture work.
   const bias=.76+.24*Math.abs(cos(a-angle));
   const len=reach*bias*(i===0?1.17:.13+1.06*rng()**1.6);
   const width=(.40+.61*strength)*(.55+.64*rng())*(i===0?1.17:1);
   rays.push(run(cx,cy,a,len,start+rng()*.002,width))
  }
  // Incomplete curving cross-links terminate on adjacent radial cracks.
  // Different radii and missing sectors prevent a regular spiderweb.
  for(let i=0;i<count;i++){
   const a=rays[i],b=rays[(i+1)%count];
   for(let j=1+Math.floor(rng()*2);j<min(a.length,b.length);j+=2+Math.floor(rng()*4+j*.27)){
    if(rng()>(laminated?.72:.91))continue;
    const [x,y,t]=a[j],r=hypot(x-cx,y-cy)*(.76+rng()*.48);
    let index=1;
    while(index<b.length-1&&hypot(b[index][0]-cx,b[index][1]-cy)<r)index++;
    const [X,Y,T]=b[index],dist=hypot(X-x,Y-y);
    if(dist>.245||dist<.003)continue;
    const n=max(2,Math.ceil(dist/.009)),curve=.048+signed()*.19,path=id++;
    let px=x,py=y,at=max(t,T)+.004+rng()*.022;
    for(let m=1;m<=n;m++){
     const l=m/n,d=l*(1-l)*4*(curve+signed()*.19/n);
     const q=x+(X-x)*l+(Y-y)*d,h=y+(Y-y)*l-(X-x)*d,dt=dist/(speed*n);
     if(!edge(px,py,q,h,at,dt,.24+.26*rng(),.46+.54*rng(),path,true))break;
     px=q;py=h;at+=dt
    }
   }
  }
  for(const fork of forks)run(...fork);
  // The crushed core has short, bright, overlapping slivers.
  const chips=Math.floor(9+strength*28);
  for(let i=0;i<chips;i++){
   const a=rng()*6.283185,l=(.004+.022*strength)*(.22+rng()),s=rng()*.006;
   const x=cx+s*cos(a),y=cy+s*sin(a);
   edge(x,y,x+l*cos(a+.15*signed()),y+l*sin(a+.15*signed()),now,.002,.46+rng()*.76,.7+.56*rng(),id++,false)
  }
 }
 // Draw only the newly reached part of a segment, taking maximum coverage
 // at joins. WebGPU and software projection share the exact same field.
 const size=2048;
 let owner=null,pixels=null,serial=0,clock=-1;
 const cursors=Array.from({length:8},()=>({count:0,queue:[]}));
 let last=null;
 function refresh(cage){
  if(!cage?.fractures?.some(Boolean))return null;
  const time=cage.time;
  const clear=owner!==cage||clock>time;
  if(clear){
   if(!pixels)pixels=new Uint8Array(size*size);
   else pixels.fill(0);
   owner=cage;clock=-1;
   for(const c of cursors){c.count=0;c.queue.length=0}
  }
  const rectangles=[];
  for(let p=0;p<8;p++){
   const g=cage.fractures[p];if(!g||p!==7&&cage.glass[p]>.66)continue;
   const c=cursors[p],q=c.queue;
   for(;c.count<g.segments.length;c.count++)q.push(g.segments[c.count]);
   if(!q.length)continue;
   const [ox,oy,width,height]=slots[p],w=width-12,h=height-12;
   const scale=w/panes[p][0]*.001;
   let left=size,right=0,top=size,bottom=0,n=0;
   for(const line of q){
    const [u,v,U,V,t,end,mm,sun]=line;
    if(end>time)q[n++]=line;
    if(t>=time)continue;
    const lo=clamp((clock-t)/(end-t)),hi=clamp((time-t)/(end-t));
    if(hi<=lo)continue;
    const x=ox+5.5+w*(u+(U-u)*lo),y=oy+5.5+h*(v+(V-v)*lo);
    const dx=w*(U-u)*(hi-lo),dy=h*(V-v)*(hi-lo);
    const l=1/Math.max(.000001,dx*dx+dy*dy);
    const r=.5*scale*mm,fade=Math.min(1,r*1.42+.10)*sun;
    const reach=Math.max(.96,r+.78);
    const i0=Math.max(ox,Math.floor(x+Math.min(0,dx)-reach)),i1=Math.min(ox+width-1,Math.ceil(x+Math.max(0,dx)+reach));
    const j0=Math.max(oy,Math.floor(y+Math.min(0,dy)-reach)),j1=Math.min(oy+height-1,Math.ceil(y+Math.max(0,dy)+reach));
    left=Math.min(left,i0);right=Math.max(right,i1);top=Math.min(top,j0);bottom=Math.max(bottom,j1);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     const a=i-x,b=j-y,s=clamp((a*dx+b*dy)*l);
     const d=(a-dx*s)**2+(b-dy*s)**2;
     if(d>=reach*reach)continue;
     const idx=j*size+i;
     const value=255*fade*Math.min(1,(reach-Math.sqrt(d))*1.2);
     if(value>pixels[idx])pixels[idx]=Math.min(255,Math.round(value))
    }
   }
   q.length=n;
   if(left<=right)rectangles.push([left,top,right-left+1,bottom-top+1])
  }
  clock=time;
  if(clear||rectangles.length)last={pixels,serial:++serial,clear,rectangles};
  return last
 }
 return {uv,texel,strike,slot:p=>slots[p],refresh}
})();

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
   this.time=0;this.fractures=Array(8).fill(null);this.paneLoad=new Float32Array(8);
   this.version=0;this.dirty=false;this.pending=[];this.work=0;
   this.maxFrame=0;this.maxCabin=0;this.yielded=0;
  }
  // An isolated stone is a direct glass hit. It does no work on the cage.
  stone(u,v,power){
   const count=this.fractures[7]?.origins.length||0;
   const f=x=>x-Math.floor(x);
   u=cap(u??(.15+.67*f(.26+count*.618)),.16,.84);
   v=cap(v??(.29+.37*f(.76+count*.414)),.17,.79);
   power=cap(power??(.35+.16*f(count*.754)),.025,1);
   this.version++;this.glass[7]=max(this.glass[7],power);
   glassAtlas.strike(this,7,u,v,power,Math.atan2(.49-v,.5-u)+.35,
    ((u*47281+v*7771+power*231)*65536|0)^Math.imul(12373,count))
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
   const {x,y,z,nx,ny,nz,kind,energy}=h,stone=kind==='rock',block=kind==='block';
   const post=kind==='post'||kind==='end'||kind==='tree'||stone;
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
   // Chips strike low, while a concrete block pushes a wider, near-level
   // fold through the sill. Only work left in the car reaches this cage.
   const cy=(stone?.31:block?.45:post?.69:.56)+growth*.93;
   const px=square?0:x,py=vertical?y:stone||block?cap(y,.14,.94):square?.63:side?cap(y,.5,.99):cap(y,.44,.93);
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
   this.dirty=false;this.version++;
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
    const {a,x,u:cx,v:cy,uu,vv,uv}=fittings[p];
    // Localise the fracture to the highly loaded pane supports. Retain
    // pre-fit displacement so the rigid glass fit cannot erase the source.
    let strain=0,hit=null,best=0;
    for(const h of this.pending){
     const distance=(h.x-r[3*a[0]])**2+(h.y-r[3*a[0]+1])**2+(h.z-r[3*a[0]+2])**2;
     const influence=h.energy/(1+distance);
     if(influence>best){hit=h;best=influence}
    }
    if(!hit)continue;
    let X=0,Y=0,Z=0,total=0;
    for(const i of a){
     const j=i*3;
     const delta=(d[j]**2+d[j+1]**2+d[j+2]**2);
     const dist=(r[j]-hit.x)**2+(r[j+1]-hit.y)**2+(r[j+2]-hit.z)**2;
     const w=delta*delta/(.04+dist);
     X+=w*r[j];Y+=w*r[j+1];Z+=w*r[j+2];total+=w
    }
    for(let k=0;k<3;k++){
     let mean=0,du=0,dv=0;
     for(const i of a){
      const val=d[i*3+k];mean+=val;du+=(r[3*i+x]-cx)*val;dv+=(r[3*i+1]-cy)*val
     }
     mean/=a.length;
     const A=du*vv-dv*uv,B=dv*uu-du*uv;
     strain+=A*A+B*B;
     for(const i of a){
      const pred=mean+(r[3*i+x]-cx)*cap(A,-.12,.12)+(r[3*i+1]-cy)*cap(B,-.12,.12);
      d[i*3+k]=pred
     }
    }
    const load=sqrt(strain),severity=smooth((load-.026)/.108);
    const previous=this.paneLoad[p];
    this.glass[p]=max(this.glass[p],severity);
    if(severity<=.012||total<1e-12||p!==7&&this.glass[p]>.66)continue;
    const g=this.fractures[p],last=g?.origins.at(-1);
    if(last&&this.time-last.time<.05&&load<previous+.035)continue;
    const [su,sv]=glassAtlas.uv(p,X/total,Y/total,Z/total);
    const [hu,hv]=glassAtlas.uv(p,hit.x,hit.y,hit.z);
    const v=cap(.79*sv+.21*cap(hv),.13,.854);
    const margin=p===7?.13-.058*v:.1;
    const u=cap(.76*su+.24*cap(hu),margin,1-margin);
    const moved=g&&g.origins.every(o=>(o.u-u)**2+(o.v-v)**2>.026);
    if(last&&load<previous+.012&&!(moved&&hit.energy>5500&&this.time-last.time>.12))continue;
    this.paneLoad[p]=load;
    const seed=Math.imul(Math.round(hit.energy),2654435761)^Math.imul(p+17,317871)^
      Math.floor(49051*hit.x+158267*hit.z+8141*hit.y+19327*hit.ny+32851*hit.nx);
    const angle=Math.atan2(.5-v-.11*hit.ny,.5-u+.17*(x===0?hit.nx:hit.nz));
    glassAtlas.strike(this,p,u,v,last&&!moved?Math.max(.04,severity*.57):severity,angle,seed,!!last)
   }
   this.pending.length=0;
   return true
  }
 }
 return Cage
})();
