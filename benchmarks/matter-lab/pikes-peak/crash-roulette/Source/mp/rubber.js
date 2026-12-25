 // Bank zero is dry asphalt transfer. Signed film and loose gravel retain
 // their original banks. A rubber trace never displaces a contact point.
 function rubber(c,w,p,a,b,u,v,ds,theta){
  if(p?.type==='rim'||!(w.load>25)||!Number.isFinite(a+b+u+v+theta))return;
  const power=w.watts||0,scrub=w.scrub||0;
  if(power<620||scrub<.42)return;
  const hot=smooth(620,13900,power);
  const drag=smooth(.42,5.5,scrub);
  const lock=smooth(.047,.197,Math.abs(w.kappa||0));
  const side=smooth(1.1,5.3,Math.abs(w.sideSpeed||0));
  const shear=lim(Math.max(w.slip||0,lock,side));
  const tarmac=(1-smooth(3.88,4.56,Math.abs(a+.5*u)))*(1-.86*lim(w.grit||0));
  const load=lim(Math.sqrt(w.load/3220),0,1.31);
  const stress=load*tarmac*(.55*hot+.68*drag+.30*shear)*smooth(.018,.19,hot+drag);
  if(!(stress>.016))return;
  const cf=Math.cos(theta),sf=Math.sin(theta),tx=ds>1e-5?u/ds:sf,tz=ds>1e-5?v/ds:cf;
  const across=tx*cf-tz*sf,along=tx*sf+tz*cf;
  const span=trailSpan(p),r=(.5*(c.kit?.width||.22)+.006)*span;
  const half=(.092+.041*load)*Math.sqrt(span);
  const width=Math.hypot(r*along,half*across);
  // A locked wheel moves through the whole segment. A stationary spinning
  // wheel heats just the contact patch. Limit accumulation per solver tick.
  const roll=Math.max(ds,.019*drag+.008*hot);
  const inv=1/half,bank=banks[0],rev=++revision;
  const last=Math.min(248,20*(a+Math.max(0,u)+.235)+128);
  const first=Math.max(8,Math.ceil(20*(a+Math.min(0,u)-.235)+128));
  for(let j=Math.ceil(12*(b+Math.min(0,v)-.235));j<=12*(b+Math.max(0,v)+.235);j++){
   let page=bank.get(j>>5);
   const z=j/12-b;
   for(let i=first;i<=last;i++){
    const x=(i-128)*.05-a,t=(x*tz-z*tx)/width;
    if(Math.abs(t)>=1.10)continue;
    const l=x*tx+z*tz+.5*(roll-ds);
    if(l< -half||l>roll+half)continue;
    const pass=wheelCDF(l*inv)-wheelCDF((l-roll)*inv);
    const patch=(1-smooth(.67,1.10,Math.abs(t)))*(1+.21*t*lim((w.sideSpeed||0)/4,-1,1));
    const film=stress*pass*patch*(.75+.45*hash01(i,j));
    if(film<.0039)continue;
    const k=((j&31)<<8)+i,old=page?page.bytes[k]:128;
    const next=old+Math.round((255-old)*(-Math.expm1(-film)));
    if(next===old)continue;
    if(!page){page={bytes:neutral.slice(),bank,key:j>>5};bank.set(page.key,page)}
    page.bytes[k]=next;page.rev=rev
   }
  }
 }
