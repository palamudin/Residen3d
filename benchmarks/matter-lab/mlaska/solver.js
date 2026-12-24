// Dimensionless section. Length unit H, clock sqrt(H/g). No input animation.
function build(H,d,L,U){
 const {exp,sqrt,tanh,max,min,PI}=Math,k=2*PI*H/L,c=sqrt(tanh(k*d/H)/k),u=U/sqrt(9.81*H);
 const S=x=>(x=min(1,max(0,x)),x*x*(3-2*x)),G=x=>exp(-x*x),mix=(a,b,t)=>a+(b-a)*t
 const strength=S((max(H/d/.78,H/L/.14)-.62)/.38)
 const width=min(6,max(1.55,.24*L/H)),rear=width*1.55
 const A=new Float32Array(448*641*2)
 function curve(p,v){let t=1-v;return t*t*t*p[0]+3*t*t*v*p[1]+3*t*v*v*p[2]+v*v*v*p[3]}

 // Integrate x*y dx along the polygonal boundary, excluding the two seams.
 function centroid(j){
  let M=0,V=0
  for(let i=1;i<448;i++){
   if(i===216||i===320)continue
   const k=j*896+2*i,x=A[k-2],y=A[k-1],dx=A[k]-x,dy=A[k+1]-y
   const a=dx*(y+.5*dy)
   M+=x*a+dx*dx*(y/2+dy/3);V+=a
  }
  return M/V
 }
 let rate=1
 function section(j){
  const age=j/20-6,t=max(0,age),q=min(1,max(0,1+age/1.42)),lift=S((age+3.6)/2.15)
  const tip=.34+1.06*q,yt=.87*(1-q*q),seal=S(t/1.85),shrink=1-S(t/1.6)
  const shoal=1/(1+(k*d/H)**2)
  const tau=.50+.23*shoal
  const elapsed=t-(1-rate)*tau*(-Math.expm1(-t/tau))
  const launch=strength>.9?elapsed:t
  const nose=1.4+1.32*(1-exp(-launch/1.5)),roller=strength*(1-exp(-5*t))*exp(-t/4.3)
  const spread=.34+.15*t, shoulder=mix(width,.85+width*.3,lift*(1-seal)*strength)
  const left=rear*(1+.32*strength*S(t/6)),right=mix(shoulder,width*1.12,seal)
  // One connected shoulder. Match both tangents at the moving head.
  const plunge=strength>.9&&age>=0, relax=S((launch-.48)/(5.8+3.6*shoal))
  const impactRise=1-exp(-launch/(.35+.22*shoal))
  const head=impactRise*(.77+.12*G((launch-.73)/.44))*exp(-launch/(4.7+4.8*shoal))
  const run=.105+.26*Math.sqrt(.02+launch)+.08*launch
  const close=S(t/.29), bulge=.035*(1-close)
  let base=0,extra=0,px=0,py=0,pb=0
  for(let i=0;i<448;i++){
   let x,y=0,b=0
   if(i<144){let a=(144-i)/144;x=-5*a-12*a**4-66*a**18}
   else if(i<=215){
    let v=(i-144)/71
    x=curve([0,tip*.55,tip+.035,tip],v)
    y=curve([1,1,yt+.23*q+.04,yt],v)
   }else if(i<320){
    let v=(i-216)/103
    if(v<.47){
     v/=.47;x=curve([tip,tip-.025,.24,.24],v)
     y=curve([yt,yt+.67*q-.05,.61-.13*q,.29],v)
    }else{
     v=(v-.47)/.53;x=curve([.24,.24,.84,1.4],v)
     y=curve([.29,-.13,-.055,0],v)
    }
    x=.77+(x-.77)*shrink;y=.17+(y-.17)*shrink
   }else{let a=(i-320)/127;x=strength>.9?1.4+.72*a+5*a*a+11.78*a**4+65*a**18:1.4+4.5*a+13*a**4+65*a**18}
   let folded=strength>.9?lift*(1-seal):0
   if(i>=144&&i<=319){
    let clean=i<=215?.24*(i-144)/71:.24+1.16*(i-216)/103
    if(strength<=.9)x=i<=215?1.4*(i-144)/71:1.4;else if(age<0)x=mix(clean,x,lift)
    else if(i<=215)x=mix(1.4*(i-144)/71,x,folded)
    else if(strength<=.9)x=1.4
   }
   if(i>=216&&i<320&&age>=0){
    if(strength<=.9){x=1.4;y=0}
   }else{
    b=G(x/(x<0?left:right))
    if(i>=144)b*=1-folded
    y*=folded
    let dx=x-nose
    y+=roller*(.47*G(dx/(dx>0?spread:spread+.51))+.29*G((t-.68)/.52)*G(dx/.30)+.135*G((t-1.95)/.7)*G((dx-.24)/.39))
   }
   if(plunge && (i<216||i>=320)){
    // A material strip moves with the toe. The outer control handle
    // rotates up from impact and the foot spreads onto the receiving sheet.
    if(i<144){y=0;b=G(x/left)}
    else{
     if(i<=215){
      let v=(i-144)/71
      x=curve([0,.55*nose,nose+bulge-.19*nose*close,nose],v)
      y=curve([1,1,head+.27*(1-close)+.14*close,head],v)
     }else{
      x+=nose-1.4
      y=head*G((x-nose)/run)*exp(-.14*close*(x-nose)/(.19*nose*max(.01,head)))
     }
     b=relax*G(x/right)
     y*=1-relax
    }
   }
   if(plunge && i>=144 && !(i>=216&&i<320)){
    const f=S((x-.48)/.92),p=1.45+.48*t
    const lead=.71*t*exp(-t/(.80+.24*shoal))
    x+=lead*f*G(max(0,x-p)/.75)*G(y/.18)
   }
   if(i!==216&&i!==320){base+=(x-px)*(pb+b)*.5;extra+=(x-px)*(py+y)*.5}
   px=x;py=y;pb=b
   let o=(j*448+i)*2;A[o]=x;A[o+1]=y;B[i]=b
  }
  const volume=.88622692545*(rear+width*.53),gain=volume/(base+extra)
  for(let i=0;i<448;i++){let o=(j*448+i)*2+1;A[o]=gain*(A[o]+B[i])}
  if(!Number.isFinite(gain)||gain<0)throw Error("Invalid section")
 }
 for(let j=0;j<=640;j++){
  if(j===121 && strength>.9){
   // Match the secant velocity on either side of closure, in crest coordinates.
   const target=2*centroid(120)-centroid(119)
   let lo=0,hi=1
   for(let n=0;n<17;n++){
    rate=.5*(lo+hi);section(121)
    if(centroid(121)<target)lo=rate
    else hi=rate
   }
  }
  section(j)
 }
 return {A,c,u,strength,rate}
}
const B=new Float64Array(448)
// SI units, x increases up the beach, z runs along the shore.
// The standalone flume uses its v06 gate. The cove takes its incoming
// characteristic directly from the propagating bay swell.
// Preserve the characteristic r- leaving the patch through that gate.
const DX=.04,DZ=.375,NX=288,NZ=40,G=9.81,GATE=-4.8,DT=1/200,DEEP=.38,HEIGHT=.33,TG=Math.sqrt(HEIGHT/G),START=1.22,OFFSET=5.2
const baseOptions={slope:.125,gap:5.35,power:.88,first:1,friction:.010,oblique:1,hold:.50,brake:1,
                   entrainment:1,halfLife:3.5}
const breaker=build(HEIGHT,DEEP,4.25,0)
const forcing=(()=>{
  const {A,c}=breaker,samples=new Float64Array(641)
  for(let j=0;j<641;j++){
    const x=OFFSET-c*(j/20-6)
    for(let i=1;i<448;i++){
      if(i===216||i===320)continue
      const k=j*896+i*2,a=A[k-2],b=A[k]
      if((a<=x&&x<b)||(b<=x&&x<a))samples[j]+=Math.sign(b-a)*HEIGHT*(A[k-1]+(A[k+1]-A[k-1])*(x-a)/(b-a))
    }
  }
  return (seconds)=>{
    let k=(seconds/TG+6)*20
    if(k<0||k>=640)return 0
    let j=k|0
    return samples[j]+(k-j)*(samples[j+1]-samples[j])
  }
})()
// The bay and R+ at the surf boundary read one directional swell.
// The carrier and two oblique sidebands interfere continuously. Bound
// harmonics steepen its front and flatten the trough without replaying
// a post-break profile. t is phase time at the 38 cm contour in seconds.
function incoming(t,j,opt,direction,index){
 const {PI,cos,sin,hypot}=Math
 const a=(j-NZ*.5)*(2*PI/NZ),l=opt.oblique
 const elapsed=t-2.04,turn=l*(.19*sin(a)+.065*sin(2*a-.7))
 const p=elapsed*2*PI/opt.gap-turn
 const q=elapsed*2*PI/4.04-l*a+.45
 const r=elapsed*2*PI/5.43+l*a-.55
 const c=cos(p)+.122*cos(q)+.089*cos(r)
 const s=sin(p)+.122*sin(q)+.089*sin(r)
 // Direction is -d(angle)/dz divided by d(angle)/dt, including the
 // sidebands. Cache along with elevation so the inlet momentum turns
 // as the actual wave veers across the mouth.
 const amp=hypot(c,s),x=c/amp,y=s/amp
 if(direction){
   const main=x*cos(p)+y*sin(p),left=.122*(x*cos(q)+y*sin(q)),right=.089*(x*cos(r)+y*sin(r))
   const dz=l*(main*(.19*cos(a)+.13*cos(2*a-.7))+left-right)/(DZ*NZ)
   const dt=main/opt.gap+left/4.04+right/5.43
   direction[index]=Math.sqrt(G*DEEP)*dz/dt
 }
 const c2=2*x*x-1,c3=2*x*c2-x,c4=2*x*c3-c2,c5=2*x*c4-c3
 const crest=x+.57*c2+.32*c3+.15*c4+.052*c5+.32*y*(1-x)
 // Soft start in the solver. The first crest is already offshore at t=0.
 const ramp=Math.max(0,Math.min(1,t/1.1))
 return .113*(.36+.64*amp)*crest*(ramp*ramp*(3-2*ramp))
}
// Cache 10 Hz knots in absolute phase time. Cubic readout at each
// substep and publication. A ring rebuild on seek is deterministic.
function swellChart(opt){
 const ring=new Float32Array(NZ*128),stamp=new Float64Array(128).fill(-Infinity)
 const field=new Float32Array(NZ*104),dir=new Float32Array(ring.length)
 function slot(n){
   const side=n&127,offset=side*NZ
   if(stamp[side]!==n){
     for(let j=0;j<NZ;j++)ring[offset+j]=incoming(n*.1,j,opt,dir,offset+j)
     stamp[side]=n
   }
   return offset
 }
 function read(t,j,data=ring){
   const x=t*10,i=Math.floor(x),d=x-i
   const a=data[slot(i-1)+j],b=data[slot(i)+j],c=data[slot(i+1)+j],e=data[slot(i+2)+j]
   return b+.5*d*((c-a)+d*((2*a-5*b+4*c-e)+d*(3*(b-c)+e-a)))
 }
 function publish(t){
   // Columns from -0.4 to 9.9 s of propagation offshore of the inlet.
   // The displayed phases travel with the same interpolated clock as h,q.
   for(let k=0;k<104;k++)for(let j=0;j<NZ;j++)
     field[k*NZ+j]=opt.first*read(t+.1*(k-4),j)
   return field
 }
 return {read,publish,turn:(t,j)=>read(t,j,dir)}
}
function lateral(z,o){
 const a=2*Math.PI*z/(DZ*NZ)
 return [o*(.207*Math.sin(a)+.081*Math.sin(2*a)+.033*Math.sin(4*a)), 1+o*(.115*Math.sin(2*a)-.052*Math.sin(3*a)+.036*Math.sin(6*a))]
}
// Optional continuous irregular train. Each new event is applied to the
// existing h, hu and hv, never to a reset patch. Only the inlet varies.
function pairAt(t,opt){
 if(!opt.train)return {start:START,first:opt.first,gap:opt.gap,power:opt.power}
 let n=Math.max(0,Math.floor((t-START+1.17)/(2*opt.gap)))
 if(opt.ten)n=Math.min(n,4)
 if(n===0)return {start:START,first:opt.first,gap:opt.gap,power:opt.power}
 return {start:START+2*n*opt.gap,first:opt.first*(.84+.14*Math.sin(2.62*n)),
   gap:opt.gap+.39*Math.sin(1.79*n),power:opt.power*(.9+.13*Math.sin(3.98*n))}
}
// Same five exposed rocks as the wake table and jet emitters. A rock
// narrower than a lane must still turn flow on both sides of its centre.
const outcrops=[[-8,-1.52,.18,.043],[-4,-.77,.145,.036],[-1,-1.184,.20,.049],[1.6,-.66,.124,.033],[5.7,-1.21,.174,.044]]
function rockContacts(stride){
 const list=[]
 for(const [x,z,r,lift] of outcrops){
   const u=z+.008*x*x
   for(let j=0;j<NZ;j++){
     const side=(j-20)*.60-x
     if(Math.abs(side)>.30+1.4*r)continue
     for(let k=0;k<NX;k++){
       const d=GATE+k*DX-u
       if(Math.abs(d)>1.6*r)continue
       // Integrate projected width across this lane and retain the
       // first moment of the normal on the exposed arc.
       const half=r*1.4*Math.sqrt(Math.max(0,1-(d/(1.6*r))**2))
       const l=Math.max(-half,side-.30),h=Math.min(half,side+.30)
       if(h<=l)continue
       const a=(l+h)*.5,b=d/1.18,m=Math.hypot(a,b)
       if(m<.00001)continue
       list.push({i:j*stride+k+1,nx:a/m,nu:b/m,rate:48*(h-l)/.60,top:lift+1.19*r})
     }
   }
 }
 return list
}
function shore(options={}){
 const opt={...baseOptions,permeability:0,...options}
 const swell=opt.cove?swellChart(opt):null
 const {max,min,sqrt,abs,cos,sin}=Math
 const stride=NX+2,count=stride*NZ,vec=()=>new Float64Array(count)
 const h=vec(),bed=vec(),q=vec(),s=vec(),u=vec(),v=vec(),wet=vec(),dye=vec(),f=vec()
 const dh=vec(),dq=vec(),ds=vec(),dd=vec()
 const foam=opt.foam?makeFroth(h,bed,q,stride,opt):null
 const delay=vec(),scale=vec(),turn=vec(),percolation=vec()
 const c0=sqrt(G*DEEP),dxx=1/DX,dzz=1/DZ
 let ticks=0,net=0,clamped=0,largest=0,nsub=0,infiltrated=0
 for(let j=0;j<NZ;j++){
   const z=(j-NZ*.5)*DZ,a=z*Math.PI*2/(DZ*NZ)
   ;[delay[j],scale[j]]=lateral(z,opt.oblique)
   turn[j]=-(lateral(z+.01,opt.oblique)[0]-lateral(z-.01,opt.oblique)[0])*c0/.02
   for(let k=0;k<=NX+1;k++){
     let x=GATE+(k-1)*DX,i=j*stride+k
     const shoal=opt.oblique*(.023*sin(a+.42*x)+.014*sin(3*a+.87*x)+.0045*sin(6*a-2.8*x)+.002*sin(9*a+5*x))
     bed[i]=max(-DEEP,x*opt.slope+shoal*min(1,max(0,(x-GATE)/1.1)))
     h[i]=max(0,-bed[i])
     // A thin shingle layer drains into the sand above the still-water line.
     // Effective capacity in m/s, tapered to zero on saturated foreshore.
     percolation[i]=opt.permeability*min(1,max(0,bed[i]/.12))*
        (1+.18*sin(4*a+2.9*x)+.105*sin(9*a-4.7*x))
   }
 }
 function volume(){let m=0;for(let j=0;j<NZ;j++)for(let i=j*stride+1;i<=j*stride+NX;i++)m+=h[i];return m*DX*DZ}
 const initial=volume()
 const obstacles=opt.cove?rockContacts(stride):[]
 // Dissipate only inward normal momentum. The remaining tangential
 // component and the next face fluxes split the current round each rock.
 // The sign test automatically swaps upstream sides in the return.
 function turnAtRocks(dt){
   for(let k=0;k<obstacles.length;k++){
     const {i,nx,nu,rate,top}=obstacles[k]
     if(h[i]<.0001)continue
     const inward=q[i]*nu+s[i]*nx
     if(inward>=0)continue
     const gain=dt*rate*min(1,top/h[i])
     const impulse=inward*gain/(1+gain)
     q[i]-=nu*impulse
     s[i]-=nx*impulse
   }
 }
 // One shared conservative flux at each face. Subtract local hydrostatic
 // pressure on each side in the *normal* momentum equation only.
 function face(i,r,normal,cross,qn,qt,inv){
   const b=max(bed[i],bed[r]),L=max(0,h[i]+bed[i]-b),R=max(0,h[r]+bed[r]-b)
   if(L+R<1e-12)return 0
   const a=normal[i],w=normal[r],ca=sqrt(G*L),cw=sqrt(G*R)
   const plus=max(0,a+ca,w+cw),minus=min(0,a-ca,w-cw)
   const il=1/max(1e-10,plus-minus),lp=L*plus*(a-minus)*il,rp=R*minus*(plus-w)*il
   const flux=lp+rp, pressure=.5*G*(R*R-L*L)*il
   const adv=lp*a+rp*w,idx=flux>0?i:r
   const mass=flux*inv,tan=mass*cross[idx],tr=mass*f[idx]
   dh[i]-=mass;dh[r]+=mass
   qn[i]-=inv*(adv-minus*pressure);qn[r]+=inv*(adv-plus*pressure)
   qt[i]-=tan;qt[r]+=tan
   if(foam)foam.advect(i,r,idx,mass)
   dd[i]-=tr;dd[r]+=tr
   return flux
 }
 // The depth solver already transports momentum in both directions.
 // This is an additional dissipative bore/bed interaction model. It
 // only sees seaward flow carrying a tracer from the exposed beach.
 // No forcing clock, foam opacity or render mesh participates here.
 const dragRate=vec(),loads=new Float32Array(NZ*4)
 let reaction=0,work=0
 function counterflow(j){
   const a=j*stride,n=16,m=20,o=j*4
   // Sample the connected outgoing tongue at each stagnation line.
   // Integrals use a fixed footprint. A thin or short return counts less.
   for(let k=a+n;k<=a+NX-m;k++){
    if(u[k]<=0||u[k+1]>=0||h[k+1]<.0001)continue
    let run=0,area=0,outflow=0,impact=0,inflow=0
    for(let r=k+1;r<=k+m&&u[r]<0;r++){
     const back=-u[r],tag=dye[r],mass=tag*back
     outflow+=mass;impact+=mass*back;area+=tag
    }
    if(outflow<1e-5)continue
    for(let i=k;i>k-n&&u[i]>0;i--){inflow+=q[i];run++}
    if(inflow<1e-5)continue
    // Pressure scale = average returning h*u^2 (per density).
    // Normalize by incoming momentum per unit crest width for a rate.
    // The two regularizers are discharges, in square metres per second.
    const qi=inflow/n,qr=outflow/m
    const active=qr*qr/(qr*qr+.052*.052)
    const rate=min(8.5,opt.brake*6*active*(impact/m)/((qi+.047)*(n*DX)))
    for(let l=0;l<run;l++)dragRate[k-l]=rate
    if(loads[o]<rate){
     loads[o]=rate;loads[o+1]=GATE+(k-a-1+u[k]/(u[k]-u[k+1]))*DX
     loads[o+2]=area*DX;loads[o+3]=qr
    }
   }
 }
 function advance(t,remaining){
   let lambda=0
   const pair=swell?null:pairAt(t,opt)
   const tail=!swell&&opt.train&&pair.start>START&&t-pair.start<1.4?pairAt(pair.start-2*opt.gap,opt):null
   if(foam)foam.reset()
   dh.fill(0);dq.fill(0);ds.fill(0);dd.fill(0)
   for(let j=0;j<NZ;j++){
     const a=j*stride
     for(let i=a+1;i<=a+NX;i++){
       if(h[i]<.0001){u[i]=v[i]=0;f[i]=h[i]>0?dye[i]/h[i]:0;continue}
       const vel=q[i]/h[i],side=s[i]/h[i],c=sqrt(G*h[i])
       lambda=max(lambda,(abs(vel)+c)*dxx+(abs(side)+c)*dzz)
       u[i]=vel;v[i]=side;f[i]=dye[i]/h[i]
     }
     let e0=0,e1=0
     if(swell)e0=opt.first*swell.read(t,j)
     else{
       const t0=t-pair.start-delay[j],t1=t-pair.start-pair.gap+delay[j]*.72
       e0=pair.first*scale[j]*forcing(t0)
       e1=pair.power*(2-scale[j])*forcing(t1)
       if(tail)e1+=tail.power*(2-scale[j])*forcing(t-tail.start-tail.gap+delay[j]*.72)
     }
     const rp=4*sqrt(G*max(.12,DEEP+e0+e1))-2*c0,rm=u[a+1]-2*sqrt(G*h[a+1])
     u[a]=.5*(rp+rm);h[a]=(rp-rm)**2/(16*G)
     const tangent=swell?swell.turn(t,j):turn[j]*(max(0,e0)-.72*max(0,e1))/max(.0001,max(0,e0)+max(0,e1))
     v[a]=u[a]>0?tangent*u[a]:v[a+1]
     if(foam)foam.inject(a,u[a])
     f[a]=u[a]>0?0:f[a+1]
     lambda=max(lambda,(abs(u[a])+sqrt(G*h[a]))*dxx+(abs(v[a])+sqrt(G*h[a]))*dzz)
     const end=a+NX
     h[end+1]=h[end];bed[end+1]=bed[end];u[end+1]=-u[end];v[end+1]=v[end];f[end+1]=f[end]
   }
   const dt=min(remaining,.43/max(.1,lambda))
   if(opt.brake>0){
    dragRate.fill(0);loads.fill(0)
    for(let j=0;j<NZ;j++)counterflow(j)
   }
   let inlet=0
   for(let j=0;j<NZ;j++){
     const a=j*stride,offset=j===NZ-1?stride-count:stride
     inlet+=face(a,a+1,u,v,dq,ds,dxx)
     for(let i=a+1;i<=a+NX;i++){
       face(i,i+1,u,v,dq,ds,dxx)
       face(i,i+offset,v,u,ds,dq,dzz)
     }
   }
   net+=dt*DZ*inlet;nsub++
   for(let j=0;j<NZ;j++){
     for(let i=j*stride+1;i<=j*stride+NX;i++){
       let depth=h[i]+dt*dh[i]
       if(depth<0){clamped-=depth*DX*DZ;depth=0}
       const oldDepth=h[i]
       h[i]=depth
       if(foam)foam.integrate(i,oldDepth,dt)
       let px=q[i]+dt*dq[i],pz=s[i]+dt*ds[i]
       // Implicit, dissipative momentum loss. Apply once to positive
       // cross-shore discharge. Keep h, alongshore momentum, and the
       // shared face fluxes untouched. Log the bed reaction separately.
       if(px>0&&dragRate[i]>0&&depth>.0001){
         const next=px/(1+dt*dragRate[i]),impulse=(px-next)*DX*DZ
         reaction+=impulse;work+=impulse*.5*(next+px)/depth
         px=next
       }
       let drag=depth>.0001?1/(1+dt*opt.friction*sqrt(px*px+pz*pz)/(depth*depth)):0
       q[i]=px*drag;s[i]=pz*drag
       dye[i]=(bed[i]>.015&&q[i]<-.05*depth)?depth:min(depth,max(0,dye[i]+dt*dd[i]))
       if(percolation[i]>0&&depth>0){
         // Remove proportional momentum and suspended dye with the water.
         // Gas in the lost fraction vents; concentrations remain unchanged.
         const loss=depth<1e-7?depth:min(depth,percolation[i]*dt*min(1,depth/.008))
         const keep=1-loss/depth
         depth-=loss;h[i]=depth
         if(depth<=.0001&&foam)foam.fine[i]=foam.coarse[i]=foam.wet[i]=foam.drained[i]=0
         q[i]*=keep;s[i]*=keep;dye[i]*=keep
         infiltrated+=loss*DX*DZ
       }
       wet[i]=depth>.0015?1:max(0,wet[i]-dt/32)
     }
   }
   largest=max(largest,lambda*dt)
   if(obstacles.length)turnAtRocks(dt)
   return dt
 }
 function step(){let left=DT;while(left>1e-9)left-=advance((ticks+1)*DT-left,left);ticks++
  if(foam){
   if(ticks%2===0)foam.fields(ticks)
   foam.advanceEdge()
  }
 }
 const state=[h,q,s,dye,wet,loads]
 function save(){return {ticks,net,infiltrated,clamped,largest,nsub,reaction,work,froth:foam&&foam.save(),fields:state.map(a=>a.slice())}}
 function load(b){({ticks,net,infiltrated,clamped,largest,nsub,reaction,work}=b);state.forEach((a,i)=>a.set(b.fields[i]));if(foam)foam.load(b.froth)}
 function pack(out=new Float32Array(NX*NZ*4)){
   for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
     let i=j*stride+k+1,w=4*(j*NX+k)
     out[w]=h[i];out[w+1]=bed[i];out[w+2]=h[i]>.0001?q[i]/h[i]:0;out[w+3]=h[i]>.0015?dye[i]/h[i]:-wet[i]
   }
   return out
 }
 return {foam,swell,loads,step,save,load,pack,volume,opt,h,q,s,dye,bed,wet,stride,get tick(){return ticks},get t(){return ticks*DT},
  budget:()=>({initial,net,infiltrated,residual:volume()-initial-net+infiltrated,clamped,largest,nsub,reaction,work})}
}
// Matter Lab Water 04, reduced to depth-integrated columns. All four
// tracers store ambient gas volume per liquid volume. Even surface stocks
// travel with the exact signed liquid flux. h * tracer gives metres of
// equivalent gas per unit bed area. No gas force enters the liquid solve.
const HIST=64,FW=NZ*2
function makeFroth(h,bed,q,stride,opt){
 const {min,max,exp,sqrt}=Math
 const vec=()=>new Float32Array(h.length)
 const fine=vec(),coarse=vec(),wet=vec(),drained=vec(),source=vec()
 const df=vec(),dc=vec(),dw=vec(),dd=vec()
 // Toe position in the solver chart, incoming velocity, work and donor.
 const toe=new Float32Array(NZ*4)
 const fronts=new Float32Array(FW*HIST*4),histDt=2*DT
 const smooth=(a,b,x)=>{let k=min(1,max(0,(x-a)/(b-a)));return k*k*(3-2*k)}
 const V=i=>h[i]>.001?q[i]/h[i]:0
 function advect(i,r,idx,m){
   if(m===0)return
   const f=m*fine[idx],c=m*coarse[idx],w=m*wet[idx],d=m*drained[idx]
   df[i]-=f;df[r]+=f;dc[i]-=c;dc[r]+=c
   dw[i]-=w;dw[r]+=w;dd[i]-=d;dd[r]+=d
 }
 function inject(i,u){
   // The incoming bore can carry submerged air across the open gate.
   // No film is prescribed. Outgoing flux always takes its interior donor.
   const load=opt.postImpact?0:min(.31,.0035/max(.001,h[i]))*min(1,opt.entrainment*smooth(.24,1.35,u))
   fine[i]=.32*load;coarse[i]=.68*load
 }
 function integrate(i,old,dt){
   // Vent the residual when the carrier dries. Both donors and receivers
   // use the same pre-update concentrations, including across periodic Z.
   if(h[i]<=.0001){fine[i]=coarse[i]=wet[i]=drained[i]=0;return}
   const inv=1/h[i]
   fine[i]=max(0,(fine[i]*old+dt*df[i])*inv)
   coarse[i]=max(0,(coarse[i]*old+dt*dc[i])*inv)
   wet[i]=max(0,(wet[i]*old+dt*dw[i])*inv)
   drained[i]=max(0,(drained[i]*old+dt*dd[i])*inv)
 }
 function reset(){df.fill(0);dc.fill(0);dw.fill(0);dd.fill(0)}
 const weScale=1000*DX/.072,bubbleScale=weScale*(.0018/DX)**(5/3)
 // Water 04 reaction order at 100 Hz. A bounded implicit transfer x/(1+x)
 // prevents overdrawing the donor in a thin film. Gas birth and venting
 // alone change the sum. Slip speeds and depth are in SI units.
 function react(i,du,amp,dt,pop,dryLife,wetLife){
   let f=fine[i],c=coarse[i],w=wet[i],d=drained[i]
   if(amp===0&&f+c+w+d===0)return
   const depth=h[i]
   let drive=0,stir=0
   if(amp>0&&du>0){
     const rel=min(4,du),v2=rel*rel
     drive=amp*smooth(1.4,15,weScale*v2)*smooth(.01,.24,v2/(G*DX))
     stir=rel*drive
     // A plunging front aerates the upper layer, with 16 mm of gas
     // capacity at most. The 31% limit also protects shallow banks.
     const room=max(0,min(.31,.016/depth)-(f+c+w+d))
     const capture=1.7*dt*opt.entrainment*stir/DX
     const born=room*capture/(1+capture)
     const share=.26+.36*smooth(.35,1.45,rel)
     const stress=dt*54*smooth(2,7,bubbleScale*v2)
     const split=c*stress/(1+stress)
     // A closing crest can bury an existing film again.
     const fold=dt*5*drive*drive,sub=fold/(1+fold)
     // A breaking face traps some of its air at the surface immediately.
     // Split the same birth budget. Only submerged bubbles must rise.
     const skim=born*(.13+.31*smooth(.36,1.72,rel))*(1-.44*smooth(.12,.34,depth))
     f+=(born-skim)*share+split+d*sub;c+=(born-skim)*(1-share)-split+w*sub
     w+=skim-w*sub;d-=d*sub
   }
   // Resolve vertical exchange over half the mixed depth, capped at
   // 6 cm. Coarse bubbles (.205 m/s) surface first, then fines (.045).
   const rate=dt/max(.001,min(.06,.5*depth)),extra=.22*stir
   const rf=rate*(.045+extra),rc=rate*(.205+extra)
   const upF=f*rf/(1+rf),upC=c*rc/(1+rc)
   w+=upF+upC
   const drain=dt*(3.2+2.4*drive),aged=w*drain/(1+drain)
   fine[i]=f-upF;coarse[i]=c-upC
   wet[i]=(w-aged)*wetLife
   drained[i]=(d+aged)*dryLife/(1+1.8*pop*drive)
 }
 function fields(ticks){
   const age=ticks*DT,seq=(ticks/2)|0
   const pair=opt.cove?null:pairAt(age,opt),dt=histDt
   const pop=Math.LN2*dt/max(.01,opt.halfLife),dryLife=exp(-pop),wetLife=exp(-.30*pop)
   const line=seq%HIST*FW*4
   for(let j=0;j<NZ;j++){
    const a=j*stride+1,z=(j-NZ*.5)*DZ
    let top=0,where=0
    for(let k=0;k<NX;k++){
     const i=a+k
     if(h[i]<=.0001){source[i]=fine[i]=coarse[i]=wet[i]=drained[i]=0;continue}
     const L=max(a,i-3),R=min(a+NX-1,i+3)
     const vi=V(L),vr=V(R)
     const drop=bed[L]+h[L]-bed[R]-h[R],du=vi-vr
     const compression=smooth(.10,.78,du)*smooth(.014,.105,drop)
     // Opposing momenta can meet before a measurable height step forms.
     // Require liquid on both sides and local convergence at the face.
     const back=min(vi,-vr)
     let impact=0
     if(back>0){
       const normal=V(max(a,i-1))-V(min(a+NX-1,i+1))
       const collision=smooth(.004,.034,min(h[L],h[R]))*smooth(.045,.62,normal)
       impact=smooth(.10,.98,back)*max(collision,smooth(.014,.11,drop))
     }
     const dry=1-smooth(.001,.015,h[R])
     const uprush=dry*smooth(.008,.075,h[L])*smooth(.28,1.8,vi)
     const amp=max(compression,.78*uprush)*smooth(.02,.52,vi)+impact*.83
     react(i,du,opt.postImpact?0:amp,dt,pop,dryLife,wetLife)
     source[i]=amp
     const score=amp*max(.004,drop,impact*min(.11,min(h[L],h[R])))
     if(score>top){top=score;where=i}
    }
    let xf=GATE, yf=0, amp=0, vel=0
    if(top>.00004){
     let den=0,sum=0,S=0,H=0,U=0
     for(let i=max(a,where-6);i<=min(a+NX-1,where+6);i++){
       const L=max(a,i-3),R=min(a+NX-1,i+3)
       const drop=bed[L]+h[L]-bed[R]-h[R]
       const head=min(V(L),-V(R))
       const w=source[i]*max(.001,drop,head>0?min(.11,h[L],h[R])*smooth(.10,.98,head):0)
       const w2=w*w
       den+=w2;sum+=(i-a)*w2;H+=(bed[L]+h[L])*w2;U+=V(L)*w2;S+=source[i]*w2
     }
     xf=GATE+DX*sum/den
     yf=H/den
     vel=U/den
     amp=S/den*smooth(.0001,.003,top)
    }
    const idx=line+j*4
    fronts[idx]=xf;fronts[idx+1]=yf;fronts[idx+2]=amp;fronts[idx+3]=vel
    if(opt.cove)continue
    // Offshore head. Only use the outer seam after physical lip contact.
    const [phase,gain]=lateral(z,opt.oblique),second=age>pair.start+pair.gap-1.16
    const r=(age-pair.start-(second?pair.gap-.72*phase:phase))/TG
    const power=second?pair.power*(2-gain):pair.first*gain
    const step=min(639,max(0,(r+6)*20)),base=step|0,ix=base*896+430
    const A=breaker.A
    const x=GATE+HEIGHT*(A[ix]+(step-base)*(A[ix+896]-A[ix])+breaker.c*r-OFFSET)
    const y=HEIGHT*power*(A[ix+1]+(step-base)*(A[ix+897]-A[ix+1]))
    const lit=smooth(0,.24,r)*(1-smooth(GATE-.17,GATE+.09,x))
    const o=idx+NZ*4
    fronts[o]=x;fronts[o+1]=y;fronts[o+2]=min(1.55,power*(1.22+.36*exp(-r*r)))*lit
    fronts[o+3]=1.65*sqrt(max(0,power))
   }
 }
 // Locate the moving wet/dry crossing at every liquid tick. Incoming
 // kinetic head and the supply just behind it distinguish a running
 // tongue from a stranded film. Never aerate an empty receiver.
 function advanceEdge(){
  for(let j=0;j<NZ;j++){
   const a=j*stride+1,end=a+NX-1,t=4*j
   // Follow the connected sheet from the sea. A pool stranded uphill
   // on the last wave must not claim the new breaker's strike point.
   let i=opt.postImpact?a:end
   if(opt.postImpact){while(i<end&&h[i+1]>=.0019)i++}
   else while(i>a&&h[i]<.0019)i--
   const mix=i===end?0:min(1,max(0,(h[i]-.0019)/max(.000001,h[i]-h[i+1])))
   const x=GATE+(i-a+mix)*DX
   const l=max(a,i-2),speed=max(0,V(i),V(max(a,i-1)),V(l))
   const push=max(0,q[i]+q[max(a,i-1)]+q[l])
   const strength=smooth(.0001,.0019,h[max(a,i-1)])*smooth(.13,1.37,speed)*smooth(.001,.030,push)*smooth(.003,.019,h[l])
   toe[t]=x;toe[t+1]=speed;toe[t+2]=strength;toe[t+3]=l
   if(opt.postImpact||strength<.001||opt.entrainment<=0)continue
   for(let k=l;k<=min(end,i+1);k++){
    if(h[k]<=.0001||q[k]<=0)continue
    const room=max(0,min(.31,.016/h[k])-fine[k]-coarse[k]-wet[k]-drained[k])
    const input=DT*opt.entrainment*strength*min(4,speed)*(.48+.44*(k-l))/DX
    const born=room*input/(1+input)
    wet[k]+=.61*born;coarse[k]+=.25*born;fine[k]+=.14*born
   }
  }
 }
 // Each lane carries two parcels of air per metre of crest, one for
 // the rolling bore and one for an occasional preceding overturn.
 // The liquid front is a detector only. Trap air at touchdown, advect
 // part with the roller and continuously shed the rest to real columns.
 const roller=new Float64Array(2*NZ),origin=new Float64Array(2*NZ)
 const onset=new Int32Array(2*NZ).fill(-1)
 const released=opt.postImpact?vec():source
 // Distribute a finite amount of air over a tongue of wet cells.
 // Any unaccepted share stays with the roller, including at a dry bank.
 function shed(a,b,x,radius,volume,drive){
   const centre=min(b,max(a,a+Math.round((x-GATE)/DX)))
   const lo=max(a,centre-radius),hi=min(b,centre+2)
   let den=0,used=0
   for(let i=lo;i<=hi;i++){
     if(h[i]<.0005)continue
     const weight=min(1,h[i]/.022)*(1-Math.abs(i-centre)/(radius+1))
     den+=weight
     released[i]=max(released[i],drive*weight)
   }
   if(den>0&&volume>0)for(let i=lo;i<=hi;i++){
     if(h[i]<.0005)continue
     const weight=min(1,h[i]/.022)*(1-Math.abs(i-centre)/(radius+1))
     const room=max(0,min(.31,.016/h[i])-fine[i]-coarse[i]-wet[i]-drained[i])
     const amount=min(room,volume*weight/(den*DX*h[i]))
     wet[i]+=.54*amount;coarse[i]+=.28*amount;fine[i]+=.18*amount
     used+=amount*DX*h[i]
   }
   return used
 }
 function breakWave(tick,roll){
   const t=tick*DT,line=((tick>>1)%HIST)*FW*4
   released.fill(0)
   for(let j=0;j<NZ;j++){
     const lane=roll.lanes[j],r=line+4*j,a=j*stride+1,b=a+NX-1
     for(let n=0;n<2;n++){
       const id=j*2+n,k=id*4,contact=n?lane.contact0:lane.contact1
       const H=roll.now[k+1],fold=roll.now[k+3],root=roll.now[k]
       const lip=contact>=0&&roll.now[k+2]>=0?fold:0
       const u=toe[4*j],push=toe[4*j+2],v=toe[4*j+1]
       // A weak, non-overturning wave may first strike the gravel.
       // While a resolved lip is falling it owns the onset, even if
       // the flat depth grid has already started to run up the beach.
       const direct=!opt.cove&&!n&&lane.t1<0&&lane.t0<0&&push>.035&&v>.28&&
            Math.abs(lane.x-u)<.38&&lane.x>-.34&&t-lane.last<.08
       const fresh=contact>=0&&Math.round(contact/DT)===tick&&lip>.001
       if(fresh||direct&&onset[id]<0)onset[id]=tick
       if((contact<0&&!direct)||(n&&lip<.001)||(!n&&t-lane.last>.42&&push<.001))onset[id]=-1
       const live=onset[id]>=0
       const toeWork=!n&&live?push:0
       const bore=!n&&live&&Math.abs(fronts[r]-lane.x)<.44?fronts[r+2]*smooth(.045,.22,(tick-onset[id])*DT):0
       const crash=live?lip*smooth(.027,.105,H):0
       const drive=min(1,max(crash,toeWork,.74*bore))
       let gas=roller[id]
       if(drive<.0001&&gas<1e-9)continue
       const speed=min(3.6,max(crash*sqrt(G*H),toeWork*v,bore*max(0,fronts[r+3])))
       // Anchor deposition in the incoming column, never in a separate
       // outgoing puddle at the leading edge of the displaced profile.
       const elapsed=live?(tick-onset[id])*DT:0
       const returnTime=.14+.27*H
       const reachBack=smooth(0,returnTime,elapsed)
       const boreX=lip>.01?root+(1.4-1.02*reachBack)*H:lane.x
       const follow=toeWork*smooth(.08,.55,1-lip)*(1-smooth(.28,.65,Math.abs(boreX-u)))
       const pos=boreX+follow*(u-.055-boreX)
       if(drive>.0001)origin[id]=pos
       const reach=max(.082,min(.43,1.53*H*crash+.095+.031*speed))
       const cap=reach*min(.016,.004+.045*H+.002*speed)
       const capture=opt.entrainment*(fresh?1.85*crash:0)+
                     opt.entrainment*DT*drive*(10+9*speed)
       const born=max(0,cap-gas)*capture/(1+capture)
       gas+=born
       // Exchange is bounded by donor stock and by each receiving
       // column's free volume. Remaining gas rides on the moving face.
       const spill=min(gas,gas*DT*(5.4+3.6*drive)+(fresh?.31*born:0))
       // The fast part turns with the bore. Slower bubbles pass over
       // its shoulder into the signed current. Limit the throw by both
       // the available time since impact and the measured roller width.
       const radius=min(10,max(1,Math.ceil(min(reach,.025+elapsed*speed)/DX)))
       const travel=live?max(0,(tick-onset[id])*DT)*max(.55,speed):0
       const shoulder=min(1.65*reach,travel)
       const wake=spill*(.25+.21*crash)*smooth(.03,.24,shoulder)
       gas-=shed(a,b,origin[id],radius,spill-wake,drive)
       if(wake>0)gas-=shed(a,b,origin[id]-shoulder,radius,wake,.16*drive)
       roller[id]=max(0,gas)/(1+DT*(live?.85:8))
     }
   }
 }
 function litres(){
   let f=0,c=0,w=0,d=0
   for(let j=0;j<NZ;j++)for(let i=j*stride+1;i<=j*stride+NX;i++){
     const depth=h[i]
     f+=depth*fine[i];c+=depth*coarse[i];w+=depth*wet[i];d+=depth*drained[i]
   }
   for(const area of roller)w+=area/DX
   const scale=1000*DX*DZ
   return {fine:f*scale,coarse:c*scale,wet:w*scale,drained:d*scale}
 }
 const state=[fine,coarse,wet,drained,source,fronts,toe,roller,origin,onset,released]
 return {advect,inject,integrate,reset,fields,advanceEdge,breakWave,roller,released,onset,toe,litres,fronts,fine,coarse,wet,drained,source,
         save:()=>({stocks:state.map(a=>a.slice()),entrainment:opt.entrainment,halfLife:opt.halfLife}),
         load:b=>{state.forEach((a,i)=>a.set(b.stocks[i]));opt.entrainment=b.entrainment;opt.halfLife=b.halfLife}}
}
// STING 15 • Two local breaker clocks. The incoming bore is measured on
// the simulated field. No gate distance or absolute animation time triggers it.
const EXTRA=224,PROFILE=NX+1+EXTRA
// Stable rest coordinates through formation and collapse. Around the
// steep face reserve 3 samples per cell, with single intervals elsewhere.
// The renderer subdivides these same intervals further on demand.
const restColumn=Float32Array.from({length:PROFILE},(_,i)=>
 i<48?i:i<384?48+(i-48)/3:160+(i-384)*127/128)
function makeRoll(w){
 const {h,bed,q,foam,stride,opt}=w,dt=2*DT
 const {max,min,abs,sqrt,floor,round}=Math
 const sat=x=>max(0,min(1,x)),sw=x=>{x=sat(x);return x*x*(3-2*x)}
 const blend=(a,b,u)=>a+(b-a)*u
 const gain=opt.conflict??1, scale=opt.shoaling??1
 const lanes=Array.from({length:NZ},()=>({x:-4.5,b:0,v:2,last:-1,t0:-1,t1:-1,
  H:0,S:0,cs:0,cm:0,drive:0,ratio:0,ret:0,qret:0,xb:0,xs:0,gap:0,run:0,crest:0,peak:0,
  bias:0,debt0:0,debt1:0,entry0:0,entry1:0,resist:0,leadLag:0,mainLag:0,opening:0,contact0:-1,contact1:-1}))
 // Integrate a smooth reduction of phase velocity early in the rise.
 // The two ramps have equal duration. Integrated lost time is exactly lag.
 // Even at maximum lag the phase velocity is positive. During the final
 // 32% of free overturn and all subsequent motion its value is one.
 function elapsed(e,free,lag){
  if(lag<=0||e<=0)return e
  const rise=.68*free,end=rise+lag,edge=.32*rise
  if(e>=end)return e-lag
  const loss=lag/(end-edge)
  const ramp=u=>edge*u*u*u*(1-.5*u)
  if(e<edge)return e-loss*ramp(e/edge)
  if(e>end-edge)return e-lag+loss*ramp((end-e)/edge)
  return e-loss*(e-.5*edge)
 }
 let tick=0,small=0,large=0
 const now=new Float32Array(NZ*8),old=now.slice()
 function save(){return {tick,small,large,lanes:lanes.map(a=>({...a})),now:now.slice(),old:old.slice()}}
 function load(m){
  tick=m.tick;small=m.small;large=m.large;now.set(m.now);old.set(m.old)
  m.lanes.forEach((a,j)=>Object.assign(lanes[j],a))
 }
 function step(){
  tick++
  old.set(now)
  const f=foam.fronts,row=(tick&63)*FW*4,t=tick*dt
  for(let j=0;j<NZ;j++){
   const a=lanes[j],i=row+4*j,m=j*8
   // Under a heavy return a slow face can stop producing foam even
   // though its pressure jump is intact. Use the water's zero crossing
   // while that happens, so an entire strip never vanishes mid-curl.
   const k0=4*j,drag=w.loads[k0],interfaceX=w.loads[k0+1]
   const assist=sw(drag/1.5)*sw((w.loads[k0+3]-.012)/.064)
   const E=max(f[i+2],.34*assist)
   const weight=assist*(1-sw((f[i+2]-.036)/.085))
   const x=blend(f[i],interfaceX,weight),c=round((x-GATE)/DX),o=j*stride+1+c
   const valid=E>.032&&c>7&&c<NX-16&&(f[i+3]>.04||assist>.8)
   if(!valid){
    a.run=0;a.drive*=.875;a.ratio*=.89
    now[m+3]*=.84;now[m+7]*=.84
    if(now[m+3]<.001)now[m+3]=0
    if(now[m+7]<.001)now[m+7]=0
    continue
   }
   if(t-a.last>.45||x<a.x-.85){
    a.t0=a.t1=-1;a.drive=a.ratio=a.gap=a.run=a.peak=0;a.v=2;a.x=x
    a.bias=a.debt0=a.debt1=0
    a.resist=a.leadLag=a.mainLag=a.opening=0;a.contact0=a.contact1=-1
   }
   const prevX=a.x
   a.last=t;a.x=x;a.run+=dt
   const lag=((tick-7)&63)*FW*4+4*j
   const speed=f[lag+2]>.03?(x-f[lag])/.07:f[i+3]
   a.v+=.18*(min(3.2,max(.28,speed))-a.v)
   // Mean depth and momentum of water actually moving seaward across
   // 44 cm of the front. A draining film and a thick return differ.
   let depth=0,flux=0
   for(let k=o+3;k<=o+13;k++){
    if(h[k]>.002&&q[k]<0){
     let active=sw(-q[k]/(.14*h[k]))
     depth+=h[k]*active;flux-=q[k]*active
    }
   }
   const hr=depth/11,vr=flux/max(.001,depth),hi=h[o-5],vi=max(0,q[o-5]/max(.002,hi))
   const jump=max(0,h[o-5]+bed[o-5]-h[o+4]-bed[o+4])
   const level=max(0,h[o-5]+bed[o-5]),rest=max(.045,-bed[o])
   const collision=.5*hi*hr/max(.0001,hi+hr)*(vi+vr)**2
    *sw((vi-.064)/.22)*sw((vr-.075)/.27)*sw(jump/.113)
   a.drive+=.19*(collision-a.drive)
   // Measure the rise above the actual trough as well as still water.
   // The second breaker often meets a depressed, rapidly draining bed.
   const relief=opt.cove?max(level,.78*jump):level
   a.ratio+=.18*(relief/rest-a.ratio)
   a.ret=depth*DX;a.qret=flux/11;a.crest=jump
   // Relative discharge ahead of this lane, filtered over ~50 ms.
   // A thin film or still water carries very little opposition. Sample it
   // separately at each onset to avoid jumping phase as the return drains.
   const back=a.qret/(a.qret+hi*vi+.010)
   const opposition=sat(1.58*back)*sw(vr/.32)*sw(hr/.06)
   a.resist+=.18*(opposition-a.resist)
   // The counterflow flume can split into two folds. In the cove
   // the return instead loads and slows one connected overturn. A
   // secondary shoulder cannot spawn gas ahead of the falling lip.
   if(!opt.cove&&a.t0<0&&a.t1<0&&a.run>.12&&a.drive*gain>.079&&hr>.006&&E>.24&&a.ratio<1.38){
    a.t0=t;a.xs=x;a.peak=a.drive
    a.entry0=a.v;a.leadLag=opt.hold*a.resist
    a.S=min(.14,max(.057,.033+.58*a.drive+.065*min(.55,hr)))
    a.cs=sqrt(a.S/G)*(.94+.12*sat(vr));a.gap=.13;small++
   }
   if(a.t1<0&&a.run>.12&&a.ratio*scale>.86&&jump>.039&&E>.27&&bed[o]<.009){
    a.t1=t;a.xb=x
    a.entry1=a.v;a.mainLag=.68*opt.hold*a.resist
    a.H=opt.cove?min(.326+.14*sw((opt.first-.92)/.48),max(.095,.91*jump+.034+.19*a.drive)):min(.344,max(.095,1.12*jump+.035+.43*a.drive))
    a.cm=sqrt(a.H/G)*(.95+.12*sat(vi))
    large++
   }
   // A supported crest follows the actual distance travelled by the
   // solver front. Fade out that constraint before each lip goes into
   // free fall. Only lost travel under an active return counts.
   const local=drag*sw(1-Math.abs(x-w.loads[k0+1])/.8)
   a.bias+=.20*(local/(local+1.15)-a.bias)
   const d0=a.t0>=0&&t>a.t0?dt*a.bias*sat(1-a.v/max(.2,a.entry0))*sw((-old[m+6]-.95)/.60):0
   const d1=a.t1>=0&&t>a.t1?dt*a.bias*sat(1-a.v/max(.2,a.entry1))*sw((-old[m+2]-.95)/.60):0
   a.debt0+=d0;a.debt1+=d1
   const e0=t-a.t0-a.debt0,e1=t-a.t1-a.debt1
   const age=elapsed(e0,3.2*a.cs,a.leadLag)
   const ts=a.t0>=0?age/a.cs-3.20:-12
   const tm=a.t1>=0?elapsed(e1,3.52*a.cm,a.mainLag)/a.cm-3.52:-12
   if(ts>=0&&a.contact0<0)a.contact0=t
   // An airborne lip keeps its captured head even as the column
   // below drains. Its tip and receiving sheet meet at section 120.
   // Require a descending tip through closure, with a full-strength
   // landing, rather than starting air from pressure or a leading toe.
   if(a.t1>=0&&a.contact1<0){
    // Two points in the same material curve. The underside and
    // receiving sheet meet on the descending branch of the tip.
    if(opt.cove){
      const opening=lipOpening(tm,a.H)
      if(a.opening>0&&opening<=0&&old[m+3]>.98&&tm>=0)a.contact1=t
      a.opening=opening
    }else if(tm>=0)a.contact1=t
   }
   if(a.t0>=0){
    // Separation is integrated relative to the moving bore. Propagation
    // of the first wash slows, and the crest behind it catches up.
    const until=sw((ts+.7)/2.85)
    // Keep the leading fold coupled to the compressed front. The relative
    // throw also decreases with local adverse momentum during separation.
    const rate=e0>=dt?sat((age-elapsed(e0-dt+d0,3.2*a.cs,a.leadLag))/dt):1
    const open=(1-.45*a.bias)*rate*(.77+.51*sat(a.ret/.122))*sqrt(G*hi)
    const catchUp=min(.78*max(.02,(x-prevX)/dt),.44+.43*vr+.32*vi)
    a.gap=max(0,min(.91,a.gap+dt*blend(open,-catchUp,until)))
   }
   const env=(p,end)=>sw((p+3.48)/1.72)*(1-sw((p-1.20)/(end-1.20)))
   const mainH=a.H>0?a.H:.15,S=a.S>0?a.S:.07
   const rel=sw((a.gap-.065)/(.26+.66*mainH))
   const support=sw((hi-.046)/.125)
   let swell=env(tm,5.63)*(opt.cove?blend(1,support,sw((tm-.06)/1.63)):support)
   let smallWeight=env(ts,9.1)*rel
   if(a.t1>=0)smallWeight*=1-sw((tm-.92)/2.25)
   now[m]=x-.31*mainH;now[m+1]=mainH;now[m+2]=tm;now[m+3]=swell
   now[m+4]=x+a.gap-.24*S;now[m+5]=S;now[m+6]=ts;now[m+7]=smallWeight
  }
  if(tick===1)old.set(now)
 }
 const data=new Float32Array(NZ*8),shelter=new Float32Array(NZ)
 const table=breaker.A
 function lipOpening(p,H){
   // In the last part of the fall both knots have full support.
   // At closure they have the same horizontal coordinate and use
   // the same bed-clamped receiver. Negative gaps are not reopened.
   const frame=Math.min(120,Math.max(0,(p+6)*20))
   const k=Math.floor(frame),f=frame-k
   const gap=i=>table[i*896+431]-table[i*896+641]
   return H*blend(gap(k),gap(k+1),f)
 }
 // The very same non-dimensional folded section used offshore. The top,
 // underside and receiving face have separate material intervals. After
 // contact close the cavity onto the advancing toe without reversing it.
 function pack(t,water,out){
  const f=sat(1+t/dt-tick)
  let any=false
  for(let k=0;k<now.length;k++){
   data[k]=blend(old[k],now[k],f)
   if((k&3)===3&&data[k]>.0001)any=true
  }
  if(!any)return false
  for(let j=0;j<NZ;j++){
   const m=j*8,base=j*NX*4,o=j*PROFILE*4
   let v0=data[m+3],v1=data[m+7]
   shelter[j]=v0*(1-sw((data[m+2]+.04)/.65))
   function value(x,bedOnly=false){
    const p=min(NX-1.00001,max(0,(x-GATE)/DX)),i=floor(p),d=p-i,k=base+4*i
    return blend(water[k+1],water[k+5],d)+(bedOnly?0:blend(water[k],water[k+4],d))
   }
   for(let i=0;i<PROFILE;i++){
    const col=restColumn[i]
    const xr=GATE+col*DX,idx=o+4*i
    let xx=xr,yy=value(xr),tint=0
    for(let n=0;n<2;n++){
     const k=m+n*4,root=data[k],H=data[k+1],p=data[k+2],strength=data[k+3]
     if(strength<.0001||H<.01)continue
     const b=(xx-root)/H
     if(b<=-2.36||b>=3.86)continue
     // Keep the two lips disjoint until both have become rolling wash.
     const dist=data[m+4]-data[m]
     let fade=sw((b+2.36)/1.79)*(1-sw((b-1.42)/2.44))
     if(n===1){
      // Continue the front down the *mapped* receiving surface. Varying
      // opacity across a compressed material strip would invert that strip.
      const adv=max(0,data[m+2])
      const nose=data[m+1]*(1.4+1.32*(1-Math.exp(-adv/1.5)))
      fade*=1-v0*(1-sw((xx-data[m]-nose+.035)/max(.065,.88*H)))
     }
     const amount=strength*fade
     if(amount<.00001)continue
     // Once the cavity closes, return its samples to the outside of
     // the roller. A collapsed interval would otherwise leave a hard line.
     const lip=.5+.9*sw((p-.08)/.72)
     let w=b<0?144+27*b:b<lip?144+71*b/lip:b<1.4?216+103*(b-lip)/(1.4-lip):320+47*(b-1.4)/2.46
     const pc=max(0,min(639.999,(p+6)*20)),ip=floor(pc),lambda=pc-ip
     let tailX=0
     if(b>=1.4){
      const xAt=i=>blend(table[ip*896+2*i],table[(ip+1)*896+2*i],lambda)
      const tip=xAt(320)
      tailX=blend(tip,3.86,(b-1.4)/2.46)
      let lo=320,hi=390
      while(hi-lo>1){const mid=(hi+lo)>>1;if(xAt(mid)<tailX)lo=mid;else hi=mid}
      w=lo+sat((tailX-xAt(lo))/max(.0001,xAt(hi)-xAt(lo)))
     }
     const c=floor(w),g=w-c
     function sample(r,channel){
      const a=r*896+2*c+channel
      if(c>=216&&c<320&&r>=120){
       // Blend to the post-contact foot inside the closing air pocket.
       const tip=table[r*896+430+channel]
       return blend(blend(table[a],table[a+2],g),tip,sw((r-119)/6))
      }
      return blend(table[a],table[a+2],g)
     }
     const tx=tailX||blend(sample(ip,0),sample(ip+1,0),lambda)
     const ty=blend(sample(ip,1),sample(ip+1,1),lambda)
     const px=root+H*tx
     const receiver=value(root+H*1.5)
     const floorY=max(value(px,true)+.002,receiver+.24*min(0,px-root-H*1.5)*opt.slope)
     // Spend vertical head as the jet turns shoreward. Without this
     // correction the rising bed carries the crest UP through impact.
     const drawdown=opt.cove ? .255*sw((p+1.42)/1.82) : 0
     const py=floorY+H*ty*(1-drawdown)
     // Offset the small lip above the outgoing film. The larger one
     // replaces the steep part of the resolved face.
     xx=blend(xx,px,amount)
     yy=blend(yy,py,amount)
     // The analytic receiving curve has an unbounded low skirt. On dry
     // shingle let only the actual folding tongue overrun the wet grid.
     // Retract its thin outer branch as the throw dies out.
     if((b>.64||strength<.14)&&p>=0){
       const dry=xx-foam.toe[4*j]
       if(dry>0){
        const reach=H*(.27*sw(strength/.14)+1.25*strength)+.028
        const stop=sw((dry-.16*reach)/reach)*blend(1,sw((b-.64)/.8),sw(strength/.14))
        yy=blend(yy,value(xx,true),stop)
       }
     }
     const breaking=sw(p/.53)
     const white=breaking*sw((b+.88)/1.38)*(1-sw((b-1.22)/1.5))
     tint+=amount*(white-.72*(1-breaking))
    }
    out[idx]=col;out[idx+1]=xx;out[idx+2]=yy;out[idx+3]=tint
   }
  }
  return true
 }
 return {step,pack,save,load,lanes,now,old,data,shelter,stats:()=>({tick,small,large})}
}
// Native counterflow depth, transverse flux, tracer, local curl clocks and froth.
const w=shore({train:true,first:1.06,gap:4.65,foam:true,cove:true,postImpact:true,permeability:.026}),roll=makeRoll(w)
const section=new Float32Array(PROFILE*NZ*4),water=new Float32Array(NX*NZ*4)
// The static bed holds the buried fraction. These are its exposed grains.
// Positions use the solver chart (x alongshore, u uphill). The optional
// deterministic stride retains exactly the same grains for long soak tests.
function gravel(w,{every=1}={}){
 if(!Number.isSafeInteger(every)||every<1)throw Error('Invalid shingle sampling stride')
 const count=448*64,N=Math.ceil(count/every),out=new Float32Array(N*8)
 const p=new Float32Array(N*12),drift=new Float64Array(N)
 const {min,max,abs,floor}=Math,S=w.stride,dt=DT*5
 let seed=291811
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 let surge=0,clatter=0,active=0,offshore=0,deposited=0
 for(let i=0,n=0;i<count;i++){
  const x=20.8*((i%448+.21+.58*rand())/448-.5)
  const u=-1.46+2.98*(floor(i/448)+.18+.64*rand())/64+.153*Math.sin(x*1.65)+.043*Math.sin(x*4.95)
  const size=rand()**1.38,r=.0058+.0222*size,lock=.74+.53*rand()
  const cross=(rand()-.5)*.48,aspect=.60+.38*rand(),flat=.42+.39*rand()
  const spin=6.283185*rand(),tone=rand(),seat=rand()
  if(i%every)continue
  // Hiding and interlocking increase with diameter. The exposed fine tail
  // can migrate below the beach. Coarser clasts encounter a stable socket.
  const free=(1-size)**2*(1-.86*max(0,min(1,(r-.014)/.005)))
  const reach=.002+(.148+.173*seat)*free
  const limit=seat>.56&&r<.0128?u+2.55+(seat-.56)*3.6:(.08+.54*seat)*free
  p.set([x,u,0,0,0,0,free,.039*lock*(1+.73*size),cross,reach,limit,spin],n*12)
  out.set([x,0,u-.008*x*x,r,aspect,flat,spin,tone],n*8)
  n++
 }
 function update(){
  let spent=0,pulse=0,moving=0,exported=0,resting=0
  const {h,q,s,bed}=w
  for(let i=0,j=0,l=0;i<N;i++,j+=8,l+=12){
   const r=out[j+3],ax=p[l],az=p[l+1],mx=p[l+2],mz=p[l+3]
   const x=ax+mx,u=az+mz-drift[i]
   // Even a fully exported clast stays inside the inlet. Interpolate
   // discharge and depth first so a dry neighbour cannot launch a stone.
   const lane=20+x/.60,row=lane|0,f=lane-row,col=(u-GATE)/DX,c=col|0,t=col-c
   const a=row*S+c+1,b=a+S,A=(1-t)*(1-f),B=t*(1-f),C=(1-t)*f,D=t*f
   const depth=A*h[a]+B*h[a+1]+C*h[b]+D*h[b+1]
   const freedom=p[l+6],reach=p[l+9],span=reach*.49
   let vx=p[l+4],v=p[l+5],along=0,target=0,step=0
   if(depth>.0019){
    const inv=1/max(.005,depth)
    const vel=min(2.85,max(-2.85,(A*q[a]+B*q[a+1]+C*q[b]+D*q[b+1])*inv))
    const side=min(1.22,max(-1.22,(A*s[a]+B*s[a+1]+C*s[b]+D*s[b+1])*inv*(.60/DZ)))
    const wet=min(1,depth/(r*1.48))
    // Shields-like excess stress. Only the wetted part of the clast
    // receives drag. Downslope pressure lowers the threshold on return.
    const theta=.022*(vel*vel+.78*side*side)*wet/(1.65*G*2*r)
    const exceed=theta-p[l+7]*(vel<0?.84:1.10)
    if(exceed>0){
     const slip=exceed/(exceed+.052)
     const scale=slip*(.012+.988*freedom)
     target=scale*(.341*vel-.027)
     along=scale*(.25*side)+p[l+8]*target
     // A packet rolls over nearby sockets, then settles where the flow
     // stops. With no drive there is no spring back to a spawn point.
     target*=1-max(0,target>0?mz:-mz)/reach
     along*=1-max(0,along>0?mx:-mx)/span
     // Only sustained, energetic backwash erodes the supporting bed.
     // Integrate a small residual bedload per metre of return flow and
     // taper it as gravel deposits offshore. No respawn or packet swaps.
     const excess=max(0,-vel-.74)
     const remaining=max(0,1-drift[i]/p[l+10])
     const sweep=1+4.35*min(1,max(0,(excess-.22)/.61))
     step=dt*.00215*sweep*excess*excess*wet*slip*freedom*remaining
    }
    pulse+=min(1.4,abs(vel))*(vel>0?1:.27)*min(1,depth*24)
   }
   const response=depth>.0019?.23+.25*freedom:.66
   vx+=response*(along-vx);v+=response*(target-v)
   if(abs(v)<.00025&&target===0)v=0
   if(abs(vx)<.00025&&along===0)vx=0
   const dx=max(-span,min(span,mx+vx*dt)),dz=max(-reach,min(reach,mz+v*dt))
   if(abs(dx)===span)vx=0
   if(abs(dz)===reach)v=0
   p[l+2]=dx;p[l+3]=dz;p[l+4]=vx;p[l+5]=v
   drift[i]=min(p[l+10],drift[i]+step)
   const moved=abs(dx-mx)+abs(dz-mz-step)
   if(moved>.00012)moving++
   else if(abs(dz-drift[i])+abs(dx)>2*r)resting++
   spent+=moved
   const xx=ax+dx,uu=az+dz-drift[i]
   if(uu< -2)exported++
   const yaw=p[l+11]+(.72*(dz-drift[i])+.83*dx)/r
   const roll=abs(yaw*.63-floor(yaw*.63)-.5)
   const lift=min(.56,moved*62)*(.54+roll)
   const y=A*bed[a]+B*bed[a+1]+C*bed[b]+D*bed[b+1]
   out[j]=xx;out[j+1]=y+.125*(uu-u)+r*(.19+lift)
   out[j+2]=uu-.008*xx*xx;out[j+6]=yaw
  }
  surge+=.28*(-Math.expm1(-2.76*pulse/N)-surge)
  clatter+=.39*(-Math.expm1(-740*spent/N)-clatter)
  active=moving;offshore=exported;deposited=resting
 }
 update()
 return {out,update,read:()=>({stones:clatter,surge,active,offshore,deposited})}
}

// Two suspended-sediment tracers, 0.5 m texel centres in world coordinates.
// The RG8 snapshot is only a transport format. Repeated quantization at 20 Hz
// would freeze weak currents, so the field evolves in float throughout.
function makeSilt(w){
 const n=128,count=n*n,dt=10*DT,scale=2,step=scale*dt
 const {sin,cos,sqrt,max,min,round,abs}=Math,sat=x=>min(1,max(0,x))
 let dye=new Float32Array(2*count),next=new Float32Array(2*count)
 const out=new Uint8Array(2*count),field=()=>new Float32Array(count)
 const ux=field(),uz=field(),feed=field(),mix=field(),curve=field()
 const tap=new Uint16Array(count),cells=new Uint16Array(count)
 let live=0
 for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
  const x=(i+.5)/scale-32,z=(j+.5)/scale-54,u=z+.008*x*x,k=i+n*j
  // Restrict open-water transport to the sandy pocket. Beyond the solver
  // patch use a weak recirculation, with no synthetic backwash sources.
  if(z< -51||u>GATE+(NX-1)*DX||x< -21||x>28)continue
  const a=sat((12-abs(x))/3)*sat((u-GATE)/.86)
  if(a>0){
   const lane=round(x/.60+NZ/2)%NZ
   tap[k]=lane*w.stride+round((u-GATE)/DX)+1
   mix[k]=a;curve[k]=.016*x
  }else if(u>=0)continue
  cells[live++]=k
  ux[k]=.117*cos(.162*z+.081*x)+.043*sin(.312*z)
  uz[k]=-.061*cos(.162*z+.081*x)-.055*cos(.21*x)-.035
 }
 // Fixed seed and per-source phases keep the bathing paths independent of
 // frame rate and scene population. Smooth compact kernels leave clear gaps.
 const bathers=[]
 let seed=20871
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 for(let i=0;i<32;i++){
  const r=sqrt((i+.4)/32),a=2.399963*i
  bathers.push({x:15.6*r*cos(a)+1.5*rand(),z:-15+12.7*r*sin(a)+1.2*rand(),
   phase:rand()*6.283,speed:.082+.146*rand(),radius:scale*(4.75+1.92*rand())})
 }
 function inject(t){
  feed.fill(0)
  for(const b of bathers){
   const a=b.phase+b.speed*t,r=b.radius,inv=1/(r*r)
   const x=(b.x+32+1.61*cos(a))*scale-.5,z=(b.z+54+1.12*sin(1.39*a))*scale-.5
   const rate=.113+.043*cos(a*3.7)+.021*sin(9.3*a)
   for(let j=Math.ceil(z-r);j<=z+r;j++){
    const dy=(j-z)**2
    for(let i=Math.ceil(x-r);i<=x+r;i++){
     const q=1-((i-x)**2+dy)*inv
     if(q>0)feed[i+n*j]+=rate*q*q
    }
   }
  }
 }
 // Begin with a populated bay. No preloaded plume is used for green.
 inject(0)
 for(let l=0;l<live;l++){
  const k=cells[l],i=tap[k]
  if(!i||w.h[i]>.003){
   dye[k*2]=feed[k]/(.115+feed[k]);out[k*2]=round(255*dye[k*2])
  }
 }
 function update(){
  inject(w.t)
  const tide=.82+.24*cos(.193*w.t)
  for(let l=0;l<live;l++){
   const k=cells[l],p=2*k,i=tap[k],a=mix[k]
   let vx=ux[k]*tide,vz=uz[k]*tide,lift=0
   if(i){
    const h=w.h[i]
    if(h<.003){next[p]=next[p+1]=out[p]=out[p+1]=0;continue}
    // q and s store hu and hv. Undo lateral grid stretching and the
    // shoreline bend so signed return flow travels towards world -z.
    const inv=1/max(.008,h),v=w.q[i]*inv,u=w.s[i]*inv
    const across=u*(.60/DZ)
    vx+=a*(across-vx);vz+=a*(v-curve[k]*across-vz)
    // Quadratic bed stress above a settling threshold, depth limited.
    const shear=max(0,v*v+u*u-.024)
    lift=.66*a*sat(-v*3.8)*sat(h*33)*sat((.54-h)*3.2)*shear/(.30+shear)
   }
   // Backtrace, bilinear transport and a 5-point diffusion stencil.
   // A convex update bounds the concentrations, even at the edge of a bore.
   const x=(k&127)-max(-.45,min(.45,step*vx))
   const y=(k>>7)-max(-.45,min(.45,step*vz))
   const j=2*((x|0)+n*(y|0)),f=x-(x|0),g=y-(y|0)
   for(let c=0;c<2;c++){
    const r=p+c,b=j+c,d=b+2*n
    const lo=dye[b]+f*(dye[b+2]-dye[b])
    const hi=dye[d]+f*(dye[d+2]-dye[d])
    const advected=lo+g*(hi-lo)
    const avg=.25*(dye[r-2]+dye[r+2]+dye[r-2*n]+dye[r+2*n])
    const mixed=advected+(avg-advected)*(c ? .048 : .083)
    // Implicit exchange S(1-C) - lambda C, both rates in inverse seconds.
    const source=c?lift:feed[k]
    const value=(mixed+dt*source)/(1+dt*(source+(c ? .42 : .115)))
    next[r]=value;out[r]=round(255*value)
   }
  }
  const previous=dye;dye=next;next=previous
 }
 return {out,update}
}
const mobile=gravel(w),silt=makeSilt(w),rafts=makeRafts(w)
// No target is installed until the worker receives its first wave control.
// Smoothing at fixed physics ticks keeps the inlet independent of frame rate.
let waveTarget=null
const waveBlend=-Math.expm1(-DT/1.3)
function advanceTo(n){
 while(w.tick<n){
   if(waveTarget!==null){
     w.opt.first+=(waveTarget-w.opt.first)*waveBlend
     w.opt.power+=(waveTarget-w.opt.power)*waveBlend
   }
   w.step()
   if(!(w.tick&1))roll.step()
   w.foam.breakWave(w.tick,roll)
   rafts.step()
   if(!(w.tick%5))mobile.update()
   if(!(w.tick%10))silt.update()
 }
}
// Per lane, four independent contact sites: swash, bore, main lip and
// precursor. Space is the unbent solver chart until the last projection.
// Records contain u, height, speed, excitation, width and lateral velocity.
const sites=new Float32Array(NZ*4*6)
function projectContacts(dst,j,folded){
 const {min,max,abs}=Math
 const a=j*w.stride+1,first=j*PROFILE*8,last=first+(PROFILE-1)*8,o=j*24
 const lane=4*j,{toe,fronts,wet,coarse,fine}=w.foam
 const r=((w.tick>>1)%HIST)*FW*4+lane
 const {onset,roller}=w.foam
 const main=onset[2*j]>=0,small=onset[2*j+1]>=0
 if(!main&&!small)return
 const index=u=>a+max(0,min(NX-1,Math.round((u-GATE)/DX)))
 const sat=v=>min(1,max(0,v)),smooth=v=>{v=sat(v);return v*v*(3-2*v)}
 function add(slot,x,y,speed,power,width,id){
   const k=o+slot*6
   sites[k]=x;sites[k+1]=y;sites[k+2]=min(4,max(0,speed))
   sites[k+3]=sat(power);sites[k+4]=width
   sites[k+5]=w.s[id]/max(.006,w.h[id])*.60/DZ
 }
 let edge=toe[lane],speed=toe[lane+1],work=toe[lane+2],donor=toe[lane+3]|0
 // Find contact on each *displaced* surface, including weak simultaneous
 // returns. Before touchdown a free lip is not a source on the ground.
 let carry=0
 if(folded)for(let n=0;n<2;n++){
   const g=8*j+n*4,H=roll.data[g+1],age=roll.data[g+2],weight=roll.data[g+3]
   if(!(n?small:main)||age<0||weight<.001||H<=.01)continue
   const root=roll.data[g],where=(root+H*1.4-GATE)/DX
   let lo=0,hi=PROFILE-1
   while(hi-lo>1){const m=(lo+hi)>>1;if(section[4*(j*PROFILE+m)]<where)lo=m;else hi=m}
   const k=4*(j*PROFILE+lo),f=sat((where-section[k])/max(.0001,section[k+4]-section[k]))
   const x=section[k+1]*(1-f)+section[k+5]*f,y=section[k+2]*(1-f)+section[k+6]*f
   const power=sat(weight*1.48)*smooth(H/.099)
   const id=index(root-.04)
   add(2+n,x,y,max(roll.lanes[j].v,Math.sqrt(G*H)),power,.044+1.32*H,id)
   if(!n&&abs(edge-root)<3.2*H+.15)carry=max(carry,power)
 }
 const since=(w.tick-onset[2*j])*DT
 if(main&&since>.075&&fronts[r+2]>.003&&abs(fronts[r]-roll.lanes[j].x)<.44){
   const c=fronts[r],i=index(c)
   const L=max(a,i-3),R=min(a+NX-1,i+3)
   const jump=max(.012,w.h[L]+w.bed[L]-w.h[R]-w.bed[R])
   const u=fronts[r+3],opposed=max(0,-w.q[R]/max(.004,w.h[R]))
   const power=sat(fronts[r+2])*smooth((u+opposed-.05)/.68)*smooth((since-.075)/.175)
   const x=c+min(.072,.45*jump)
   let y=w.h[i]+w.bed[i],best=.09
   // Select the closest point on the face, not the largest peak in the row.
   for(let k=first;k<=last;k+=8){
     const err=abs(dst[k+2]-x)
     if(err<best&&dst[k+4]>.002){best=err;y=dst[k+1]}
   }
   add(1,x,y,u+.55*opposed,power,.068+min(.28,1.27*jump),L)
 }
 if(main&&(work>.001||carry>.001)){
   // Sub-cell crossing of the same 1.9 mm contour as water.wgsl. The lip
   // can land on nominally dry terrain outside its original columns.
   let foot=edge,level=w.bed[index(edge)]+.002
   let best=-Infinity
   for(let k=last-8;k>=first;k-=8){
    const h=dst[k+4],next=dst[k+12]
    if(h<.0019||next>=.0019)continue
    const f=(h-.0019)/max(.000001,h-next)
    const u=dst[k+2]+f*(dst[k+10]-dst[k+2])
    if(u<edge-.15||u>edge+(carry>0?.92:.048)||u<=best)continue
    best=u;foot=u;level=dst[k+1]+f*(dst[k+9]-dst[k+1])
   }
   work=max(work,carry);speed=max(speed,carry*1.46)
   // Follow the full width between the rolled toe and the
   // advancing column, including the last few mm of uprush.
   const width=max(.043+min(.205,.056*speed+1.2*w.h[donor]),.067+1.35*min(.21,max(0,foot-edge)))
   add(0,foot,level,speed,work,width,donor)
 }
 // Map a donor's gas onto the extended rolling surface. This projection
 // creates no mass and never feeds the transported fields back into h,q.
 for(let slot=0;slot<4;slot++){
  const b=o+slot*6,amp=sites[b+3]
  if(amp<.001)continue
  const x=sites[b],width=sites[b+4]
  const q=slot===0?donor:index(min(edge-.035,x-width*.52))
  let film=0,bubbles=0
  for(let i=max(a,q-3);i<=min(a+NX-1,q+2);i++){
   if(w.h[i]<.0001)continue
   film=max(film,wet[i])
   bubbles=max(bubbles,38*fine[i]+12*coarse[i])
  }
  // Read the crest reservoir independently of the wet/dry donor.
  // The pressure front can sit above a seaward-moving film with no
  // gas of its own. Rendering this support does not inject more gas.
  const parcel=2*j+(slot===3?1:0)
  const area=roller[parcel]
  const sheet=area/max(.15,width)
  const lead=slot===0?.042:.038+width*.29
  // The newly aerated sheet climbs the fold from the landing point.
  // Bound its travel along the face by elapsed time and strike speed.
  const spread=.025+1.12*max(.6,sites[b+2])*DT*(w.tick-onset[parcel])
  const anchor=sites[b+1]
  for(let k=first;k<=last;k+=8){
   const behind=x-dst[k+2],h=dst[k+4]
   if(behind>width||behind< -lead||h<.0001)continue
   const climb=max(0,dst[k+1]-anchor)
   const path=Math.sqrt(max(0,behind)**2+climb*climb)
   const reach=1-smooth((path-spread)/.042)
   const envelope=reach*amp*(1-smooth((behind-.18*width)/(.82*width)))*(1-smooth(-behind/lead))
   const intensity=envelope*(slot===0?1:.96)
   dst[k+7]=max(dst[k+7],intensity)
   dst[k+3]=max(dst[k+3],min(1,max(bubbles,118*sheet))*envelope)
   const thickness=min(.016,max(min(.31,film)*h,min(.78*h,sheet)))*envelope
   const code=dst[k+5]|0
   dst[k+5]=(code&65280)|max(code&255,Math.round(255*thickness/(thickness+.0015)))
   dst[k+6]+=intensity*max(0,sites[b+2]-dst[k+6])
  }
 }
}
// Depth-integrated air belongs on the water it came from. During
// overturn, a folded column can have a dry upper face over a bubbly
// return. Restrict the mapped stocks to the lower branch until the
// splash has actually travelled up the face. Never delete solver mass.
function separateFace(dst,j,folded){
 if(!folded)return
 const n=j*8,root=roll.data[n],H=roll.data[n+1],shape=roll.data[n+3]
 if(shape<.001||H<.01)return
 const stamp=w.foam.onset[2*j]
 const age=stamp>=0?(w.tick-stamp)*DT:0
 if(age>.5)return
 const hit=24*j+12
 const lipX=stamp>=0?sites[hit]:root+1.4*H
 const lipY=stamp>=0?sites[hit+1]:0
 const travel=age*(.65+1.31*Math.sqrt(G*H))
 const soft=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 const begin=j*PROFILE*8
 for(let k=begin;k<begin+PROFILE*8;k+=8){
   const x=dst[k+2],depth=dst[k+4]
   if(x<root-2.8*H||x>root+2.6*H)continue
   const y=dst[k+1]
   const back=lipX-x,climb=Math.max(0,y-lipY)
   const path=Math.hypot(Math.max(0,back),climb)
   // Retain the existing wake where it meets the lower sheet.
   const branch=soft((depth-.018)/.044)*soft((x-root+2.8*H)/H)*
       Math.max(soft((back+.018)/.075),soft((climb-.018)/.047))
   // Wetting varies with the local signed velocity. Broaden the
   // transition as the air packet disperses over the breaking face.
   const reach=travel*(.89+.092*Math.max(0,Math.min(2.5,dst[k+6])))
   const shield=branch*soft(shape/.55)*(stamp<0?1:soft((path-reach-.019)/(.038+.24*travel)))
   if(shield<=0)continue
   const keep=1-shield,code=dst[k+5]|0
   dst[k+3]*=keep
   dst[k+5]=Math.round((code&255)*keep)+256*Math.round((code>>8)*keep)
   dst[k+7]*=keep
 }
}
function snapshot(dst){
 w.pack(water)
 const folded=roll.pack(w.t,water,section)
 const {fine,coarse,wet,drained}=w.foam
 sites.fill(0)
 for(let j=0;j<NZ;j++)for(let i=0;i<PROFILE;i++){
   let l=j%NZ,k=(l*PROFILE+i)*4,b=(j*PROFILE+i)*8
   let col=restColumn[i]
   let m=Math.min(NX-2,Math.floor(col)),f=Math.min(1,col-m),a=l*w.stride+m+1
   const left=(1-f)*w.h[a],right=f*w.h[a+1]
   const h=left+right,bed=(1-f)*w.bed[a]+f*w.bed[a+1]
   // Convert bent column samples to the two projected gas thicknesses.
   // The two bytes fit losslessly in the old wetness float. Ground
   // wetness already has a separate 288 x 40 upload.
   const film=left*wet[a]+right*wet[a+1],lace=left*drained[a]+right*drained[a+1]
   const packed=Math.round(255*film/(film+.0015))+256*Math.round(255*lace/(lace+.0035))
   const gas=Math.min(1,(38*(left*fine[a]+right*fine[a+1])+12*(left*coarse[a]+right*coarse[a+1]))/Math.max(.001,h))
   const t=folded?section[k+3]:0
   let u=folded?section[k+1]:GATE+DX*col,Y=folded?section[k+2]:h+bed
   dst[b]=(j-NZ/2)*.60;dst[b+1]=Y;dst[b+2]=u;dst[b+3]=Math.max(0,Math.min(1,.89*gas+.54*t*Math.min(1,gas*3)))
   const ix=Math.max(0,Math.min(NX-1.00001,(u-GATE)/DX)),lo=ix|0,p=l*w.stride+lo+1
   const floor=w.bed[p]+(ix-lo)*(w.bed[p+1]-w.bed[p])
   dst[b+4]=Math.max(0,Y-floor);dst[b+5]=packed
   dst[b+6]=Math.min(4,Math.max(-3,((1-f)*w.q[a]+f*w.q[a+1])/Math.max(.006,h)))
   dst[b+7]=(1-f)*w.foam.released[a]+f*w.foam.released[a+1]
 }
 for(let j=0;j<NZ;j++){projectContacts(dst,j,folded);separateFace(dst,j,folded)}
 const seam=NZ*PROFILE*8
 dst.copyWithin(seam,0,8*PROFILE)
 for(let k=seam;k<seam+8*PROFILE;k+=8)dst[k]=12
 return dst
}
if(typeof self!=='undefined'){
 let idle=[],running=false
 self.onmessage=({data})=>{
  if(data.buffer){idle.push(data.buffer);return}
  if('wave' in data||'entrainment' in data||'halfLife' in data){
    if(Number.isFinite(data.wave)){
      waveTarget=Math.max(.25,Math.min(1.55,data.wave))
      if(w.tick===0)w.opt.first=w.opt.power=waveTarget
    }
    if(Number.isFinite(data.entrainment))w.opt.entrainment=Math.max(0,Math.min(4,data.entrainment))
    if(Number.isFinite(data.halfLife))w.opt.halfLife=Math.max(.01,Math.min(60,data.halfLife))
    if(!Number.isFinite(data.tick))return
  }
  if(running)return
  running=true
  const n=Math.min(w.tick===0?550:w.tick+10,Math.max(w.tick,Math.floor(data.tick)))
  advanceTo(n)
  const bytes=8*4*PROFILE*(NZ+1),buf=idle.pop()||new ArrayBuffer(bytes+NX*NZ+mobile.out.byteLength+rafts.byteLength+silt.out.byteLength)
 snapshot(new Float32Array(buf,0,bytes/4))
 const wet=new Uint8Array(buf,bytes,NX*NZ)
 for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++)wet[j*NX+k]=Math.round(w.wet[j*w.stride+k+1]*255)
  new Float32Array(buf,bytes+NX*NZ,mobile.out.length).set(mobile.out)
  const carriers=rafts.pack(buf,bytes+NX*NZ+mobile.out.byteLength)
  new Uint8Array(buf,buf.byteLength-silt.out.byteLength).set(silt.out)
  self.postMessage({buffer:buf,swell:w.swell.publish(w.t),...mobile.read(),onset:w.foam.onset,tick:w.tick,roll:roll.stats(),mass:w.budget(),
                    inlet:w.opt.first,air:w.foam.litres(),rafts:carriers,sites},[buf])
  running=false
 }
}

// A node carries material coordinates, never gas mass. Gas stays in the
// solver's advected stocks. Raft creation, deformation and loss therefore
// cannot create foam or change a single water or shingle velocity.
// World x,z in metres. Bins cover [-12,12) x [-7,7) at 25 cm pitch.
function makeRafts(w,obstacles=true){
 const {min,max,abs,sqrt,floor,cos,sin}=Math
 const cap=3072,W=96,H=56,slots=16,stride=w.stride
 const records=new Float32Array(cap*12)
 // Two more vec4s per live slot. Material-space bend, differential
 // rotation, extension history, agitation and connected-film fraction.
 const sheet=new Float32Array(cap*8)
 const live=new Uint16Array(cap),free=new Uint16Array(cap)
 const base=new Float32Array(cap),fading=new Uint8Array(cap),near=new Uint8Array(cap)
 const first=new Int16Array(W*H/4),next=new Int16Array(cap)
 first.fill(-1)
 const counts=new Uint8Array(W*H)
 const binBytes=W*H*slots*2,spillBytes=256*slots*2,byteLength=binBytes+records.byteLength+sheet.byteLength+spillBytes
 for(let i=0;i<cap;i++)free[i]=cap-1-i
 let n=0,births=0,retired=0,splits=0,sequence=0,clock=0
 // Stable per-node material identity. A reassigned slot never reuses its
 // last phase. Sample a unique 24-bit float permutation at each birth.
 function mixBits(v){
   v=Math.imul(v^(v>>>16),0x7feb352d)
   v=Math.imul(v^(v>>>15),0x846ca68b)
   return (v^(v>>>16))>>>0
 }
 function random(){return mixBits(++sequence)/4294967296}
 function sat(v){return max(0,min(1,v))}
 function signal(v){return v/sqrt(1+v*v)}
 // The five protrusions used by scene.js and rockBore, in world space.
 const rocks=outcrops
 // All samples reuse these scalar registers. Evaluate hu and hv, then
 // divide by the *same* bilinear depth. The alongshore domain is periodic.
 let wetShare=0,forcing=0,vx=0,vz=0,depth=0,film=0,close=0,core=0,rx=0,rz=0
 function sample(x,z,needFilm){
   const col=(z+.008*x*x-GATE)/DX
   depth=film=vx=vz=close=core=0
   if(col<0||col>NX-1||x< -12||x>=12)return
   const lane=min(NZ-1e-6,x/.60+NZ*.5),j=floor(lane),i=min(NX-2,col|0)
   const a=j*stride+i+1,b=j===NZ-1?i+1:a+stride
   const f=col-i,g=lane-j
   const wa=(1-f)*(1-g),wb=f*(1-g),wc=(1-f)*g,wd=f*g
   const ha=w.h[a]*wa,hb=w.h[a+1]*wb,hc=w.h[b]*wc,hd=w.h[b+1]*wd
   depth=ha+hb+hc+hd
   if(depth<.0019)return
   if(needFilm){
    const {wet,drained,released:source}=w.foam
    const fresh=ha*wet[a]+hb*wet[a+1]+hc*wet[b]+hd*wet[b+1]
    film=fresh+ha*drained[a]+hb*drained[a+1]+hc*drained[b]+hd*drained[b+1]
    wetShare=fresh/max(1e-10,film)
    forcing=source?sat((ha*source[a]+hb*source[a+1]+hc*source[b]+hd*source[b+1])/depth):0
   }
   const inv=1/max(.005,depth)
   vx=(w.s[a]*wa+w.s[a+1]*wb+w.s[b]*wc+w.s[b+1]*wd)*inv*(.60/DZ)
   vz=(w.q[a]*wa+w.q[a+1]*wb+w.q[b]*wc+w.q[b+1]*wd)*inv-.016*x*vx
   if(!obstacles||z< -3||z>.8||x< -9.5||x>7.2)return
   const rock=rocks[x< -6?0:x< -2.5?1:x<.3?2:x<3.65?3:4]
   const dx=x-rock[0],dz=z-rock[1],r=rock[2],d2=dx*dx+dz*dz
   if(d2>=49*r*r)return
   const d=sqrt(max(d2,1e-10))
   const immersion=max(0,(depth-rock[3])/(1.19*r))
   const exposure=sat((1.64-immersion)*1.45)
   if(!exposure)return
   close=exposure*sat((5.3-d/r)/3.35)
   const rad=r*sqrt(max(0,1-immersion*immersion))
   if(d<rad){core=rad-d;rx=dx/d;rz=dz/d}
   const speed=sqrt(vx*vx+vz*vz)
   if(speed<.001)return
   // Potential flow split round the exposed cross-section. A small
   // submerged cap still sheds a wake as the front rolls over it.
   const nx=dx/d,nz=dz/d,radial=nx*vx+nz*vz
   const tx=vx/speed,tz=vz/speed
   const invR=1/r,down=(dx*tx+dz*tz)*invR,side=(dx*tz-dz*tx)*invR
   const k=exposure*min(1,max(.24*r*r,rad*rad)/max(d2,.000001))*sat(7-d*invR)
   vx+=k*(vx-2*nx*radial);vz+=k*(vz-2*nz*radial)
   if(down>.18&&abs(side)<3.5){
     // Opposite-signed recirculation downstream. The two centres change
     // with the local flow direction, depth and speed, not a clock.
     const q=down-1.7-.32*min(2,speed)
     const l=side-.78,u=side+.78
     const gain=speed*exposure*sat((down-.18)*1.25)*sat((6.5-down)*.45)*sat((3.5-abs(side))*.65)
     const a=.72/(.60+l*l+q*q),b=.72/(.60+u*u+q*q)
     // Foam 0.13's finite core, opposite circulation in each wake.
     // The converging part keeps its sign on both sides. The core
     // scale and envelope follow Water 04's local forcing principle.
     const inward=.009/.118
     const along=gain*(l*a-u*b-.31/(1+side*side+.17*q*q)-inward*q*(a+b))
     const cross=gain*(q*(b-a)-inward*(l*a+u*b))
     vx+=tx*along+tz*cross;vz+=tz*along-tx*cross
   }
 }
 // Sample a short cross in the local liquid. Dry samples extend the
 // centre velocity so a stationary shoreline cannot act like a brake.
 // The second difference bends the interior of a patch, even between
 // two adjacent carriers moving at the same speed.
 function deform(id,o,x,z,r,u,v,wet,hit,wake){
   const h=.155*r,k=.5/h,dt=4*DT
   sample(x+h,z,false)
   const xp=depth>.0019?vx:u,zp=depth>.0019?vz:v
   sample(x-h,z,false)
   const xm=depth>.0019?vx:u,zm=depth>.0019?vz:v
   sample(x,z+h,false)
   const xq=depth>.0019?vx:u,zq=depth>.0019?vz:v
   sample(x,z-h,false)
   const xn=depth>.0019?vx:u,zn=depth>.0019?vz:v
   const a=(xp-xm)*k,c=(zp-zm)*k,b=(xq-xn)*k,d=(zq-zn)*k
   const m=records,t=8*id,S=sheet
   const div=a+d,spin=.5*(c-b),shear=.5*sqrt((a-d)*(a-d)+(b+c)*(b+c))
   m[o+10]+=.28*(signal(-.25*div)-m[o+10])
   m[o+11]+=.28*(signal(.42*spin)-m[o+11])
   // Backward material map D_t M = -M grad(u). Cayley midpoint update
   // preserves pure rotation. Limit the step at shocks, then bound the
   // principal lengths only if the supported range has been exceeded.
   const e=min(.5*dt,.39/max(.001,abs(a)+abs(b),abs(c)+abs(d)))
   const inv=2/((1+e*a)*(1+e*d)-e*e*b*c)
   const xx=inv*(1+e*d)-1,xz=-inv*e*b,zx=-inv*e*c,zz=inv*(1+e*a)-1
   const A=m[o+4]*xx+m[o+5]*zx,B=m[o+4]*xz+m[o+5]*zz
   const C=m[o+6]*xx+m[o+7]*zx,D=m[o+6]*xz+m[o+7]*zz
   const x0=.5*(A+D),y0=.5*(C-B),x1=.5*(A-D),y1=.5*(C+B)
   const rot=sqrt(x0*x0+y0*y0),dev=sqrt(x1*x1+y1*y1)
   const det=(rot+dev)*(rot-dev)
   const area=sqrt(max(.28,min(3.60,det)))
   const ratio=min(2.75,3.75/area,area/.28,(rot+dev)/sqrt(max(1e-10,det)))
   const R=.5*area*(ratio+1/ratio)/rot,T=.5*area*(ratio-1/ratio)/max(1e-9,dev)
   m[o+4]=x0*R+x1*T;m[o+5]=y1*T-y0*R;m[o+6]=y0*R+y1*T;m[o+7]=x0*R-x1*T

   // Transport a bounded quadratic correction in rotating material
   // coordinates. Uniform translation and linear velocity give zero.
   const ux=.5*(xp+xm)-u,uz=.5*(zp+zm)-v,vx2=.5*(xq+xn)-u,vz2=.5*(zq+zn)-v
   const cs=x0*x0/(rot*rot),sn=1-cs
   const X=A*ux+B*uz,Y=C*ux+D*uz,Z=A*vx2+B*vz2,W=C*vx2+D*vz2
   const turn=min(1,dt*(.54*shear+.21*abs(div)+1.7*hit))
   for(let i=0;i<4;i++){
     const f=i<2?cs:sn
     const push=(i&1)?Y*f+W*(1-f):X*f+Z*(1-f)
     S[t+i]=max(-.033,min(.033,S[t+i]*(1-turn)-dt*push))
   }
   // A rotating disc should stay a disc. Integrate only the difference
   // between local spin and the spin over the wider patch as extra twist.
   let twist=0
   if(abs(spin)>.05||wake>.01||shear>.29){
     const H=.62*r
     sample(x+H,z,false);let z1=depth>.0019?vz:v
     sample(x-H,z,false);z1-=depth>.0019?vz:v
     sample(x,z+H,false);let x1=depth>.0019?vx:u
     sample(x,z-H,false);x1-=depth>.0019?vx:u
     twist=spin-.25*(z1-x1)/H
   }
   S[t+4]=max(-1.28,min(1.28,S[t+4]*(1-.64*turn)+dt*9*signal(twist/9)))
   // Wetness comes from the transported gas partition. Only extensional
   // strain damages bridges. Incoming churn renews the film. The two
   // histories affect optical topology, never the gas or liquid budget.
   const extension=max(0,.5*div+shear)
   const feed=dt*(7*hit+2.4*wet*wet)
   const stir=dt*(6*hit+1.8*max(0,m[o+10])+.4*wake*abs(spin))
   const churn=S[t+6]=(S[t+6]+stir)/(1+2.1*dt+stir)
   const stretch=dt*min(9,extension)*(.57+.65*(1-wet))
   const load=S[t+5]=(S[t+5]+stretch)/(1+stretch+feed)
   const f=S[t+7],thin=1-wet
   const front=4.65*f*(1-f)*(f-.75+.42*wet)
   const loss=thin*thin*(1.15+.89*load+.51*min(6,extension))*(1-.80*churn)
   S[t+7]=sat((f+dt*front+feed)/(1+dt*loss+feed))
 }
 // Half-metre centre hash for birth exclusion and gentle overlap removal.
 function cell(x,z){return min(27,floor((z+7)*2))*48+min(47,floor((x+12)*2))}
 function insert(id){
   const o=id*12,k=cell(records[o],records[o+1])
   next[id]=first[k];first[k]=id
 }
 function crowded(x,z,r,scale,id){
   const k=cell(x,z),x0=k%48,age=id<0?-1:records[12*id+9]
   for(let row=k>=48?k-48:k;row<=min(k+48,first.length-1);row+=48){
    for(let j=row-(x0>0?1:0);j<=row+(x0<47?1:0);j++){
      for(let t=first[j];t!==-1;t=next[t]){
       if(fading[t]||t===id)continue
       const p=t*12
       if(records[p+9]<age||(records[p+9]===age&&t>id))continue
       const dx=x-records[p],dz=z-records[p+1],limit=(r+records[p+2])*scale
       if(dx*dx+dz*dz<limit*limit)return true
      }
    }
   }
   return false
 }
 function seed(x,z){
   if(n===cap||x<=-12||x>=12||z<=-7||z>=7)return false
   sample(x,z,true)
   if(depth<.0022||film<.000023||core>0)return false
   const size=.295+.2*random(),r=size*(1-.35*close)
   if(crowded(x,z,r,.431-.05*close,-1))return false
   const id=free[n],o=12*id,angle=random()*2*Math.PI,A=cos(angle),B=sin(angle)
   live[n++]=id;fading[id]=near[id]=0;base[id]=size
   const m=records
   m[o]=x;m[o+1]=z;m[o+2]=r;m[o+3]=.035
   m[o+4]=m[o+7]=A;m[o+5]=B;m[o+6]=-B
   m[o+8]=((Math.imul(++births,0x9e3779)+0x34db8d)&0xffffff)/16777216
   m[o+9]=m[o+10]=m[o+11]=0
   const t=8*id
   sheet.fill(0,t,t+8);sheet[t+6]=forcing;sheet[t+7]=.68+.32*wetShare
   insert(id)
   return true
 }
 function replenish(){
   first.fill(-1)
   for(let k=0;k<n;k++)insert(live[k])
   // Converging fronts and the lee eddies open small gaps faster than
   // the 25 cm stratified trials can fill them. Probe the flanks at 50 Hz.
   // Every trial still needs wet or drained gas and an uncovered location.
   if(obstacles)for(const [x,z,r] of rocks){
    for(let i=0;i<12;i++){
     const a=(i+random())*Math.PI/6,d=(1+random()*2.3)*r
     seed(x+d*cos(a),z+d*sin(a))
    }
   }
   const oldCount=n
   for(let k=0;k<oldCount;k++){
    const id=live[k],o=12*id
    if(fading[id])continue
    const x=records[o],z=records[o+1],r=records[o+2]
    if(crowded(x,z,r,.334,id)){fading[id]=1;continue}
    if(near[id]===1){
     // As a support shrinks at an obstacle, seed uncovered air on the
     // two flanks. The same gas field bounds both children.
     near[id]=2
     sample(x,z,false)
     const s=.86*r/max(.10,sqrt(vx*vx+vz*vz)),a=vz*s,b=-vx*s
     if(seed(x+a,z+b))splits++
     if(seed(x-a,z-b))splits++
    }
   }
   // Stratified trials cover each bin once every 80 ms. Each birth tests
   // the live gas stock and all nearby carriers, including new arrivals.
   for(let i=clock/4%4;i<W*H;i+=4){
    const x=(i%W+random())*.25-12,z=((i/W|0)+random())*.25-7
    seed(x,z)
   }
 }
 function step(){
   clock++
   const m=records
   for(let k=n-1;k>=0;k--){
    const id=live[k],o=id*12,x=m[o],z=m[o+1],r=m[o+2]
    sample(x,z,false)
    sample(x+.5*DT*vx,z+.5*DT*vz,true)
    let px=x+DT*vx,pz=z+DT*vz
    if(core>0){px+=rx*min(.011,core);pz+=rz*min(.011,core)}
    if(depth<=.0019||px<=-12||px>=12||pz<=-7||pz>=7||film<.000004)fading[id]=1
    const weight=fading[id]?m[o+3]-DT/.21:min(1,m[o+3]+DT/.145)
    if(depth<=.0019||px<=-12||px>=12||pz<=-7||pz>=7||weight<=0){
     m[o+3]=0;free[--n]=id;live[k]=live[n];retired++;continue
    }
    m[o]=px;m[o+1]=pz;m[o+2]+=.075*(base[id]*(1-.35*close)-r)
    m[o+3]=weight;m[o+9]+=DT
    if(close>.67&&!near[id])near[id]=1
    if(close<.19)near[id]=0
    if(!((clock+id)&3)){
     // Re-evaluate at the new centre, not the preceding RK midpoint.
     sample(px,pz,true)
     if(depth>.0019)deform(id,o,px,pz,r,vx,vz,wetShare,forcing,close)
    }
   }
   if(!(clock&3))replenish()
 }
 // Keep the strongest contributors to the common sixth-power basis
 // even in a saturated bin. For the analytic dominance test, compare
 // the shader's untruncated quadratic weights over the whole rectangle.
 // The minimum of their difference separates into two 1D minima.
 const bx=new Float64Array(slots+1),bz=bx.slice(),coef=bx.slice(),peak=bx.slice()
 function lowest(a,b){
   if(a>0&&b<0&&b> -2*a)return -.25*b*b/a
   return min(0,a+b)
 }
 function retain(bins,idx,id,i,j){
   const m=records
   for(let k=0;k<=slots;k++){
     const o=(k===slots?id:bins[idx+k]-1)*12
     const x=4*(m[o]+12)-i,z=4*(m[o+1]+7)-j,r=4*m[o+2]
     const a=m[o+3]/(r*r)
     coef[k]=a;bx[k]=2*x*a;bz[k]=2*z*a
     peak[k]=m[o+3]-a*(x*x+z*z)
   }
   let loser=slots,best=-1,weakest=Infinity
   for(let n=slots;n>=0;n--){
     let above=0
     for(let k=0;k<=slots;k++){
       if(n===k)continue
       const a=coef[n]-coef[k]
       const margin=peak[k]-peak[n]+lowest(a,bx[k]-bx[n])+lowest(a,bz[k]-bz[n])
       if(margin>1e-7)above++
     }
     // Favour the least competitive support. A count >= 3 proves its
     // omission cannot affect any positive top-three weight in this bin.
     const top=peak[n]-lowest(coef[n],-bx[n])-lowest(coef[n],-bz[n])
     if(above>best||(above===best&&top<weakest)){best=above;weakest=top;loser=n}
   }
   if(loser!==slots)bins[idx+loser]=id+1
 }
 // Topology of the continuous film. Rebuild from the current support
 // discs at publication so a separating bridge can split again. Keep all
 // internal carriers and their strain, age and seed. The one-metre centre
 // list is independent of both the birth hash and the GPU bin capacity.
 const gridW=W/4,gridH=H/4
 const heads=new Int16Array(gridW*gridH),links=new Int16Array(cap)
 // Negative root size, positive parent ID + 1, or zero for inactive slots.
 const parents=new Int16Array(cap)
 let components=0,largestComponent=0,maxRadius=0
 function component(id){
   if(!parents[id])return -1
   while(parents[id]>0){
    const p=parents[id]-1
    if(parents[p]>0)parents[id]=parents[p]
    id=p
   }
   return id
 }
 function connect(id){
   const m=records,o=id*12,x=m[o],z=m[o+1],r=m[o+2]
   const reach=maxRadius+r
   const cx=max(0,min(gridW-1,floor(x+12))),cz=max(0,min(gridH-1,floor(z+7)))
   const left=max(0,min(cx,floor(x+12-reach))),right=min(gridW-1,max(cx,floor(x+12+reach)))
   const bottom=max(0,min(cz,floor(z+7-reach))),top=min(gridH-1,max(cz,floor(z+7+reach)))
   maxRadius=max(maxRadius,r)
   parents[id]=-1;components++
   let root=id
   for(let j=bottom;j<=top;j++){
    for(let i=j*gridW+left;i<=j*gridW+right;i++){
     for(let t=heads[i];t!==-1;t=links[t]){
      const p=t*12,dx=x-m[p],dz=z-m[p+1],d=r+m[p+2]
      if(dx*dx+dz*dz>=d*d)continue
      let other=component(t)
      if(other===root)continue
      if(parents[root]>parents[other]){
       const temp=root;root=other;other=temp
      }
      parents[root]+=parents[other];parents[other]=root+1;components--
     }
    }
   }
   largestComponent=max(largestComponent,-parents[root])
   const key=cz*gridW+cx
   links[id]=heads[key];heads[key]=id
 }
 function pack(buffer,offset=0){
  const bins=new Uint16Array(buffer,offset,W*H*slots)
  bins.fill(0);counts.fill(0)
  heads.fill(-1);parents.fill(0);components=largestComponent=maxRadius=0
  const m=records
  // Up to 256 crowded bins get a second block of sixteen IDs each.
  // Slot 15 then holds a pointer and its previous ID moves to the block.
  const extra=new Uint16Array(buffer,offset+byteLength-spillBytes,spillBytes/2)
  extra.fill(0)
  let overflow=0,maxBin=0,blocks=0,pruned=0
  for(let k=0;k<n;k++){
    const id=live[k],o=12*id,x=4*(m[o]+12),z=4*(m[o+1]+7),r=4*m[o+2],r2=r*r
    connect(id)
    const left=max(0,floor(x-r)),right=min(W-1,floor(x+r)),bottom=max(0,floor(z-r)),top=min(H-1,floor(z+r))
    for(let j=bottom;j<=top;j++){
     const y=max(0,j-z,z-j-1)
     for(let i=left;i<=right;i++){
      const u=max(0,i-x,x-i-1)
      if(u*u+y*y>=r2)continue
      const key=j*W+i,idx=key*slots,num=counts[key]
      if(num<slots){
       bins[idx+num]=id+1;counts[key]++
       if(num+1>maxBin)maxBin=num+1
      }else{
       overflow++
       const p=idx+slots-1
       if(num===slots&&blocks<256){
         extra[blocks*slots]=bins[p]
         bins[p]=32768+blocks++
       }
       if(bins[p]<32768){
         retain(bins,idx,id,i,j);pruned++
       }else{
         const start=(bins[p]-32768)*slots
         if(num<slots*2-1){
           extra[start+num-slots+1]=id+1;counts[key]++
           if(num+1>maxBin)maxBin=num+1
         }else{
           retain(extra,start,id,i,j);pruned++
         }
       }
      }
     }
    }
  }
  new Float32Array(buffer,offset+binBytes,m.length).set(m)
  new Float32Array(buffer,offset+binBytes+m.byteLength,sheet.length).set(sheet)
  return {active:n,overflow,blocks,pruned,maxBin,births,retired,splits,components,largestComponent}
 }
 return {step,pack,byteLength,binBytes,records,sheet,seed,component,get active(){return n}}
}
