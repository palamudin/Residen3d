// Repeatable 3-D detail. The same coordinate always returns the same feature,
// including on either side of the seam and where a cut intersects the top face.
function noise3(seed){
 const a=F(128*128*128),r=rand32(seed+539);
 for(let i=0;i<a.length;i++)a[i]=r()*2-1;
 return function sample(u,v,w,f){
  u=u*f/160+512;v=v*f/160+512;w=w*f/160+512;
  let x=u|0,y=v|0,z=w|0;
  let b=u-x,c=v-y,d=w-z;
  b=b*b*(3-2*b);c=c*c*(3-2*c);d=d*d*(3-2*d);
  const mask=Math.min(127,f-1);let X=x&mask,Y=(y&mask)<<7,Z=(z&mask)<<14;
  let X1=x+1&mask,Y1=(y+1&mask)<<7,Z1=(z+1&mask)<<14;
  return mix(mix(mix(a[X|Y|Z],a[X1|Y|Z],b),mix(a[X|Y1|Z],a[X1|Y1|Z],b),c),mix(mix(a[X|Y|Z1],a[X1|Y|Z1],b),mix(a[X|Y1|Z1],a[X1|Y1|Z1],b),c),d)
 }
}
function baseMap(n,m=n){
 const l=n*m;
 return {n,m,r:B(l),g:B(l),b:B(l),rough:B(l),height:F(l),damage:B(l),phase:B(l),voids:B(l),spark:B(l)}
}
function section(vol,cfg,n,face,noise){
 const {id,phase,tone,stress,pore,orientation}=vol;
 const {mat,seed,cut}=cfg,mafic=mat===1||mat===3;
 const m=face===0?n:n*TH/W,out=baseMap(n,m),grid=I(8),wt=F(8),u=W/n;
 const xy=I(6);
 const k0=cfg.cut+1;
 for(let b=0,k=0;b<m;b++)for(let a=0;a<n;a++,k++){
  let x=face===2?0:(a+.5)*u,y=face===1?0:face===2?(a+.5)*u:(b+.5)*u,z=k0+(face?(b+.5)*u:0);
  // Domain distortion and microtopography below the lattice pitch use periodic
  // noise. Phase labels, local damage and pores are sampled from the simulation.
  const macro=noise(x,y,z,4),mid=noise(x,y,z,16),sm=noise(x,y,z,64);
  const fine=noise(x,y,z,256),dust=noise(x,y,z,512),grit=noise(x,y,z,1024);
  const a0=macro*2.9+mid*1.4+sm*.57+fine*.18+dust*.08;
  const b0=noise(y,z+21,x,8)*2.1+noise(x+35,y,z,32)*.91+noise(y,z,x,128)*.39+grit*.09;
  let X=x+a0*.66+W,Y=y+b0*.83+W,U=clamp(z+.62*sm+.25*fine+.14*dust+.065*grit,.001,Z-1.001);
  let l=X|0,h=Y|0,c=U|0,fx=X-l,fy=Y-h,fz=U-c;
  l%=W;h%=W;const i=h*W+l;
  grid[0]=c*A+i;grid[1]=grid[0]+DX[i];grid[2]=grid[0]+DY[i];grid[3]=grid[2]+DX[i];
  wt[0]=(1-fx)*(1-fy);wt[1]=fx*(1-fy);wt[2]=(1-fx)*fy;wt[3]=fx*fy;
  for(let d=0;d<4;d++){grid[d+4]=grid[d]+A;wt[d+4]=wt[d]*fz;wt[d]*=1-fz}
  let hole=0,dmg=0,where=0,max=0;
  for(let d=0;d<8;d++){
    let j=grid[d],w=wt[d];hole+=pore[j]*w;dmg+=stress[j]*w;
    if(w>max){max=w;where=j}
  }
  let g=id[where],vote=0;
  for(let d=0;d<8;d++)if(id[grid[d]]===g)vote+=wt[d];
  if(vote<.5)for(let d=0;d<8;d++){
    let candidate=id[grid[d]];if(candidate===g||wt[d]<.0625)continue;
    let s=0;for(let j=0;j<8;j++)if(id[grid[j]]===candidate)s+=wt[j];
    if(s>vote){g=candidate;vote=s;where=grid[d]}
  }
  const p=phase[where],material=phases[p],t=tone[g]/255-.5;
  let edge=sat((1-vote)*2.1);
  const holes=sat(hole/255*1.25-.071+hole/255*(dust*.18+fine*.19));
  const breakage=sat(dmg/255*(.44+edge*.93));
  let fract=sat((breakage+.24*edge+fine*.115+dust*.09-.47)*2.8);
  let chip=1-material[4],coarse=.46*macro+.37*mid+.25*sm;
  // Directional cleavage planes. Integer cycles across the tile, random grain phase.
  const plane=((orientation[g]===0?x:orientation[g]===1?y:z)*.6+(x+y+z)*.1625+fine*.10+t*2);
  const band=(plane-Math.floor(plane)-.5)*(p===3?.8:p===2?.26:.07);
  const mottle=coarse*.45+.38*fine+.32*dust+.25*grit;
  let exposure=1+t*.51+mottle*.31-.21*edge-.28*breakage+band*.23;
  exposure*=1-.55*holes-.26*fract;
  let R=material[1],G=material[2],D=material[3];
  if(mafic){
   if(p===2){R=83;G=88;D=89}
   else if(p===4){R=50;G=55;D=58}
   else if(p===5){R=70;G=61;D=60}
   else if(p===3){R=33;G=34;D=38}
  }else if(mat===2){
   if(p===2){R=222;G=143;D=105}
   if(p===1){R=239;G=210;D=167}
   if(p===5){R=162;G=70;D=38}
  }else if(p===2){
   G+=11-sat(t*1.53+mid*.54)*31;D+=24-sat(t*1.9+mid*.56)*43;
  }else if(p===1){R-=3;D+=4}
  out.r[k]=clamp(exposure*R,0,255);out.g[k]=clamp(exposure*G,0,255);out.b[k]=clamp(exposure*D,0,255);
  const rough=sat(material[5]+.065+breakage*.24+holes*.32+fract*.17+.17*mottle+.15*t);
  out.rough[k]=255*rough;
  let high=(fine*.16+dust*.105+grit*.059+band*.22)*(rough+.11);
  out.height[k]=(macro*1.11+mid*.64+sm*.31)*(.57+rough*.63)+high+.34*t+.63*(material[4]-.67)-.14*edge-.25*breakage-fract*.41-holes*(1.04+.49*sm);
  out.damage[k]=breakage*255;out.phase[k]=p;out.voids[k]=holes*255;
  out.spark[k]=255*sat(.52+high*2.7+coarse*.52+t*.4)
 }
 return out;
}
function fields(vol,cfg,n,withSides=true,progress=()=>{}){
 const noise=noise3(cfg.seed);
 const faces=[];
 for(let face=0;face<(withSides?3:1);face++){
   progress(face===0?'Resolving mineral surfaces':'Cutting the side faces',.04+face*.35);
   faces.push(section(vol,cfg,n,face,noise));
 }
 return faces;
}
