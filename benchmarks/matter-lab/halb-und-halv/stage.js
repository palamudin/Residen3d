// Column-major stage transforms. 1 world unit is 55 mm.
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],cos=Math.cos,sin=Math.sin;
const T=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
const RX=a=>[1,0,0,0,0,cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1];
const RY=a=>[cos(a),0,-sin(a),0,0,1,0,0,sin(a),0,cos(a),0,0,0,0,1];
const RZ=a=>[cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1,0,0,0,0,1];
const S=(x,y=x,z=x)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
function mul(...mats){return mats.reduce((a,b)=>{
 const m=new Float32Array(16);
 for(let c=0;c<16;c+=4)for(let r=0;r<4;r++)m[c+r]=a[r]*b[c]+a[4+r]*b[c+1]+a[8+r]*b[c+2]+a[12+r]*b[c+3];
 return m
})}
const apply=(m,p)=>unprojectNDC(m,...p);
function sheet(mat,NX,NZ,fn){
 const v=[],i=[],w=NX+1;
 for(let k=0;k<=NZ;k++)for(let j=0;j<=NX;j++){
   const a=j+k*w;v.push(...fn(j/NX,k/NZ));
   if(k&&j)i.push(a-w-1,a-1,a-w,a-w,a-1,a)
 }
 return {mat,v:new Float32Array(v),i:new Uint32Array(i)}
}
function board(){
 const profile=[[.0001,0],[1.514,0],[1.53,-.003],[1.543,-.016],[1.546,-.032],[1.553,-.045],[1.566,-.051],[1.58,-.05],[1.593,-.041],[1.6,-.03],[1.605,-.011],[1.612,-.003],[1.623,0],[1.707,0],[1.73,-.004],[1.746,-.015],[1.756,-.03],[1.76,-.049],[1.76,-.17],[1.756,-.187],[1.748,-.199],[1.729,-.21],[1.7,-.216],[.0001,-.216]];
 return sheet('board',320,profile.length-1,(u,t)=>{
   const m=Math.round(t*(profile.length-1)),[r,y]=profile[m],a=u*TAU;
   const slope=j=>Math.atan2(profile[j][1]-profile[j+1][1],profile[j+1][0]-profile[j][0]);
   const alpha=.5*(slope(Math.max(0,m-1))+slope(Math.min(m,profile.length-2)));
   return [r*cos(a),y,r*sin(a),cos(a)*sin(alpha),cos(alpha),sin(a)*sin(alpha),r,y]
 })
}
function linen(){
 const h=(u,t)=>{
   const a=13*u+1.8*cos(t*7)+sin(u*14+t*6),b=29*u+1.4*sin(t*14+2*u);
   const edge=area(1-u,.031)*area(t,.018)*area(1-t,.02);
   const hump=.18+.07*cos(t*10+2.8)+.09*Math.sin(4*u+1.8);
   return -.206+edge*(hump+.071*sin(a)+.063*sin(b)+.026*sin(61*u+1.7*cos(t*13))+.008*sin(141*u+sin(11*t)))+.012*sin(a);
 };
 return sheet('linen',228,145,(u,t)=>{
   const x=-3.96+2.08*u+.22*sin(6*t)+.09*cos(9*t)+.1*u*cos(t*18),z=-3.1+5.7*t+.28*sin(5*u);
   const y=Math.max(-.209,h(u,t)),fx=(h(u-.001,t)-h(u+.001,t))/.00416,fz=(h(u,t-.001)-h(u,t+.001))/.0114;
   return [x,y,z,fx,1,fz,u,t]
 })
}
function littles(){
 let rand=rand32(616),s=scatter(rand);
 for(let n=0;n<38;n++){
   const a=rand()*TAU,r=.94+rand()*.565,x=cos(a)*r,z=sin(a)*r;
   let count=1+rand()**3*15;
   while(count-->0){
     let t=.0025+.017*rand()**3;
     s.dot(x+.16*(rand()-.5),t*.4,z+.15*(rand()-.5),t*1.25,t*.7,t,rand()<.07?0:5);
   }
 }
 return s.finish()
}
function fragments(result,nx,nz,d){
 const g=scatter(rand32(313)),rand=rand32(173);
 for(const bit of result.crumbs){
   let z=nx*bit.y-nz*bit.x;
   for(let j=0;j<4;j++){
     let x=d+(rand()-.5)*.85,s=bit.size*(.4+.85*rand());
     g.dot(x,s*.65,z+Math.sign(z)*rand()*.32,s*1.45,s*.75,s,5)
   }
 }
 return g.finish()
}
// Integrate resistance at each height down to the board. Stroke distance consumes work.
function cutProfile(bun,angle,d){
 const nx=cos(angle),nz=sin(angle),{W,H,vox}=bun.volume;
 const work=new Float32Array(H),cnt=new Uint16Array(H);
 let lo=H,hi=0;
 const limit=Math.ceil(Math.SQRT2*H);
 for(let index=-limit;index<=limit;index++){
   const t=index/H;
   const x=(nx*d-nz*t+1)*H,z=(nz*d+nx*t+1)*H;
   if(x<0||x>=W||z<0||z>=W)continue;
   let exposed=true;
   for(let i=H-1;i>=0;i--){
     const p=((x|0)+((z|0)+i*W)*W)*2,occ=vox[p]/255,f=vox[p+1]/255;
     if(occ>.04){
       hi=Math.max(hi,i);lo=Math.min(lo,i);
       work[i]+=occ*(1+.6*f+(exposed?6:0)+(i<3?1.8:0));cnt[i]++;
       exposed=false;
     }
   }
 }
 let sum=0,dist=[];
 for(let j=hi;j>=0;j--)sum+=work[j]+29;
 for(let j=hi,acc=0;j>=0;j--){acc+=work[j]+29;dist.push(acc/sum)}
 return {hi,lo,dist,effort:clamp(sum/2760,2.65,6.6),depth(p){
   const i=dist.findIndex(d=>d>p);
   if(i===-1)return 0;
   const start=dist[i-1]||0;
   return (hi+1-i-(p-start)/(dist[i]-start))/H;
 }}
}
