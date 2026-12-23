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
// Inlet r+ is set using the actual, post-rollover v06 surface at x = 5.2 H.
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
function shore(options={}){
 const opt={...baseOptions,...options}
 const {max,min,sqrt,abs,cos,sin}=Math
 const stride=NX+2,count=stride*NZ,vec=()=>new Float64Array(count)
 const h=vec(),bed=vec(),q=vec(),s=vec(),u=vec(),v=vec(),wet=vec(),dye=vec(),f=vec()
 const dh=vec(),dq=vec(),ds=vec(),dd=vec()
 const foam=opt.foam?makeFroth(h,bed,q,stride,opt):null
 const delay=vec(),scale=vec(),turn=vec()
 const c0=sqrt(G*DEEP),dxx=1/DX,dzz=1/DZ
 let ticks=0,net=0,clamped=0,largest=0,nsub=0
 for(let j=0;j<NZ;j++){
   const z=(j-NZ*.5)*DZ,a=z*Math.PI*2/(DZ*NZ)
   ;[delay[j],scale[j]]=lateral(z,opt.oblique)
   turn[j]=-(lateral(z+.01,opt.oblique)[0]-lateral(z-.01,opt.oblique)[0])*c0/.02
   for(let k=0;k<=NX+1;k++){
     let x=GATE+(k-1)*DX,i=j*stride+k
     const shoal=opt.oblique*(.023*sin(a+.42*x)+.014*sin(3*a+.87*x)+.0045*sin(6*a-2.8*x)+.002*sin(9*a+5*x))
     bed[i]=max(-DEEP,x*opt.slope+shoal*min(1,max(0,(x-GATE)/1.1)))
     h[i]=max(0,-bed[i])
   }
 }
 function volume(){let m=0;for(let j=0;j<NZ;j++)for(let i=j*stride+1;i<=j*stride+NX;i++)m+=h[i];return m*DX*DZ}
 const initial=volume()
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
   const pair=pairAt(t,opt)
   const tail=opt.train&&pair.start>START&&t-pair.start<1.4?pairAt(pair.start-2*opt.gap,opt):null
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
     let t0=t-pair.start-delay[j],t1=t-pair.start-pair.gap+delay[j]*.72
     const e0=pair.first*scale[j]*forcing(t0)
     let e1=pair.power*(2-scale[j])*forcing(t1)
     if(tail)e1+=tail.power*(2-scale[j])*forcing(t-tail.start-tail.gap+delay[j]*.72)
     const rp=4*sqrt(G*(DEEP+e0+e1))-2*c0,rm=u[a+1]-2*sqrt(G*h[a+1])
     u[a]=.5*(rp+rm);h[a]=(rp-rm)**2/(16*G)
     v[a]=u[a]>0?turn[j]*u[a]*(e0-.72*e1)/max(.0001,e0+e1):v[a+1]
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
       wet[i]=depth>.0015?1:max(0,wet[i]-dt/32)
     }
   }
   largest=max(largest,lambda*dt)
   return dt
 }
 function step(){let left=DT;while(left>1e-9)left-=advance((ticks+1)*DT-left,left);ticks++;if(foam&&ticks%2===0)foam.fields(ticks)}
 const state=[h,q,s,dye,wet,loads]
 function save(){return {ticks,net,clamped,largest,nsub,reaction,work,froth:foam&&foam.save(),fields:state.map(a=>a.slice())}}
 function load(b){({ticks,net,clamped,largest,nsub,reaction,work}=b);state.forEach((a,i)=>a.set(b.fields[i]));if(foam)foam.load(b.froth)}
 function pack(out=new Float32Array(NX*NZ*4)){
   for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
     let i=j*stride+k+1,w=4*(j*NX+k)
     out[w]=h[i];out[w+1]=bed[i];out[w+2]=h[i]>.0001?q[i]/h[i]:0;out[w+3]=h[i]>.0015?dye[i]/h[i]:-wet[i]
   }
   return out
 }
 return {foam,loads,step,save,load,pack,volume,opt,h,q,s,dye,bed,wet,stride,get tick(){return ticks},get t(){return ticks*DT},
  budget:()=>({initial,net,residual:volume()-initial-net,clamped,largest,nsub,reaction,work})}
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
   const load=min(.31,.0035/max(.001,h[i]))*min(1,opt.entrainment*smooth(.24,1.35,u))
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
     f+=born*share+split+d*sub;c+=born*(1-share)-split+w*sub
     w-=w*sub;d-=d*sub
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
   const pair=pairAt(age,opt),dt=histDt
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
     const impact=smooth(.16,1.1,min(vi,-vr))*smooth(.014,.11,drop)
     const dry=1-smooth(.001,.015,h[R])
     const uprush=dry*smooth(.008,.075,h[L])*smooth(.28,1.8,vi)
     const amp=max(compression,.78*uprush)*smooth(.02,.52,vi)+impact*.83
     react(i,du,amp,dt,pop,dryLife,wetLife)
     source[i]=amp
     const score=amp*max(.004,drop)
     if(score>top){top=score;where=i}
    }
    let xf=GATE, yf=0, amp=0, vel=0
    if(top>.00004){
     let den=0,sum=0,S=0,H=0,U=0
     for(let i=max(a,where-6);i<=min(a+NX-1,where+6);i++){
       const L=max(a,i-3),R=min(a+NX-1,i+3)
       const drop=bed[L]+h[L]-bed[R]-h[R]
       const w=source[i]*max(.001,drop)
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
 function litres(){
   let f=0,c=0,w=0,d=0
   for(let j=0;j<NZ;j++)for(let i=j*stride+1;i<=j*stride+NX;i++){
     const depth=h[i]
     f+=depth*fine[i];c+=depth*coarse[i];w+=depth*wet[i];d+=depth*drained[i]
   }
   const scale=1000*DX*DZ
   return {fine:f*scale,coarse:c*scale,wet:w*scale,drained:d*scale}
 }
 const state=[fine,coarse,wet,drained,source,fronts]
 return {advect,inject,integrate,reset,fields,litres,fronts,fine,coarse,wet,drained,source,
         save:()=>({stocks:state.map(a=>a.slice()),entrainment:opt.entrainment,halfLife:opt.halfLife}),
         load:b=>{state.forEach((a,i)=>a.set(b.stocks[i]));opt.entrainment=b.entrainment;opt.halfLife=b.halfLife}}
}
// STING 15 • Two local breaker clocks. The incoming bore is measured on
// the simulated field. No gate distance or absolute animation time triggers it.
const EXTRA=224,PROFILE=NX+1+EXTRA
function makeRoll(w){
 const {h,bed,q,foam,stride,opt}=w,dt=2*DT
 const {max,min,abs,sqrt,floor,round}=Math
 const sat=x=>max(0,min(1,x)),sw=x=>{x=sat(x);return x*x*(3-2*x)}
 const blend=(a,b,u)=>a+(b-a)*u
 const gain=opt.conflict??1, scale=opt.shoaling??1
 const lanes=Array.from({length:NZ},()=>({x:-4.5,b:0,v:2,last:-1,t0:-1,t1:-1,
  H:0,S:0,cs:0,cm:0,drive:0,ratio:0,ret:0,qret:0,xb:0,xs:0,gap:0,run:0,crest:0,peak:0,
  bias:0,debt0:0,debt1:0,entry0:0,entry1:0,resist:0,leadLag:0,mainLag:0,contact0:-1,contact1:-1}))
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
    a.resist=a.leadLag=a.mainLag=0;a.contact0=a.contact1=-1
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
   a.ratio+=.18*(level/rest-a.ratio)
   a.ret=depth*DX;a.qret=flux/11;a.crest=jump
   // Relative discharge ahead of this lane, filtered over ~50 ms.
   // A thin film or still water carries very little opposition. Sample it
   // separately at each onset to avoid jumping phase as the return drains.
   const back=a.qret/(a.qret+hi*vi+.010)
   const opposition=sat(1.58*back)*sw(vr/.32)*sw(hr/.06)
   a.resist+=.18*(opposition-a.resist)
   // Independent release thresholds. A calm beach never arms the
   // precursor. At most one of each fold per passage through this lane.
   if(a.t0<0&&a.t1<0&&a.run>.12&&a.drive*gain>.079&&hr>.006&&E>.24&&a.ratio<1.38){
    a.t0=t;a.xs=x;a.peak=a.drive
    a.entry0=a.v;a.leadLag=opt.hold*a.resist
    a.S=min(.14,max(.057,.033+.58*a.drive+.065*min(.55,hr)))
    a.cs=sqrt(a.S/G)*(.94+.12*sat(vr));a.gap=.13;small++
   }
   if(a.t1<0&&a.run>.12&&a.ratio*scale>.86&&jump>.039&&E>.27&&bed[o]<.009){
    a.t1=t;a.xb=x
    a.entry1=a.v;a.mainLag=.68*opt.hold*a.resist
    a.H=min(.344,max(.095,1.12*jump+.035+.43*a.drive))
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
   if(tm>=0&&a.contact1<0)a.contact1=t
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
   let swell=env(tm,5.63)*sw((hi-.046)/.125)
   let smallWeight=env(ts,9.1)*rel
   if(a.t1>=0)smallWeight*=1-sw((tm-.92)/2.25)
   now[m]=x-.31*mainH;now[m+1]=mainH;now[m+2]=tm;now[m+3]=swell
   now[m+4]=x+a.gap-.24*S;now[m+5]=S;now[m+6]=ts;now[m+7]=smallWeight
  }
  if(tick===1)old.set(now)
 }
 const data=new Float32Array(NZ*8),shelter=new Float32Array(NZ)
 const table=breaker.A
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
  let mx=0,mass=0
  for(let j=0;j<NZ;j++){const m=j*8,a=data[m+3]+data[m+7];mx+=a*data[m];mass+=a}
  mx/=mass
  for(let j=0;j<NZ;j++){
   const m=j*8,base=j*NX*4,o=j*PROFILE*4
   let v0=data[m+3],v1=data[m+7]
   shelter[j]=v0*(1-sw((data[m+2]+.04)/.65))
   // Insert 224 extra cross-shore intervals near the active pair. Keep
   // the inlet and the landward end fixed during mesh redistribution.
   const mid=mx+.24
   const xL=max(GATE+.032,min(GATE+(NX-1)*DX-2.84,mid-1.42)),L=(xL-GATE)/DX
   const window=71+EXTRA
   function value(x,bedOnly=false){
    const p=min(NX-1.00001,max(0,(x-GATE)/DX)),i=floor(p),d=p-i,k=base+4*i
    return blend(water[k+1],water[k+5],d)+(bedOnly?0:blend(water[k],water[k+4],d))
   }
   for(let i=0;i<PROFILE;i++){
    const col=i<=L?i:i>=L+window?i-EXTRA:L+(i-L)*71/window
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
     const py=floorY+H*ty
     // Offset the small lip above the outgoing film. The larger one
     // replaces the steep part of the resolved face.
     xx=blend(xx,px,amount)
     yy=blend(yy,py,amount)
     const breaking=sw((p+.32)/.85)
     const white=(.14+.86*breaking)*sw((b+.88)/1.38)*(1-sw((b-1.22)/1.5))
     tint+=amount*(white-.72*(1-breaking))
    }
    out[idx]=col;out[idx+1]=xx;out[idx+2]=yy;out[idx+3]=tint
   }
  }
  return true
 }
 return {step,pack,save,load,lanes,now,old,shelter,stats:()=>({tick,small,large})}
}
// Native counterflow depth, transverse flux, tracer, local curl clocks and froth.
const w=shore({train:true,first:1.06,gap:4.9,foam:true}),roll=makeRoll(w)
const section=new Float32Array(PROFILE*NZ*4),water=new Float32Array(NX*NZ*4)
// Mobile gravel. Keep the fixed 200 Hz water stencil independent of output FPS.
// One-way coupling. A stone travels inside its original pocket between neighbours.
// Bed stress ~ rho Cd |u|^2, submerged density contrast ~1.65 for carbonate gravel.
function gravel(w){
 const N=14336, out=new Float32Array(N*8),p=new Float32Array(N*8)
 let seed=291811,rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 let surge=0,clatter=0,active=0
 for(let i=0;i<N;i++){
  const j=8*i,x=20.8*((i%448+.12+.76*rand())/448-.5)
  const u=-1.46+3.05*(Math.floor(i/448)+rand())/32+.18*Math.sin(x*1.65)+.046*Math.sin(x*4.95)
  const r=.007+.017*rand()**1.5
  p.set([x,u,.68+rand()*.58,(rand()-.5)*.65,0,0,0,0],j)
  out.set([x,0,u-.008*x*x,r,.6+.36*rand(),.42+.36*rand(),6.28*rand(),rand()],j)
 }
 function update(){
  let spent=0,pulse=0,moving=0
  const dt=DT*5,S=w.stride
  for(let j=0;j<p.length;j+=8){
   let x=p[j]+p[j+6],u=p[j+1]+p[j+4]
   const lane=20+x/.60,l=lane|0,f=lane-l,col=(u-GATE)/DX,c=col|0,sub=col-c
   const a=l*S+c+1,b=a+S
   const i=(sub>.5?1:0)+(f>.5?b:a)
   const h=w.h[i],r=out[j+3],reach=.017+1.53*r
   let vx=p[j+7],v=p[j+5],target=0,along=0
   if(h>.003){
    const inv=1/Math.max(.008,h),vel=Math.min(2.15,Math.max(-2.15,w.q[i]*inv))
    const side=Math.min(.85,Math.max(-.85,w.s[i]*inv))
    const theta=.019*(vel*vel+side*side)*Math.min(1,h/(1.48*r))/(1.65*G*2*r)
    const slip=Math.min(1,Math.max(0,(theta-.043*p[j+2])/.087))
    target=slip*(vel*.213-.013-.078*p[j+4]/reach)
    along=slip*(.126*side+p[j+3]*target)
    pulse+=Math.min(1.4,Math.abs(vel))*(vel>0?1:.27)*Math.min(1,h*24)
   }
   v+=.35*(target-v);vx+=.42*(along-vx)
   let dz=p[j+4]+v*dt,dx=p[j+6]+vx*dt
   if(Math.abs(dz)>reach){dz=Math.sign(dz)*reach;v*= -.23}
   if(Math.abs(dx)>reach*.53){dx=Math.sign(dx)*reach*.53;vx*= -.13}
   const move=dz-p[j+4],drag=dx-p[j+6]
   spent+=Math.abs(move)+Math.abs(drag)
   if(Math.abs(move)+Math.abs(drag)>.00012)moving++
   p[j+4]=dz;p[j+5]=v;p[j+6]=dx;p[j+7]=vx
   const low=w.bed[a]+sub*(w.bed[a+1]-w.bed[a]),high=w.bed[b]+sub*(w.bed[b+1]-w.bed[b])
   x+=drag;u+=move
   out[j]=x;out[j+1]=low+(high-low)*f+.125*move+r*(.18+Math.min(.15,Math.abs(v)*.8))
   out[j+2]=u-.008*x*x
   out[j+6]+=(move*.53+drag*.85)/r
  }
  surge+=.28*(-Math.expm1(-2.76*pulse/N)-surge)
  clatter+=.39*(-Math.expm1(-840*spent/N)-clatter)
  active=moving
 }
 update()
 return {out,update,read:()=>({stones:clatter,surge,active})}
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
const mobile=gravel(w),silt=makeSilt(w)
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
   if(!(w.tick%5))mobile.update()
   if(!(w.tick%10))silt.update()
 }
}
function snapshot(dst){
 w.pack(water)
 const folded=roll.pack(w.t,water,section)
 const {fine,coarse,wet,drained}=w.foam
 for(let j=0;j<=NZ;j++)for(let i=0;i<PROFILE;i++){
   let l=j%NZ,k=(l*PROFILE+i)*4,b=(j*PROFILE+i)*8
   let col=folded?section[k]:i*(NX-1)/(PROFILE-1)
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
   dst[b+4]=Math.max(0,h+Y-(h+bed));dst[b+5]=packed;dst[b+6]=Math.min(4,Math.max(-3,w.q[a]/Math.max(.006,w.h[a])));dst[b+7]=w.foam.source[a]
 }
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
  const bytes=8*4*PROFILE*(NZ+1),buf=idle.pop()||new ArrayBuffer(bytes+NX*NZ+mobile.out.byteLength+silt.out.byteLength)
 snapshot(new Float32Array(buf,0,bytes/4))
 const wet=new Uint8Array(buf,bytes,NX*NZ)
 for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++)wet[j*NX+k]=Math.round(w.wet[j*w.stride+k+1]*255)
  new Float32Array(buf,bytes+NX*NZ,mobile.out.length).set(mobile.out)
  new Uint8Array(buf,bytes+NX*NZ+mobile.out.byteLength).set(silt.out)
  self.postMessage({buffer:buf,...mobile.read(),tick:w.tick,roll:roll.stats(),mass:w.budget(),
                    inlet:w.opt.first,air:w.foam.litres()},[buf])
  running=false
 }
}
