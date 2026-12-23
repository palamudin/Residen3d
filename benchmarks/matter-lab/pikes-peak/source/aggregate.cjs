// Shared browser and offline surface generator for Surface Shift. Run "node source/aggregate.cjs".
// One 1024² RGBA8 tile each for the sealed and unsealed road. Every field wraps.
// R is relief. GB are negative height gradients, A includes mineral tone and
// recess shading. All diffuse tint, view and light dependence are left to WGSL.
'use strict';
async function makeRoadTile(loose,progress=()=>{},cooperate=false){
 const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
 const N=1024, AA=2, W=N*AA, TAU=2*Math.PI;
 // One design unit spans 1/512 of a tile, or about 2.25 mm on pavement
 // and 3.32 mm on gravel. Scale the stone footprints with the resolution.
 const reference=512, samples=W/reference;
 const pavement=new Uint8Array(N*N*4);
 const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
 const smooth=t=>(t=clamp(t),t*t*(3-2*t));
 const mix=(a,b,t)=>a+(b-a)*t;
 const idx=(x,y)=>(x&(W-1))+(y&(W-1))*W;
 const fidx=(x,y)=>(x&(N-1))+(y&(N-1))*N;
 const field=()=>new Float32Array(W*W);
 const packed=()=>new Float32Array(N*N);
 const byte=v=>clamp(Math.round(v),0,255);
 let state;
 function rand(){
  state=state^state<<13;state=state^state>>>17;state=state^state<<5;
  return (state>>>0)/4294967296
 }
 const signed=()=>rand()*2-1;
 function valueLayer(nx,ny=nx){
  const src=new Float32Array(nx*ny);for(let i=0;i<src.length;i++)src[i]=signed();
  const px=rand()*nx,py=rand()*ny,out=field();
  const xa=new Int32Array(W),xb=new Int32Array(W),xf=new Float64Array(W);
  for(let x=0;x<W;x++){
    const X=x*nx/W+px;
    xa[x]=(X|0)%nx; xb[x]=(xa[x]+1)%nx; xf[x]=smooth(X%1)
  }
  for(let y=0;y<W;y++){
   let Y=y*ny/W+py,y0=(Y|0)%ny,y1=(y0+1)%ny,k=smooth(Y%1);
   for(let x=0;x<W;x++){
    const x0=xa[x],x1=xb[x];
    out[x+y*W]=mix(mix(src[x0+y0*nx],src[x0+y1*nx],k),
                    mix(src[x1+y0*nx],src[x1+y1*nx],k),xf[x]);
   }
  }
  return out
 }

 state=loose?0x1976278b:0x65cf2f13;
 const chip=field(),fractures=loose?null:field();
 // Variable compaction, material sorting, crushed fines and chip-scale speckle.
 const broad=valueLayer(9,7),veins=valueLayer(23,17),spots=valueLayer(41,33);
 if(cooperate)await pause();
 const grit=valueLayer(93),pits=valueLayer(179),sand=valueLayer(356);
 if(cooperate)await pause();
 const mineral=valueLayer(671),flint=valueLayer(941,779);
 if(cooperate)await pause();
 // The two broad fields are consumed pointwise. Reuse their storage
 // for height and light, reducing transient memory by 32 MiB per worker.
 const exposed=field(),height=broad,light=veins;
 for(let i=0;i<height.length;i++){
  const macro=.47*broad[i]+.35*veins[i]+.18*spots[i];
  const fine=.27*grit[i]+.45*pits[i]+.45*sand[i]+.27*mineral[i]+.23*flint[i]+.19*signed();
  exposed[i]=clamp(.49+1.14*macro+.21*spots[i]+.13*grit[i]);
  height[i]=.26+.16*macro+.055*spots[i]+(loose?.115:.174)*fine;
  light[i]=.46+.095*macro+.064*spots[i]+(loose?.12:.17)*fine;
 }

 progress(1);
 // A quarry fragment has a broken table facet and an irregular ring of steep
 // planar cleavage faces. Deposit groups from fines to the larger outliers.
 // Neighbouring grains compete by height. Higher edges occlude smaller grains.
 function deposit(count,minimum,maximum,top,variance,sorting){
  const fx=new Float64Array(7),fy=new Float64Array(7),fz=new Float64Array(7);
  for(let j=0;j<count;j++){
   const cx=rand()*W,cy=rand()*W,center=idx(cx|0,cy|0),out=exposed[center];
   if(rand()>1-sorting*(1-out))continue;
   const size=mix(minimum,maximum,rand()**1.63),r=samples*size;
   const a=rand()*TAU,cs=Math.cos(a),sn=Math.sin(a),aspect=.34+.66*rand();
   const slopeX=.145*signed(),slopeY=.155*signed(),foot=.75+.4*rand();
   const height0=top+variance*signed()+.14*(out-.45)+.041*spots[center];
   // Light feldspar, mid-tone rock, darker mafic inclusions.
   const tone=.585+(loose?.217:.17)*signed()+.074*signed()+.105*(out-.4)+
              (rand()<.095?-.205:rand()<.125?.177:0);
   const m=4+Math.floor(4*rand());

   for(let k=0;k<m;k++){
    const normal=(k+.31*signed())*TAU/m;
    const slope=(loose&&size>1.5?1.89:1)*(.53+.48*rand());
    fx[k]=slope*Math.cos(normal);fy[k]=slope*Math.sin(normal);fz[k]=slope*(.85+.2*signed())
   }
   const ox=.32*signed(),oy=.32*signed(),other=.11*signed(),fold=.15+.18*rand();
   // A chipped ledge or a strip of mica breaks up the top facet.
   const split=size>2.4&&rand()<.55;
   const seam=split?.55*signed():0,tilt=split?.79*signed():0;
   const colorSplit=split?.157*signed():0,flake=split?.047+.036*rand():0;
   const heightShift=split?.049*signed():0;
   const bound=1.68*r*r;
   const edge=1.297*r, ncy=Math.floor(cy-edge), stopY=Math.ceil(cy+edge);
   for(let y=ncy;y<=stopY;y++){
    const delta=y+.5-cy;
    const Y=delta/r, span=Math.sqrt(bound-delta*delta);
    if(!(span>=0))continue;
    const stopX=Math.floor(cx-.5+span+1e-7);
    next:for(let x=Math.ceil(cx-.5-span-1e-7);x<=stopX;x++){
     const X=(x+.5-cx)/r;
     if(X*X+Y*Y>1.68)continue;
     const i=idx(x,y),u=X*cs+Y*sn,v=(Y*cs-X*sn)/aspect;
     if(Math.abs(v)>1.39)continue;
     let h=Math.min(.15+slopeX*u+slopeY*v,fold+ox*u+oy*v+other);
     // Conservative upper bound for grain noise, the split facet and quartz.
     // Reject a buried facet before fetching eight independent detail fields.
     const margin=height[i]-height0-.178;
     if(h<margin)continue;
     const target=margin/foot+.29;
     for(let k=0;k<m;k++){
      const plane=fz[k]-fx[k]*u-fy[k]*v;
      if(plane<target)continue next;
      h=Math.min(h,(plane-.29)*foot)
     }
     const micro=.012*pits[i]+.014*sand[i]+.019*mineral[i]+.012*flint[i];
     const line=(u+tilt*v-seam)*size+.13*grit[i]+.09*sand[i];
     const splitMask=split?smooth(.5+line*3.4):0;
     const cleft=split?smooth(1-Math.abs(line)*3.7):0;
     const quartz=smooth((flint[i]+.53*sand[i]+.39*pits[i]-.61)*3);
     const mica=smooth((mineral[i]+.43*grit[i]-.46*flint[i]-.66)*3);
     h=height0+h+micro+heightShift*splitMask-flake*cleft+.031*quartz-.017*mica;
     if(h<=height[i])continue;
     const edge=smooth((h-height[i])*15);
     const luminance=tone+.046*pits[i]+.05*sand[i]+.032*grit[i]+.036*mineral[i]
      +.17*quartz-.14*mica+colorSplit*splitMask-.14*cleft;
     light[i]=mix(light[i],luminance,edge);
     chip[i]=edge;
     height[i]=h
    }
   }
  }
 }
 // If a viewer disallows workers, return control to the page between
 // small batches. The same stream of fragments lands in the same order.
 async function layer(count,minimum,maximum,...rest){
  const batch=cooperate?Math.max(32,Math.ceil(6000/(maximum*maximum))):count;
  for(let i=0;i<count;i+=batch){
   if(cooperate)await pause();
   deposit(Math.min(batch,count-i),minimum,maximum,...rest)
  }
 }
 if(loose){
  await layer(219000,.29,.93,.285,.08,.05);
  progress(2);
  await layer(62200,.65,2.1,.33,.11,.08);
  progress(3);
  await layer(16100,1.56,4.0,.39,.14,.25);
  progress(4);
  await layer(4260,3.1,7.4,.5,.14,.62);
  await layer(773,6.1,10.7,.56,.14,.82);
  await layer(147,9.5,15.2,.62,.12,.88)
 }else{
  await layer(242000,.21,.72,.259,.078,.04);
  progress(2);
  await layer(106000,.46,1.62,.32,.11,.05);
  progress(3);
  await layer(28800,1.26,2.8,.36,.13,.23);
  progress(4);
  await layer(5750,2.4,4.8,.38,.12,.45);
  await layer(870,3.4,6.6,.4,.13,.64)
 }

 progress(5);
 if(cooperate)await pause();
 // Broken joints are made of many linked chips and a few hairline branches.
 // Vary their edge softness with the aggregate. Distances wrap across borders.
 function fissure(x,y,direction,length,width,depth){
  let heading=direction;
  for(let done=0;done<length;){
   const segment=.85+rand()*3.35;
   heading+=signed()*.57+(direction-heading)*.26;
   const dx=Math.cos(heading)*segment,dy=Math.sin(heading)*segment;
   const taper=smooth(Math.min(done,length-done)/(length*.18));
   const w=(.48+.3*rand())*width*(.65+.35*taper);
   const steps=Math.ceil(segment*samples*1.2),radius=Math.ceil(samples*(1.66*w+.28));
   for(let k=0;k<steps;k++){
    const X=x+dx*k/steps,Y=y+dy*k/steps;
    for(let j=Math.floor(Y*samples)-radius;j<=Math.floor(Y*samples)+radius;j++)
     for(let i=Math.floor(X*samples)-radius;i<=Math.floor(X*samples)+radius;i++){
      const ii=idx(i,j),d=Math.hypot((i+.5)/samples-X,(j+.5)/samples-Y);
      const coverage=smooth(1-d/(w*(1+.46*grit[ii]+.3*sand[ii])+.17));
      fractures[ii]=Math.max(fractures[ii],coverage*taper)
     }
   }
   if(depth>0&&rand()<.078)fissure(x,y,heading+(rand()<.5?1:-1)*(.48+rand()*.73),
     Math.min(47,length*(.14+rand()*.29)),width*.67,depth-1);
   done+=segment;x+=dx;y+=dy
  }
 }
 if(!loose){
  for(let i=0;i<12;i++)fissure(rand()*reference,rand()*reference,rand()*TAU,42+rand()*96,.63+rand()*.85,2);
  for(let i=0;i<67;i++)fissure(rand()*reference,rand()*reference,rand()*TAU,12+rand()*39,.42+rand()*.62,1);
 }
 // Angular voids where aggregate has pulled out. Broken edges expose
 // lighter mineral fragments, and intact interior binder sits lower.
 if(!loose)for(let j=0;j<13800;j++){
  const cx=W*rand(),cy=W*rand(),center=idx(cx|0,cy|0);
  if(rand()<.52*exposed[center]+.23*chip[center])continue;
  const r=samples*(.23+1.72*rand()**3.75),span=Math.ceil(1.25*r);
  const a=TAU*rand(),sn=Math.sin(a),cs=Math.cos(a),shape=.43+rand()*.54;
  const depth=.062+.16*rand();
  for(let y=Math.floor(cy)-span;y<=Math.floor(cy)+span;y++){
   const dy=(y+.5-cy)/r;
   for(let x=Math.floor(cx)-span;x<=Math.floor(cx)+span;x++){
    const i=idx(x,y),dx=(x+.5-cx)/r;
    const u=Math.abs(dx*cs+dy*sn),v=Math.abs(dy*cs-dx*sn)/shape;
    const d=Math.max(u,v,.74*(u+v))+.13*mineral[i]+.17*sand[i];
    const core=smooth((1-d)*2.8),rim=smooth(1-Math.abs(d-.94)*4.1);
    height[i]+=rim*.041-core*depth;
    light[i]+=rim*.092-core*(.075+depth);
   }
  }
 }

 progress(6);
 if(cooperate)await pause();
 // Compress flatter asphalt plateaus and leave occasional flaked-out hollows.
 const hh=packed(),al=packed();
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){
  const i=x+y*W,j=(x>>1)+(y>>1)*N;
  const noise=signed()*.56+signed()*.44;
  const voids=smooth((-pits[i]-.41*sand[i]-.27*grit[i]-.32*flint[i]-.64)*2.05);
  let h=height[i],l=light[i];
  if(!loose){
   h=mix(h,.435+.58*(h-.435),smooth((h-.38)*6));
   h-=.094*voids+.29*fractures[i];
   l-=.129*voids+.32*fractures[i]
  }
  hh[j]+=.25*(h+.021*sand[i]+.009*mineral[i]+.02*noise+.014*grit[i]);
  al[j]+=.25*(l+.079*noise+.024*chip[i]+.021*flint[i])
 }
 if(cooperate)await pause();
 const level=arr=>{let s=0;for(let i=0;i<arr.length;i++)s+=arr[i];return s/arr.length};
 const meanH=level(hh),meanL=level(al);
 const hr=loose?1.04:1.54,lr=loose?1.045:.978;

 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=fidx(x,y),base=i*4;
  let gx=0,gy=0,cavity=0;
  // Combine a tight bevel and its wider facet normal. A multiscale recess
  // term darkens the gaps without baking any fixed sun direction.
  for(const r of [1,2,4,8]){
   const a=hh[fidx(x-r,y)],b=hh[fidx(x+r,y)],c=hh[fidx(x,y-r)],d=hh[fidx(x,y+r)];
   const weight=r===1?.69:r===2?.35:r===4?.16:.045;
   gx+=(a-b)*weight;gy+=(c-d)*weight;
   cavity+=((a+b+c+d)*.25-hh[i])*(r===1?.21:r===2?.31:r===4?.29:.19)
  }
  const slope=loose?1.14:1.61;
  const ro=.52+(hh[i]-meanH)*hr;
  const tone=.595+(al[i]-meanL)*lr-cavity*(loose?.62:.48)-Math.max(0,cavity)*.37;
  const v=[byte(ro*255),byte(128+gx*slope*255),byte(128+gy*slope*255),byte(tone*255)];
  for(let b=0;b<4;b++)pavement[base+b]=v[b]
 }
 return pavement
}

// Node-only entry point
const fs=require('node:fs'), path=require('node:path');
(async()=>{
 const tarmac=await makeRoadTile(false),gravel=await makeRoadTile(true);
 fs.writeFileSync(path.join(__dirname,'pavement'),Buffer.concat([tarmac,gravel]))
})().catch(e=>{console.error(e);process.exitCode=1});
