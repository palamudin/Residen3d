// Depth-averaged surface film. Hot mass, heat and two passive tracers are
// transferred pairwise, using old fields for every flux. No source textures.
function film(cfg,vol){
 const seed=cfg.seed,depth=(cfg.cut+1)*A,noise=noise3(seed);
 const [h,bed,core,skin,old,crack,glass,shift,off,wear,flux,velocity,dh,de,ds,dc,dg,dx,tmp]=Array.from({length:19},()=>F(A));
 const rand=rand32(seed+892),k=7,features=[];
 for(let j=0;j<k*k;j++)features.push([rand(),rand(),rand()]);
 let burner=cfg.heat/100,tick=0;
 for(let i=0;i<A;i++){
  const x=i%W,y=i/W|0,p=vol.phase[i+depth],z=cfg.cut+1;
  const low=noise(x,y,z,4),med=noise(x,y,z,16),grain=noise(x,y,z,64);
  h[i]=1+.12*med+.12*low+.055*grain;
  bed[i]=.38*low+.22*med+.12*grain-vol.pore[depth+i]/860;
  off[i]=phases[p][7];wear[i]=vol.stress[i+depth]/255;
  // Arrival-time gap between contracting plate fronts. Concurrent fronts
  // leave a weak seam; local mismatch and pressure control its opening.
  let a=(x+low*6.3+med*3.3+grain*1.4)*k/W;
  let b=(y+noise(x+23,y,z,8)*4.3+noise(x,y+13,z,32)*2.3+grain)*k/W;
  let d1=100,d2=100;
  for(let v=Math.floor(b)-1;v<=Math.floor(b)+1;v++)
   for(let u=Math.floor(a)-1;u<=Math.floor(a)+1;u++){
    let f=features[(u+k)%k+((v+k)%k)*k],dist=Math.hypot(a-u-f[0],b-v-f[1])+.095*f[2];
    if(dist<d1){d2=d1;d1=dist}else if(dist<d2)d2=dist;
   }
  const gap=d2-d1;
  shift[i]=sat(1-gap*5.6+.33*low+.30*med+.15*grain+.11*wear[i]);
  core[i]=burner;
  if(burner>.6){
    glass[i]=1;
    crack[i]=shift[i];
    skin[i]=burner*(.49+.051*low+.07*med+.062*grain+.40*shift[i]);
  }
 }
 // A skin that stays cold while its substrate stretches accumulates differential
 // strain. New openings release it. Damage is transported with the old skin.
 const weakness=shift.slice(),extension=F(A),speedX=F(A),speedY=F(A);
 const total=h.reduce((s,x)=>s+x,0);
 function edge(i,j,bias){
   const delta=h[i]+bed[i]-h[j]-bed[j]+bias;
   let src=delta>0?i:j,dst=delta>0?j:i;
   const mobile=flux[src],strength=lookup[5][key(skin[src])];
   let grad=Math.max(0,Math.abs(delta)-.052*strength*(1-crack[src]));
   let q=Math.min(.154*h[src],grad*.172*mobile);
   if(q<1e-9)return;
   dh[src]-=q;dh[dst]+=q;
   de[src]-=q*core[src];de[dst]+=q*core[src];
   ds[src]-=q*skin[src];ds[dst]+=q*skin[src];
   dc[src]-=q*crack[src];dc[dst]+=q*crack[src];
   dg[src]-=q*glass[src];dg[dst]+=q*glass[src];
   dx[src]-=q*shift[src];dx[dst]+=q*shift[src];
   velocity[src]+=q;velocity[dst]+=q;
   let vector=j===i+DX[i]?speedX:speedY;
   vector[i]+=delta>0?q:-q;vector[j]+=delta>0?q:-q;
 }
 function step(heat,slope,cooling){
   burner=heat/100;
   dh.fill(0);de.fill(0);ds.fill(0);dc.fill(0);dg.fill(0);dx.fill(0);velocity.fill(0);speedX.fill(0);speedY.fill(0);
   for(let i=0;i<A;i++){
     const t=key(core[i]-off[i]*.44);
     flux[i]=lookup[4][t]*(.42+.48*crack[i]+.22*lookup[3][key(skin[i])]);
     old[i]=skin[i];
   }
   for(let i=0;i<A;i++){
     edge(i,i+DX[i],slope*.0025);edge(i,i+DY[i],slope*.0086);
   }
   for(let i=0;i<A;i++){
     const prev=h[i],m=prev+dh[i];h[i]=m;
     const t=(core[i]*prev+de[i])/m,s=(skin[i]*prev+ds[i])/m;
     const c=(crack[i]*prev+dc[i])/m;
     shift[i]=sat((shift[i]*prev+dx[i])/m);
     const melt=lookup[3][key(t-off[i]*.5)];
     const heatLeak=(.0056+.068*c*c+.0035*wear[i])*(t-s);
     const loss=(.002+.041*cooling/100)*s*(.5+s*s*s)/(.8+.25*m);
     const lap=old[i+DX[i]]+old[i+MX[i]]+old[i+DY[i]]+old[i+MY[i]]-4*old[i];
     tmp[i]=t;
     skin[i]=sat(s+heatLeak-loss+.036*lap+.004*sat(t-.6)*melt);
     core[i]=sat(t+.039*(burner-t)-heatLeak*.24/Math.max(.34,m));
     const shear=sat(velocity[i]*4.3+Math.abs(dh[i])*5);
     const du=speedX[i+DX[i]]-speedX[i+MX[i]],dv=speedY[i+DY[i]]-speedY[i+MY[i]];
     const distortion=Math.min(1,Math.abs(du-dv)*7+.5*shear);
     const contraction=sat((t-s)*2.8);
     const load=sat((weakness[i]-.15)*1.21+wear[i]*.27);
     extension[i]=sat(extension[i]+.026*melt*(contraction*.64+distortion)*load-.019*extension[i]-.014*c*extension[i]);
     const opening=shift[i]*1.36+wear[i]*.21+.32*shear-.30+.34*(t-s)+.15*(m-1);
     const open=sat(Math.max(opening,extension[i]*1.45-.10));
     const healed=sat(c+(melt*open-c)*.075+.006*shear*wear[i]);
     crack[i]=healed;
     glass[i]=sat(Math.max((glass[i]*prev+dg[i])/m,melt));
   }
   for(let i=0;i<A;i++)core[i]=sat(core[i]+.034*(tmp[i+DX[i]]+tmp[i+MX[i]]+tmp[i+DY[i]]+tmp[i+MY[i]]-4*tmp[i]));
   tick++;
 }
 function paint(x,y,heat,radius=11){
  const r=Math.ceil(radius);
  for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
    const d=Math.sqrt(u*u+v*v)/radius;if(d>=1)continue;
    const j=((y+v+W)%W)*W+(x+u+W)%W,a=sat((1-d)*2);
    core[j]=mix(core[j],heat,a);skin[j]=mix(skin[j],heat,a);
    crack[j]=mix(crack[j],heat*(.35+shift[j]*.65),a);
    glass[j]=Math.max(glass[j],lookup[3][key(core[j])]);
  }
 }
 function stats(){
  let sum=0,melt=0,vel=0,heat=0;
  for(let i=0;i<A;i++){sum+=h[i];melt+=lookup[3][key(core[i]-.44*off[i])];heat+=skin[i];vel+=velocity[i]}
  return {step:tick,melt:melt/A,heat:heat/A,flow:vel/A,mass:sum,drift:(sum-total)/total};
 }
 return {h,core,skin,crack,glass,velocity,step,paint,stats};
}
// Project the thermomechanical state into the maps. Emission is kept separate
// from unlit diffuse colour; cooled melt remains as a dark, glassy scar.
function combine(s,water,face=0){
 const {n,m}=s,l=n*m;
 const out={n,m,r:B(l),g:B(l),b:B(l),rough:B(l),height:F(l),hot:B(l),heat:B(l),phase:s.phase,damage:s.damage,voids:s.voids};
 const {h,core,skin,crack,glass}=water;
 const u=W/n;
 for(let y=0,i=0;y<m;y++)for(let x=0;x<n;x++,i++){
   let X=face===2?0:(x+.5)*u-.5,Y=face===1?0:face===2?(x+.5)*u-.5:(y+.5)*u-.5;
   const d=face?(y+.5)*u:0;
   let fine=s.spark[i]/255-.5,wear=s.damage[i]/255;
   X+=fine*.7+W;Y+=fine*.43+W;
   let x0=X|0,y0=Y|0,a=X-x0,b=Y-y0;
   let j=x0%W+y0%W*W,k=j+DX[j],q=j+DY[j],r=q+DX[j];
   const wa=(1-a)*(1-b),wb=a*(1-b),wc=(1-a)*b,wd=a*b;
   const t=core[j]*wa+core[k]*wb+core[q]*wc+core[r]*wd;
   const g=glass[j]*wa+glass[k]*wb+glass[q]*wc+glass[r]*wd;
   let sk=skin[j]*wa+skin[k]*wb+skin[q]*wc+skin[r]*wd;
   let c=crack[j]*wa+crack[k]*wb+crack[q]*wc+crack[r]*wd;
   let height=h[j]*wa+h[k]*wb+h[q]*wc+h[r]*wd;
   if(face){
    const mid=sat(d*.13),weak=sat((s.height[i]+.13)*.63+wear*.33+fine*.16);
    sk=mix(sk,t*(.50+weak*.16),mid);
    c=mix(c,sat(c*.72+weak*.49-.24+fine*.19),mid);
   }
   c=sat(c+(wear*.126+fine*.245)*(c+.16)*g);
   const gap=sat((c-.36)*1.48);
   const temp=mix(sk,t,gap)+(.05*fine+.012*wear)*g;
   const bright=sat((temp-.535)*2.21);
   const soft=lookup[3][key(temp)];
   const vitrified=g*(face?1-.2*sat(d*.21):1);
   const col=(.94+fine*.67+wear*.17);
   out.r[i]=mix(s.r[i],44*col,vitrified);out.g[i]=mix(s.g[i],42*col,vitrified);out.b[i]=mix(s.b[i],43*col,vitrified);
   out.height[i]=mix(s.height[i],s.height[i]*(.72-.55*soft)+(height-1)*1.82+.55*(1-c)-.52*gap,vitrified);
   out.rough[i]=mix(s.rough[i],(145-107*soft+53*fine),vitrified);
   out.hot[i]=bright*255;out.heat[i]=sat(temp)*255;
 }
 return out;
}
