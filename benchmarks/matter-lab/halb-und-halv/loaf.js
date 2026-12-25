// Local coordinates on the work surface extend from -1 to +1 in both directions.
// N samples include the boundary. Thickness is in the same units as the planar mesh.
const N=257, L=N-1, TAU=Math.PI*2;
const recipes=[
 ['Kanelbulle','Sweden','Cinnamon & pearl sugar',94,  0.57,2],
 ['Spandauer','Denmark','Raspberry & icing',116,     0.44,3],
 ['Franzbrötchen','Germany','Butter & cinnamon',108,  0.57,2],
 ['Kardemummabulle','Sweden','Cardamom & sugar',88,   0.65,0],
 ['Skolebrød','Norway','Custard & coconut',132,     0.55,0],
 ['Laugenbrezel','Germany','Lye crust & sea salt',92,0.35,0],
 ['Tebirkes','Denmark','Almond & poppy seed',104,   0.59,3],
 ['Buttercroissant','Germany','Laminated butter dough',78,0.6,1]
];
const list=[0,2,1,5,4,3,6,7];
const surface=(w,h=w)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a};
const area=(a,b)=>{const t=sat(a/b);return t*t*(3-2*t)};
function textureFor(kind,seed,variant){
 const image=imgs[kind===0?'hero':kind<4?'sugar':'butter'],S=image.width/(kind?2:1), M=kind?960:1254;
 const tex=surface(M),ctx=tex.getContext('2d',{willReadFrequently:true}),x0=kind%2*S,y0=(kind>>1)%2*S;
 const rand=rand32(seed+47),angle=variant?(rand()-.5)*1.45:0;
 // Random orientation on later batches. Rotate at source resolution, before remeshing.
 ctx.translate(M/2,M/2);ctx.rotate(angle);
 const scale=[.966,.888,.956,.96,.964,.96,.946,.948][kind]/(variant?[1.035,1.235,1.115,1.05,1.035,1.065,1.08,1.125][kind]:1);
 const w=M*scale;
 ctx.drawImage(image,x0,y0,S,S,-w/2,-w/2,w,w);
 const data=ctx.getImageData(0,0,M,M),p=data.data;
 // Decode the blue-green packing matte. Chroma at the boundary is excluded from the mip chain.
 for(let i=0;i<p.length;i+=4){
    const chroma=Math.min(p[i+1]-p[i],p[i+2]-p[i]);
    if(chroma>45||p[i+2]-p[i]>60||!p[i+3]){p[i]=p[i+1]=p[i+2]=p[i+3]=0;continue}
    if(chroma>0){p[i+1]-=chroma;p[i+2]-=chroma;}
 }
 // Keep the central connected pastry. A small sliver of a neighbouring
 // quadrant can cross the packing seam, especially on the croissant.
 const stack=new Int32Array(M*M),seen=new Uint8Array(M*M);
 let best=0,root=-1;
 function flood(i,tag){
   stack[0]=i;seen[i]=tag;
   let n=1;
   function neighbour(j){
     if(seen[j]===tag||!p[j*4+3])return;
     seen[j]=tag;stack[n++]=j;
   }
   for(let q=0;q<n;q++){
     let a=stack[q];neighbour(a-M);neighbour(a+M);
     if(a%M)neighbour(a-1);if(a%M<M-1)neighbour(a+1);
   }
   return n;
 }
 for(let i=0;i<M*M;i++)if(!seen[i]&&p[i*4+3]){
    const n=flood(i,1);if(n>best){best=n;root=i}
 }
 if(root>=0)flood(root,2);
 for(let i=0;i<M*M;i++)if(seen[i]!==2)p[i*4+3]=0;
 ctx.putImageData(data,0,0);return tex;
}
// Extend the last opaque texel below the turned lip. A grazing view can
// expose the shell all the way down to height zero, outside the top matte.
function edgeBleed(tex){
 const M=tex.width,ctx=tex.getContext('2d'),data=ctx.getImageData(0,0,M,M);
 const p=new Uint32Array(data.data.buffer),front=new Int32Array(M*M);
 // The atlas is chroma-packed. Reject the two-texel colour fringe before
 // pulling the inner baked crust colour across the folded edge.
 const source=p.slice();
 for(let i=2*M;i<source.length-2*M;i++){
   if(source[i]&&(!source[i-2]||!source[i+2]||!source[i-2*M]||!source[i+2*M]))p[i]=0;
 }
 let n=0,start=0;
 for(let k=M+1;k<p.length-M-1;k++){
   if(p[k]&&(!p[k+1]||!p[k-1]||!p[k+M]||!p[k-M]))front[n++]=k;
 }
 const spread=(i,a)=>{if(!p[i]&&i>0&&i<p.length){p[i]=p[a];front[n++]=i}};
 for(let j=0;j<20;j++){
   const stop=n;for(;start<stop;start++){
     const k=front[start];
     spread(k+1,k);spread(k-1,k);spread(k+M,k);spread(k-M,k)
   }
 }
 ctx.putImageData(data,0,0)
}
function blur(field,radius) {
 const tmp=new Float32Array(N*N),dest=tmp.slice();
 for(let sweep=0;sweep<2;sweep++){
  const step=sweep?N:1, stride=sweep?1:N, src=sweep?tmp:field, out=sweep?dest:tmp;
  for(let j=0;j<N;j++){
   const row=j*stride;
   let total=0;
   for(let x=-radius;x<N;x++){
    if(x+radius<N)total+=src[row+(x+radius)*step];
    if(x>radius)total-=src[row+(x-radius-1)*step];
    if(x>=0)out[row+x*step]=total/(radius*2+1);
   }
  }
 }
 return dest;
}
async function bake(kind,seed,variant,grams){
 const tex=textureFor(kind,seed,variant), c=surface(N),ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.imageSmoothingQuality="high";ctx.drawImage(tex,0,0,N,N);
 const rgba=ctx.getImageData(0,0,N,N).data, rand=rand32(seed);
 const make=()=>new Float32Array(N*N);
 let d=make(),lum=make(),rich=make(),height=make(),filling=make();
 for(let i=0;i<d.length;i++){
  let a=rgba[i*4+3]/255,r=rgba[i*4]/255,g=rgba[i*4+1]/255,b=rgba[i*4+2]/255;
  d[i]=a>.42&&i%N&&i%N<L&&i>N&&i<N*L?1000:0;
  lum[i]=a*(r*.50+g*.40+b*.10);
  // Jam, custard, spice seams, glaze and seeds have different material fractions.
  rich[i]=a*[
    sat((.37-g)*6)*sat((.75-r)*5),
    sat((r-g-.2)*7)*sat((b-g+.072)*9)*sat((.43-g)*6),
    .92*sat((.43-g)*4)*sat((.79-r)*4),
    .76*sat((.36-g)*4),
    sat((g-b-.36)*5)*sat((g-.5)*6),
    sat((b-.71)*6),
    .6*sat((.53-r)*4),
    .3*sat((.44-g)*4)
  ][kind];
 }
 // Tiny chromatic highlights must not become holes in the distance field.
 // Only the pretzel and the croissant have genuine internal openings.
 const mask=d.slice();
 for(let i=N+1;i<d.length-N-1;i++)if(!mask[i]&&
   ((mask[i-1]&&mask[i+1])||(mask[i-N]&&mask[i+N])))d[i]=1000;
 for(let pass of [1,-1]){
  for(let i=pass===1?N+1:d.length-N-2; i>=N+1&&i<d.length-N-1; i+=pass)
   if(d[i])d[i]=Math.min(d[i],d[i-pass]+1,d[i-pass*N]+1,d[i-pass*(N+1)]+1.414,d[i-pass*(N-1)]+1.414);
 }
 const dist=blur(blur(d,2),1), tone=blur(blur(lum,3),2), fine=blur(lum,1), ft=blur(blur(rich,1),1);
 const broad=blur(blur(rich,5),3),phase=rand()*TAU,top=make(),bottom=make(),profile=make();
 let peak=0;
 // Pressure rounds out the film above the filling. Measure the width of each dough band.
 let valleys=new Float32Array(N*N);
 for(let j=0;j<valleys.length;j++)valleys[j]=ft[j]>.81||!d[j]?0:1000;
 for(let p of [1,-1])for(let j=p===1?N+1:valleys.length-N-2; j>=N+1&&j<valleys.length-N-1; j+=p)
    if(valleys[j])valleys[j]=Math.min(valleys[j],valleys[j-p]+1,valleys[j-p*N]+1,valleys[j-p*(N+1)]+1.414,valleys[j-p*(N-1)]+1.414);
 valleys=blur(blur(valleys,3),2);
 for(let i=0;i<d.length;i++){
   const x=i%N*2/L-1,z=Math.floor(i/N)*2/L-1,rad=Math.hypot(x,z);
   const reach=[30,20,27,35,32,22,26,29][kind];
   const t=sat((dist[i]-.65)/reach),q=Math.sqrt(t*(2-t)),rim=area(dist[i],8);
   const h=[.75,.51,.58,.63,.60,.345,.62,.655][kind];
   const f=filling[i]=sat(ft[i]*[1.12,1.26,1.23,1.18,1.18,1,1,1][kind])*rim;
   const pool=kind===1||kind===4;
   const folds=kind===0?-.064*broad[i]-.026*ft[i]+.064*area(valleys[i],17)+.037*Math.cos(x*10+1)*Math.cos(z*8):pool?-.124*broad[i]:-.071*broad[i];
   const detail=(tone[i]-.56)*(kind===0?.048:kind===5?.076:.148)+(fine[i]-tone[i])*.037+.007*(lum[i]-fine[i]);
   const warp=.032*Math.sin(x*5+phase)*Math.cos(z*5)+.013*Math.sin(x*12+6*z+phase);
   const center=(kind===0?.168:kind===7?.21:.089)*(1-sat(rad*rad*1.18));
   const dome=h+center+detail+folds+warp+(kind===7?-.18*Math.abs(x):kind===0?-.184:0);
   let mid=clamp(.315*h+.035*Math.sin(4*x+z+phase)+.017*Math.cos(z*14),.065,.25);
   if(!d[i]){top[i]=bottom[i]=mid;continue}
   bottom[i]=mid*(1-Math.sqrt(1-(1-sat((dist[i]-.65)/23))**2));
   top[i]=mix(mid,clamp(dome,mid+.07,.92),q);
   peak=Math.max(peak,top[i]);height[i]=top[i]-bottom[i];
   profile[i]=q;
 }
 // Relief is indexed by local coordinates on the base, in the same frame as the upper crust.
 const underImg=imgs.under, tile=kind===0?0:kind===5?2:[1,2,6,7].includes(kind)?1:3;
 const tw=underImg.width/2, offset=tw*.008;
 ctx.drawImage(underImg,(tile%2)*tw+offset,Math.floor(tile/2)*tw+offset,tw-2*offset,tw-2*offset,0,0,N,N);
 const basePixels=ctx.getImageData(0,0,N,N).data;
 const heat=make();
 for(let i=0;i<heat.length;i++)heat[i]=.0039215686*basePixels[4*i+1];
 const bakedBase=blur(heat,1);
 const soft=blur(blur(top,1),1);
 for(let i=0;i<height.length;i++)if(height[i]>.06){
    const icing=kind===1?area(rgba[i*4+2]-138,86)*area(dist[i]-1,10)*.016:0;
    top[i]=mix(top[i],soft[i],area(dist[i]-1,7)*.88)+icing;
    const x=2*(i%N)/L-1,z=2*Math.floor(i/N)/L-1;
    const pinch=area(.55-bakedBase[i],.405);
    const rise=.008*pinch+.002*sat((bakedBase[i]-heat[i])*3)+.0025*Math.sin(16*x+phase)*Math.sin(z*19);
    const support=area(dist[i]-1,8);
    let contact=rise+(kind===0?.007*ft[i]:0);
    if(kind===5){
      // The two arms are pressed together at the twist. The bottom arm
      // touches the tray and the other bridges it on either side.
      const u=x+.04,v=z+.285;
      const across=.71*(u+v)+.031*Math.sin(u*9),along=.71*(u-v);
      const profile=(x,r)=>Math.exp(-(x*x)/(r*r));
      const knot=profile(u,.31)*profile(v,.32);
      const groove=profile(Math.abs(across)-.151,.038);
      contact+=knot*(.118*area(Math.abs(across)-.068,.11)+.066*groove);
      const tuck=z+.194+.54*(x+.15);
      contact+=.062*profile(tuck-.145,.041)*profile(x+.385,.21);
      contact+=.052*profile(z-.125-.37*(x-.35),.045)*profile(x-.34,.19);
      top[i]+=support*knot*(.07+.101*profile(along,.156)-.055*profile(Math.abs(along)-.166,.03));
    }else if(kind===7){
      // Successive turns narrow towards the horns. A compressed contact
      // strip follows each roll under the crescent.
      const band=Math.atan2(x+.032,.384-z);
      const u=band+.038*Math.sin(11*x+7*z)+.052*Math.cos(z*7);
      const phase=11.6*u+1.17*u*Math.abs(u);
      const seam=Math.pow(.5-.5*Math.cos(phase),5);
      const body=(1-.51*area(Math.abs(u)-1.06,.88))*(.19+.81*area(Math.hypot(x+.032,.384-z)-.1,.54));
      contact+=body*(.057*seam+.013*(1-Math.cos(phase))+.006*Math.pow(.5+.5*Math.cos(phase*7.3),3));
      top[i]+=support*body*(.024*Math.cos(phase)-.035*seam);
    }
    bottom[i]+=support*Math.max(0,Math.min(top[i]-bottom[i]-.048,contact));
    peak=Math.max(peak,top[i]);
    height[i]=top[i]-bottom[i]
 }
 const volP=ferment({kind,seed,N,top,bottom,filling,grams});
 const vert=new Float32Array(N*N*16),ids=[],M=N*N;
 const avgT=blur(top,1),avgB=blur(bottom,1);
 const edge=blur(blur(d.map(v=>+(v>0)),1),1);
 for(let k=0;k<M;k++){
    const i=k%N,j=(k/N)|0,x=i*2/L-1,z=j*2/L-1;
    if(i<L&&j<L&&(height[k]+height[k+1]+height[k+N]+height[k+N+1])>0){
       ids.push(k,k+N,k+1,k+N,k+N+1,k+1);
       const l=k+M;ids.push(l,l+1,l+N,l+N,l+1,l+N+1);
    }
    // Set the join at a sub-cell contour of the silhouette. Keep
    // the top and base vertices coincident, including inside openings.
    let ex=x,ez=z;
    if(!d[k]&&edge[k]>.03){
      const a=(edge[k+1]-edge[k-1])*.5,b=(edge[k+N]-edge[k-N])*.5;
      const inv=1/Math.max(1e-6,Math.hypot(a,b));
      const scale=2/L*inv*clamp((.342-edge[k])*inv,-.43,.65);
      ex+=scale*a;ez+=scale*b
    }
    for(let side=0;side<2;side++){
      const a=side?avgB:avgT, sign=side?-1:1,s=(k+side*M)*8;
      let dx=(a[k-1]-a[k+1])*64*sign||0,dz=(a[k-N]-a[k+N])*64*sign||0;
      // Both sides share the rolled rim. Use the gradient of the thickness
      // for the common horizontal normal at the edge, including inner holes.
      const blend=area(dist[k]-.95,4.85);
      let dy=sign*blend;
      if(blend<1){
        const gx=avgT[k-1]-avgB[k-1]-avgT[k+1]+avgB[k+1];
        const gz=avgT[k-N]-avgB[k-N]-avgT[k+N]+avgB[k+N];
        const f=Math.hypot(gx,gz);
        if(f>.00001){
          const normalLength=Math.hypot(dx,1,dz);
          dx=mix(gx/f*normalLength,dx,blend);
          dz=mix(gz/f*normalLength,dz,blend)
        }else dy=sign;
      }
      const length=Math.hypot(dx,dy,dz)||1;
      vert.set([ex,side?bottom[k]:top[k],ez,dx/length,dy/length,dz/length,side?-area(dist[k]-.55,8.5):profile[k],filling[k]],s);
    }
 }
 const garnish=toppings(kind,top,vert,seed,rgba,profile,filling);
 const rim=surface(tex.width);rim.getContext('2d',{willReadFrequently:true}).drawImage(tex,0,0);edgeBleed(rim);
 const volume=await volP;
 const mg=volume.mass,coat=garnish.weights.reduce((a,b)=>a+b,0);
 for(let k=0;k<mg.length;k++)mg[k]=mg[k]*(1-coat/grams)+garnish.weights[k];
 volume.stats.fillingGrams*=1-coat/grams;volume.stats.garnish=coat;
 const model=makeDough({mass:mg,kind,seed,N,height,filling,grams});
 return {kind,seed,tex,rim,top,bottom,peak,height,filling,model,grams,volume,garnish,shell:{mat:'bread',v:vert,i:new Uint32Array(ids)}};
}
let baker;
function ferment(a){
 if(!window.Worker)return Promise.resolve(buildCrumb(a));
 try{
   if(!baker){
    const src='const clamp='+clamp+',mix='+mix+',sat='+sat+';'+rand32+';'+buildCrumb+
     ';onmessage=e=>{const b=buildCrumb(e.data);postMessage(b,[b.vox.buffer,b.mass.buffer])}';
    let url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));baker=new Worker(url);URL.revokeObjectURL(url);
   }
   return new Promise(resolve=>{
     baker.onmessage=e=>{baker.terminate();baker=null;resolve(e.data)};
     baker.onerror=e=>{e.preventDefault();baker.terminate();baker=null;resolve(buildCrumb(a))};
     baker.postMessage(a)
   });
 }catch{return Promise.resolve(buildCrumb(a))}
}
// Irregular polygon crystals, bent flakes, poppy seeds and shreds in the local surface frame.
function scatter(rand){
 const v=[],i=[];
 function dot(x,y,z,sx,sy,sz,mat,nx=0,ny=1,nz=0,theta=rand()*TAU){
   const c=Math.cos(theta),s=Math.sin(theta),w=1/(1+ny),base=v.length/8,fac=rand();
   const radius=mat===4?7:5;
   const tilt=.15*(rand()-.5);
   for(let band=0;band<3;band++)for(let j=0;j<radius;j++){
     const a=TAU/radius*(j+.15*rand())+.16*band,r=(band===1?1:.44)*(.74+rand()*.43);
     let u=r*Math.cos(a),t=r*Math.sin(a),h=(band-1)*.84+.22*(rand()-.5);
     const A=sx*u*c-sz*t*s,B=sx*u*s+sz*t*c,C=sy*h+tilt*A;
     const g=A*nx+B*nz;
     let dx=u*c/sx-t*s/sz,dz=u*s/sx+t*c/sz,dy=h/sy;
     const len=Math.hypot(dx,dy,dz),b=dx*nx+dz*nz;
     v.push(x+A+nx*(C-g*w),y+ny*C-g,z+B+nz*(C-g*w),(dx+nx*(dy-w*b))/len,(dy*ny-b)/len,(dz+nz*(dy-w*b))/len,mat,fac);
     let l=base+band*radius+j,m=base+band*radius+(j+1)%radius;
     if(band<2)i.push(l,l+radius,m,m,l+radius,m+radius);
     if(j>0&&j<radius-1&&band!==1)i.push(base+band*radius,l,m);
   }
 }
 return {dot,finish:()=>({mat:'bits',v:new Float32Array(v),i:new Uint32Array(i)})}
}
function toppings(kind,top,vert,seed,rgba,profile,filling){
 const rand=rand32(seed+535),batch=scatter(rand),weights=new Float64Array(N*N);
 let count=[247,70,158,310,980,72,1680,215][kind], last=0;
 for(let n=0;n<90000&&count>0;n++){
    let k=rand()*N*N|0;
    if(kind===0&&last&&rand()<.52)k=last+(Math.round(rand()*10-5))*N+Math.round(rand()*10-5);
    if(!k||profile[k]<.48||!profile[k])continue;
    const a=k*8,r=rgba[k*4],g=rgba[k*4+1],b=rgba[k*4+2],f=filling[k];
    if(vert[a+4]<.32||kind===0&&f>.39||kind===4&&b<148||kind===6&&(r>104||b<20)||kind===5&&b<168||kind===1&&f<.48)continue;
    const mat=[0,6,2,1,3,0,4,2][kind],sz=[.024,.011,.024,.009,.026,.023,.0095,.024][kind]*(.5+.79*rand());
    const sy=sz*[.74,.37,.12,.7,.18,.6,.49,.14][kind],sw=sz*[.72,.61,.52,.72,.26,.78,.75,.48][kind];
    let x=vert[a],y=top[k],z=vert[a+2],nx=vert[a+3],ny=vert[a+4],nz=vert[a+5];
    batch.dot(x+nx*.29*sy,y+ny*.29*sy,z+nz*.29*sy,sz,sy,sw,mat,nx,ny,nz);
    weights[k]+=sz*sy*sw*4*166.375*[1.42,.83,.38,1.12,.50,1.83,.78,.33][kind];
    count--;last=k;
 }
 return {...batch.finish(),weights};
}
// Intersect the three edge families of our right-triangle mesh. The lip of the cut
// then shares the original vertices' interpolants even across holes and deep folds.
function makeSection(bun,nx,ny,d) {
 const ts=[],v=[],ids=[],verts=bun.shell.v,offset=N*N*8;
 function intersect(i,j,p){
   const q=nx*verts[j]+ny*verts[j+2]-d;
   if(p*q>0||p===q)return;
   const u=p/(p-q),x=mix(verts[i],verts[j],u),y=mix(verts[i+2],verts[j+2],u);
   ts.push({t:nx*y-ny*x,x,y,a:mix(verts[i+offset+1],verts[j+offset+1],u),b:mix(verts[i+1],verts[j+1],u)})
 }
 for(let k=0;k<N*N;k++){
   const i=k*8,p=nx*verts[i]+ny*verts[i+2]-d;
   if(Math.abs(p)>6/L)continue;
   if(k%N<L)intersect(i,i+8,p);
   if(k<N*L){
     intersect(i,i+8*N,p);
     if(k%N>0)intersect(i,i+8*(N-1),p)
   }
 }
 ts.sort((a,b)=>a.t-b.t);
 let prev=-2,oldH=0;
 for(const {t,x,y,a,b} of ts){
   if(t-prev<1e-7)continue;
   const h=b-a,j=v.length/8;
   v.push(x,a,y,nx,0,ny,0,h, x,b,y,nx,0,ny,h,0);
   if(j>0&&(oldH>0||h>0))ids.push(j-2,j-1,j,j,j-1,j+1);
   prev=t;oldH=h;
 }
 return {mat:"cut",v:new Float32Array(v),i:new Uint32Array(ids)};
}
