// Volume coordinates are (X, Z, Y). The cut plane and scales read the same field.
// Grow gas from jittered sites, as in Matter Lab's makeCells. For unequal bubbles
// a quadratic growth front replaces the point bisector. Two front arrivals per
// voxel suffice to preserve the shared membrane. Warp the whole field afterwards
// to let the walls bend together. Lengths below are measured in 0.43 mm texels.
// Parameters are visual model coefficients, not measured food properties.
function buildCrumb({kind,seed,N,top,bottom,filling,grams}){
 const W=256,H=W>>1,S=W*W,V=S*H,L=N-1;
 if(!(grams>0&&top.length===N*N&&N>=2&&bottom.length===N*N&&filling.length===N*N&&kind>=0&&kind<=7))
   throw Error('Invalid pastry volume');
 const rand=rand32(seed+0x3ae1c44d+kind*42589),spice=kind===0||kind===2||kind===3;
 const pastry=kind===1||kind===2||kind===6||kind===7;
 const pool=kind===1||kind===4;
 const ceil=new Float32Array(S),floor=new Float32Array(S),ingredient=new Float32Array(S),raw=new Float32Array(S);
 const mass=new Float64Array(N*N),vox=new Uint8Array(2*V),fronts=new Uint16Array(V);
 const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 function sample(a,x,z){
   x=clamp(x,0,L-.0001);z=clamp(z,0,L-.0001);
   let i=(z|0)*N+(x|0); x-=x|0;z-=z|0;
   return mix(mix(a[i],a[i+1],x),mix(a[i+N],a[i+N+1],x),z)
 }
 let maxY=0;
 for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
   const u=(x+.5)*L/W,v=(z+.5)*L/W;
   ceil[k]=H*sat(sample(top,u,v));floor[k]=H*sat(sample(bottom,u,v));
   raw[k]=sat(sample(filling,u,v));maxY=Math.max(maxY,ceil[k]);
 }
 // Pool boundaries are rounded. Fine glaze highlights cannot drill holes through
 // the cooked custard and raspberry gel. Spice seams need a sharper footprint.
 for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
   let r=pool?4:1;
   if(x<r||z<r||x>=W-r||z>=W-r)ingredient[k]=raw[k];
   else ingredient[k]=(.25*raw[k]+.125*(raw[k-r]+raw[k+r]+raw[k-W*r]+raw[k+W*r])+
        .0625*(raw[k-r-W*r]+raw[k+r-W*r]+raw[k-r+W*r]+raw[k+r+W*r]));
 }
 // The colour of a spiral spreads farther across the top than its seam
 // extends into the dough. Trace the middle of each wavy band by the local
 // curvature of its signed distance field, even where the colour saturates.
 const ribbon=spice?new Float32Array(S):ingredient;
 if(spice){
   const eq=kind===3?.29:.41;
   const dist=new Float32Array(S);
   for(let k=0;k<S;k++){
     const a=ingredient[k];
     dist[k]=(a-eq)*4.5;
     if(Math.abs(a-eq)>.095)dist[k]=a>eq?100:-100;
   }
   const near=(p,sign)=>sign*dist[p]>=0?sign*dist[p]:-.45;
   for(const step of [1,-1]){
     const stride=W*step;
     for(let i=step>0?W+1:S-W-2;i>=W+1&&i<S-W-1;i+=step){
       const sign=dist[i]<0?-1:1;
       dist[i]=sign*Math.min(sign*dist[i],1+near(i-step,sign),1+near(i-stride,sign),
             1.414+near(i-stride-step,sign),1.414+near(i-stride+step,sign));
     }
   }
   const r=4;
   for(let z=r;z<W-r;z++)for(let x=r,k=z*W+x;x<W-r;x++,k++){
     const f=ingredient[k];
     if(f<.12)continue;
     const a=dist[k]*2;
     const axial=a-Math.min(dist[k-r]+dist[k+r],dist[k-W*r]+dist[k+W*r]);
     const diag=a-Math.min(dist[k-3*W-3]+dist[k+3*W+3],dist[k-3*W+3]+dist[k+3*W-3]);
     const ridge=Math.max(axial/(2*r),diag*.11785);
     ribbon[k]=sat((.1+1.03*ridge)*smooth((f-.12)*1.85));
   }
 }
 // Seed spacing in three directions, normalized growth radius and skew. Length
 // variation comes from both unequal radii and where the next bubble stops it.
 const morphology=[
  [5.0,6.5,5.2,.49,.35], [9.7,4.9,9.5,.599,.37],
  [8.9,6.6,9.1,.64,.26], [5.7,5.5,5.8,.5,.33],
  [5.1,6.6,5.3,.50,.29], [4.1,4.7,4.2,.42,.25],
  [15.5,6.8,13.8,.73,.23], [18.7,14.9,13.5,.95,.52]
 ][kind];
 let gasCells=0;
 function seedCells(sx,sy,sz,growth,skew,secondary){
   for(let j=0;j<maxY;j+=sy)for(let k=0;k<W;k+=sz)for(let i=0;i<W;i+=sx){
     const x=i+sx*(.5+.96*(rand()-.5)),y=j+sy*(.5+.96*(rand()-.5)),z=k+sz*(.5+.96*(rand()-.5));
     if(x>=W||z>=W||y>=H)continue;
     const column=(z|0)*W+(x|0);
     if(y<floor[column]-sy*.28||y>ceil[column]+sy*.28||ceil[column]<=floor[column])continue;
     if(secondary && (fronts[column+S*(y|0)]>>>8)>22)continue;
     const a=growth*(.57+.79*rand()+.31*rand()**5);
     const rx=sx*a*(.68+.61*rand()),ry=sy*a*(.68+.64*rand()),rz=sz*a*(.7+.55*rand());
     const cx=(rand()-.5)*skew*2,cz=(rand()-.5)*skew*2;
     const step=Math.min(194,8*Math.cbrt(rx*ry*rz));
     const ax=step/(rx*rx),ay=step/(ry*ry),az=step/(rz*rz);
     const extra=pastry&&!secondary?12:0;
     const spreadY=ry*Math.sqrt(1+extra/step);
     const t0=Math.max(0,Math.ceil(y-spreadY-.5)),t1=Math.min(H-1,Math.floor(y+spreadY-.5));
     gasCells++;
     for(let t=t0;t<=t1;t++){
       const dy=t+.5-y,w=step-ay*dy*dy;
       const xx=x+cx*dy,zz=z+cz*dy;
       const spreadZ=Math.sqrt((w+extra)/az);
       const z0=Math.max(0,Math.ceil(zz-spreadZ-.5)),z1=Math.min(W-1,Math.floor(zz+spreadZ-.5));
       for(let b=z0;b<=z1;b++){
         const dz=b+.5-zz,mid=w-az*dz*dz;
         const spreadX=Math.sqrt((mid+extra)/ax);
         const x0=Math.max(0,Math.ceil(xx-spreadX-.5)),x1=Math.min(W-1,Math.floor(xx+spreadX-.5));
         let addr=t*S+b*W+x0;
         for(let u=x0;u<=x1;u++,addr++){
           const dx=u+.5-xx,p=(24.5+mid-ax*dx*dx)|0;
           const q=fronts[addr],best=q>>>8;
           if(p>best)fronts[addr]=(p<<8)|best;
           else if(p>(q&255))fronts[addr]=(best<<8)|p;
         }
       }
     }
   }
 }
 seedCells(...morphology,false);
 seedCells(pastry?4.7:2.9,pastry?3.35:3.25,pastry?4.9:3.05,pastry?.51:.45,.29,true);

 // Tangential distortions are coherent over a group of cells. A second shorter
 // wavelength produces the torn pocket edges visible at grazing incidence.
 const wave=new Float32Array(1024),swirl=new Float32Array(S),lean=new Float32Array(S);
 for(let i=0;i<1024;i++)wave[i]=Math.sin(i*Math.PI/512);
 const phase=(rand()*1024)|0;
 for(let z=0,j=0;z<W;z++)for(let x=0;x<W;x++,j++){
   swirl[j]=wave[(x*5-z*9+phase)&1023]+.5*wave[(x*24+z*22)&1023];
   lean[j]=wave[(x*12+z*9+phase)&1023]+.42*wave[(x*26-z*15)&1023];
 }
 const thickness=[.24,.43,.37,.23,.255,.21,.42,.5][kind];
 const density=[1.34,1.97,1.59,1.26,1.58,1.4,1.63,1][kind];
 const envelope=[3,2.3,2.5,3.1,3,3.5,2.3,2.4][kind];
 // Resolve pressure against the shared wall before trilinear deformation.
 const response=new Float32Array(65536);
 for(let p=0;p<65536;p++){
   const first=p>>>8,second=p&255;
   response[p]=clamp(Math.min((first-24)/16,(first-second)*.0285-thickness),-1.05,1.05);
 }
 // Fit an ellipse through each cross-section of the crescent, retaining
 // its swept spine when it turns on the board. The eigenvector of largest
 // planar variance gives the long axis. A uniform ellipse has sigma = r/2.
 const rolled=kind===7;
 let axisX=0,axisZ=0;
 const section=rolled?new Float32Array(S*6):null;
 if(rolled){
   let weight=0,xm=0,zm=0,xx=0,zz=0,xz=0;
   for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
     const m=Math.max(0,ceil[k]-floor[k]);
     weight+=m;xm+=m*x;zm+=m*z;xx+=m*x*x;zz+=m*z*z;xz+=m*x*z;
   }
   const theta=.5*Math.atan2(2*(xz*weight-xm*zm),(xx-zz)*weight-xm*xm+zm*zm);
   const ax=Math.cos(theta),az=Math.sin(theta);
   axisX=ax;axisZ=az;
   const bins=new Float64Array(W*2*5),shape=bins.slice();
   const at=(x,z)=>5*Math.round(W+(x-W/2)*ax+(z-W/2)*az);
   for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
     const m=ceil[k]-floor[k];if(m<=0)continue;
     const i=at(x,z),r=x*az-z*ax,y=(floor[k]+ceil[k])*.5;
     bins[i]+=m;bins[i+1]+=m*r;bins[i+2]+=m*r*r;
     bins[i+3]+=m*y;bins[i+4]+=m*(y*y+m*m/12);
   }
   for(let i=5*11;i<bins.length-5*11;i+=5){
     for(let h=-10;h<=10;h++)for(let p=0;p<5;p++)shape[i+p]+=bins[i+5*h+p]*(11-Math.abs(h));
     const a=shape[i];if(!a)continue;
     const r=shape[i+1]/=a,y=shape[i+3]/=a;
     shape[i+2]=2*Math.sqrt(Math.max(9,shape[i+2]/a-r*r));
     shape[i+4]=2*Math.sqrt(Math.max(9,shape[i+4]/a-y*y));
   }
   for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
     if(ceil[k]<=floor[k])continue;
     const i=at(x,z);
     const u=(x*az-z*ax-shape[i+1])/shape[i+2];
     section[6*k]=u;
     section[6*k+1]=shape[i+3];
     section[6*k+2]=1/shape[i+4];
     section[6*k+3]=shape[i+4];
     const edge=x<2||x>=W-2||z<2||z>=W-2;
     section[6*k+4]=edge?0:Math.min(ceil[k],ceil[k-W*2],ceil[k+W*2],ceil[k-2],ceil[k+2]);
     section[6*k+5]=edge?H:Math.max(floor[k],floor[k-W*2],floor[k+W*2],floor[k-2],floor[k+2]);
   }
 }
 const layerScale=.34;
 const layerPeriod=kind===6?6.5:kind===1?5.4:8.7;
 let volume=0,solid=0,total=0,components=0,solidCount=0;
 // Z strips keep adjacent cells in cache during rasterization. Only traverse
 // occupied vertical ranges, with one reduction per surface column.
 const columnMass=new Float64Array(S);
 const depthField=new Float32Array(S);
 const seamField=new Float32Array(S);
 const laminaField=new Float32Array(S);
 const rowStart=new Int16Array(W),rowEnd=new Int16Array(W);rowStart.fill(H);
 for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
   const lo=floor[k],hi=ceil[k],span=hi-lo;
   if(span<=0)continue;
   const first=Math.ceil(lo-.5),last=Math.min(H-1,Math.floor(hi-.5));
   if(first>last)continue;
   const ripple=swirl[k],f=ingredient[k];
   const depth=(kind===1?.35:.44)*smooth((f-.055)*1.11);

   const seamTwist=(kind===3?12:kind===2?12:11)*(1+.19*ripple);
   const laminaShift=kind===2?.13*span:.045*span;
   rowStart[z]=Math.min(rowStart[z],first);rowEnd[z]=Math.max(rowEnd[z],last);
   depthField[k]=depth;seamField[k]=seamTwist;laminaField[k]=laminaShift;
 }
 for(let z=0;z<W;z++)for(let y=rowStart[z];y<=rowEnd[z];y++){
   const warp=wave[(y*17+z*10+phase)&1023],seamDZ=(z-127.5)/94;
   for(let x=0,k=z*W,at=k+S*y;x<W;x++,k++,at++){
     const lo=floor[k],hi=ceil[k];if(y+.5<lo||y+.5>hi||hi<=lo)continue;
     const span=hi-lo,depth=depthField[k],seamTwist=seamField[k],laminaShift=laminaField[k];
     const ripple=swirl[k],curve=lean[k],f=ingredient[k],seamDX=(x-127.5)/94;
     const relative=y+.5-lo,below=hi-y-.5,t=relative/span;
     const c=Math.min(relative,below);
     const turn=wave[(y*10-x*11)&1023];
     const a=(z*41+y*48+x*14+phase)&1023,b=(x*47+y*20-z*21)&1023;
     const offX=warp*(pastry?2.8:1.1)+.48*wave[a];
     const offZ=turn*(pastry?2.8:1.1)+.54*wave[b];
     const offY=ripple*(pastry?2.3:1.45)+curve*.51+.57*wave[(b+y*23)&1023]+turn*.44;
     // A triangular roll winds around the cross-section. Bend the rising
     // cells tangentially and leave thin films of pastry between wraps.
     let sr=0,sv=0,radius=0,winding=0;
     if(rolled){
       const u=section[6*k]+(offZ*.26)*section[6*k+2];
       const v=(y+.5-section[6*k+1]+offY*.42)*section[6*k+2];
       radius=Math.sqrt(u*u+v*v);
       const turns=section[6*k+3]/10.7;
       winding=radius*turns+.089*warp+.042*wave[a]+.062*ripple+Math.atan2(u,v)*.15915;
       const sweep=wave[(radius*1490+warp*173)&1023]*8.15;
       const roll=-1.15*wave[(winding*1024)&1023];
       sr=sweep*v+roll*u;sv=-sweep*u+roll*v;
     }
     const px=clamp(x+offX+sr*axisZ,0,W-1.001),pz=clamp(z+offZ-sr*axisX,0,W-1.001),py=clamp(y+offY+sv,0,H-1.001);
     const addr=(px|0)+(pz|0)*W+(py|0)*S,fx=px-(px|0),fy=py-(py|0),fz=pz-(pz|0);
     const a00=mix(response[fronts[addr]],response[fronts[addr+1]],fx);
     const a01=mix(response[fronts[addr+W]],response[fronts[addr+W+1]],fx);
     const a10=mix(response[fronts[addr+S]],response[fronts[addr+S+1]],fx);
     const a11=mix(response[fronts[addr+W+S]],response[fronts[addr+W+S+1]],fx);
     const sd=mix(mix(a00,a01,fz),mix(a10,a11,fz),fy);
     let food=1-smooth(.5+sd*1.8);
     if(!pastry)food+=.32*(1-food)*smooth((ripple*.72+.38*turn+.28*warp)*.83);
     if(rolled){
       const film=Math.abs(winding-Math.floor(winding+.5));
       const compression=smooth((radius-.31)*1.52);
       const intact=smooth(.8+.43*wave[(x*14+y*19+4*z)&1023]+.17*ripple);
       const band=smooth((.141-film)*12.8)*(.33+.67*intact);
       const side=Math.min(section[6*k+4]-y-.5,y+.5-section[6*k+5]);
       const skin=smooth((.84-side)*.83);
       const tear=smooth((wave[(x*10+z*14+y*6+phase)&1023]-.23)*2.1)*smooth((film-.115)*8.4);
       food=Math.max(skin,Math.max(food*(.824+.1*compression)*(1-.59*tear),band));
     }else if(pastry){
       // Stretch the butter folds with the rise. Some internal films tear
       // open; the skin retains a finer stack of compressed laminations.
       const ht=relative+offY*.82+laminaShift*(1-t*.56)+.7*warp;
       const lam=ht/layerPeriod;
       const profile=Math.abs(lam-Math.floor(lam+.5))*layerPeriod;
       const film=smooth((.92-profile)*1.6)*smooth(.52+.46*wave[(7*x+13*z+9*y)&1023]+.23*ripple);
       food=Math.max(food,film);
       const brittle=smooth((5.8-c)*.4);
       const split=wave[((c*346+turn*29+14*ripple)|0)&1023];
       food*=1-brittle*layerScale*smooth((split-.14)*1.3);
     }
     const crust=smooth((envelope-c)*.7);
     food=mix(food,1,crust);
     let fillingFraction=0;
     if(pool){
       const lens=kind===4?Math.max(.12,1.13-3.32*((x-128)**2+(z-126)**2)/(128*128)):1;
       const gel=depth*span*lens+1.13*warp+.96*ripple+.52*wave[a];
       fillingFraction=smooth((gel-below+.42)*1.35)*smooth((f-.045)*9);
       if(kind===1){
          // A lower, flatter remonce band remains under the fruit.
          const backing=smooth((.56-Math.hypot((x-128)/128,(z-128)/128))*6);
          const almond=smooth((3.1-Math.abs(y-15-1.7*warp-.97*ripple))*.78)*backing;
          fillingFraction=Math.max(almond,fillingFraction*smooth((y-20)*.34));
       }
     }else if(spice){
       const roll=seamTwist*(1-t)*(wave[((t*672+phase*.35)|0)&1023]+.36*curve)+1.6*(1-t)*wave[a]+.94*warp*(1-t);
       const corner=(1-t)*.65;
       // The bottom of a rolled strip is pressed sideways against the tray.
       // A local curl folds part of the ribbon back around a pocket of dough.
       const toe=kind===0?Math.exp(-((t-.1)**2)*27)*wave[(x*5+z*8+phase)&1023]:0;
       const curl=kind===0?wave[(x*10+z*7+85)&1023]*wave[(t*920+wave[(z*12)&1023]*87)&1023]*5.3*(1-t):0;
       const along=roll+curl+toe*6.2;
       const dx=kind===0?along*seamDX+corner*offX+4.6*curve*(1-t):roll+corner*offX;
       const dz=kind===0?along*seamDZ+corner*offZ+3.8*ripple*(1-t):roll*.48+corner*offZ;
       const gx=clamp(x+dx,0,W-1.001),gz=clamp(z+dz,0,W-1.001),j=(gx|0)+(gz|0)*W;
       const a0=gx-(gx|0),b0=gz-(gz|0);
       const spiceMix=mix(mix(ribbon[j],ribbon[j+1],a0),mix(ribbon[j+W],ribbon[j+W+1],a0),b0);
       const fillingCap=smooth(1-below*.23)*smooth((f-.28)*1.54);
       const thin=.245+.105*turn+.128*wave[(x*9+y*14+z*7)&1023]+.06*warp;
       fillingFraction=Math.max(fillingCap,smooth((spiceMix-thin)*1.73)*(.76+.12*wave[a]+.13*turn))*smooth(relative*(.215+.12*curve));
       if(kind===3)fillingFraction*=.82;
       else if(kind===2)fillingFraction*=.86;
     }else if(kind===6){
       const almond=.285+.039*warp+.046*ripple;
       fillingFraction=smooth((.055+.022*f-Math.abs(t-almond))*span*.78)*smooth((span-10)*.065);
     }else if(kind===5)fillingFraction=smooth((f-.3)*1.6)*smooth(1.6-below);
     fillingFraction=sat(fillingFraction);
     food=mix(food,1,fillingFraction);
     const occ=Math.round(sat(food)*255),mixing=Math.round(255*fillingFraction);
     vox[2*at]=occ;vox[2*at+1]=mixing;
     const packed=occ/255,g=packed*(mixing/255);
     solid+=packed;components+=g*density;volume++;solidCount+=+(occ>127);
     columnMass[k]+=packed+g*(density-1);
   }
 }
 for(let z=0,k=0;z<W;z++)for(let x=0;x<W;x++,k++){
   const m=columnMass[k];
   if(m===0)continue;
   // Conservative deposition into the source grid with no mass outside its hull.
   const u=(x+.5)*L/W,v=(z+.5)*L/W,i=(u|0)+(v|0)*N,p=u-(u|0),q=v-(v|0);
   const A=top[i]>bottom[i]?(1-p)*(1-q):0,B=top[i+1]>bottom[i+1]?p*(1-q):0;
   const C=top[i+N]>bottom[i+N]?(1-p)*q:0,D=top[i+N+1]>bottom[i+N+1]?p*q:0;
   const share=m/(A+B+C+D||1);
   mass[i]+=A*share;mass[i+1]+=B*share;mass[i+N]+=C*share;mass[i+N+1]+=D*share;
   total+=m;
 }
 if(!(total>0))throw Error('No occupied voxels');
 const scale=grams/total;
 for(let k=0;k<mass.length;k++)mass[k]*=scale;
 const stats={voxels:V,material:solidCount,enclosed:volume,porosity:1-solid/volume,gasCells,
   fillingGrams:components*scale,solidVolume:solid,fillDensity:density};
 return {W,H,vox,mass,stats};
}
