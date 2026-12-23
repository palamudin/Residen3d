/* Software projection for browsers without WebGPU. Uses the route, camera, road
   masks, relief data, wheel imprints and tree atlas from the full renderer. */
async function makeLite(canvas,assets,carURL){
 const ctx=canvas.getContext("2d",{alpha:false,willReadFrequently:true}),layer=document.createElement("canvas"),soft=layer.getContext("2d",{willReadFrequently:true});
 const sprites=new Image();sprites.src=carURL;await sprites.decode();
 const trees=[],needles=[],mask=assets.pavement,dust=new Spray();
 for(let i=0;i<4;i++){
  const t=document.createElement('canvas');t.width=384;t.height=768;
  const g=t.getContext('2d',{willReadFrequently:true}),pic=g.createImageData(384,768);
  const rgb=pic.data;
  rgb.set(assets.trees.subarray(i*384*768*4,(i+1)*384*768*4));
  // Estimate crown thickness from the original cutout. Only the porous
  // tips transmit sunlight. The trunk and the centres stay in sky shade.
  const rim=document.createElement('canvas');rim.width=384;rim.height=768;
  const glow=rim.getContext('2d',{willReadFrequently:true}),coat=glow.createImageData(384,768);
  for(let y=0;y<768;y++)for(let x=0;x<384;x++){
   const j=(y*384+x)*4,alpha=rgb[j+3];
   if(!alpha||rgb[j+1]<rgb[j])continue;
   let occlusion=0;
   for(let d=2;d<25;d=d*2+1){
    if(y<d)continue;
    const k=j-1536*d+3;
    occlusion+=(x>=d?rgb[k-d*4]:0)+(x<384-d?rgb[k+d*4]:0)+rgb[k];
   }
   const through=(1-occlusion/3060)*(1-y*.00081);
   const shade=.84+.21*through+.1*(1-y/768);
   rgb[j]=rgb[j]*shade+through*15;
   rgb[j+1]=rgb[j+1]*shade+through*11;
   rgb[j+2]=rgb[j+2]*shade+6;
   coat.data[j]=225;coat.data[j+1]=203;coat.data[j+2]=95;
   coat.data[j+3]=alpha*through*through
  }
  glow.putImageData(coat,0,0);needles.push(rim);
  g.putImageData(pic,0,0);
  const mips=[t];
  for(let j=1;j<=5;j++){
   const m=document.createElement('canvas');m.width=384>>j;m.height=768>>j;
   m.getContext('2d',{willReadFrequently:true}).drawImage(mips[j-1],0,0,m.width,m.height);
   mips.push(m)
  }
  trees.push(mips)
 }
 const stones=[];
 for(let k=0;k<6;k++){
  const stone=document.createElement('canvas');stone.width=160;stone.height=108;
  const g=stone.getContext('2d',{willReadFrequently:true}),pic=g.createImageData(160,108);
  for(let y=0;y<108;y++)for(let x=0;x<160;x++){
    let dx=(x-80)/67,dy=(y-63)/42;
    let n=valnoise(k+x/15,y/12),a=valnoise(k*30+x/4,y/3);
    let face=Math.max(-dx-.44*dy,.78*dy,.76*dx-.53*dy,.29*dx-dy,.86*dx+.45*dy,-.84*dx+.31*dy);
    let h=face+.26*n+.25*valnoise(x/42,k*23+y/16);
    const j=(y*160+x)*4;
    if(h>1.06){
     const shade=1-Math.hypot(dx,(dy-.52)*3.4);
     if(shade>0)pic.data[j+3]=shade*145;
     continue
    }
    const light=lim(.7+.26*(n-.45)+.18*(a-.48)-.12*dx-.31*dy+.18*(hash01(x,y)-.5)+.1*k/6,.3,1.45);
    pic.data[j]=167*light;pic.data[j+1]=144*light;pic.data[j+2]=128*light;pic.data[j+3]=255
  }
  g.putImageData(pic,0,0);stones.push(stone)
 }
 // Bunchgrass on the cut bank. Cache the individual blade silhouettes.
 const tufts=[],grassTips=[];
 for(let n=0;n<12;n++){
  const tuft=document.createElement('canvas');tuft.width=112;tuft.height=80;
  const g=tuft.getContext('2d',{willReadFrequently:true});
  const dry=n>=8,meadow=n>=4,lean=hash01(n,31)*18-9;
  const tint=document.createElement('canvas');tint.width=112;tint.height=80;
  const tips=tint.getContext('2d',{willReadFrequently:true});
  g.fillStyle='rgba(28,21,13,.29)';g.beginPath();g.ellipse(56,74,40,6,0,0,tau);g.fill();
  for(let i=0;i<88;i++){
   const u=hash01(n,i)-.5,h=(13+hash01(n+10,i)*55)*(1-.59*Math.abs(u));
   const x=56+u*48,dx=lean+u*40+hash01(n-7,i)*9-4;
   const tone=hash01(i,107+n),y=75-h;
   g.fillStyle=dry?(tone<.44?'#65462e':tone<.81?'#ae804c':'#e0bd78'):
    meadow?(tone<.42?'#383d1e':tone<.82?'#7a7839':'#b0a15e'):
    (tone<.42?'#212e16':tone<.82?'#546333':'#999b5c');
   tips.fillStyle=dry?'#ffdb8a':'#efd875';
   for(const layer of tone>.34?[g,tips]:[g]){
    layer.beginPath();layer.moveTo(x,74);
    layer.quadraticCurveTo(x+dx*.32,74-h*.8,x+dx,y);
    layer.quadraticCurveTo(x+dx*.32+2.3,74-h*.7,x+2,74);
    layer.fill()
   }
   if(tone>.88&&h>37){
    g.strokeStyle=dry?'#efca8c':meadow?'#bcac75':'#aaa15f';g.lineWidth=1.2;
    g.beginPath();g.moveTo(x+dx,y);g.lineTo(x+dx*1.08,y-6);g.stroke()
   }
  }
  tufts.push(tuft);grassTips.push(tint)
 }
 // Immutable sprites avoid taking hundreds of snapshots of canvas pixels
 // per frame on software-backed browsers. Keep the canvas if bitmaps are
 // unavailable or the browser rejects an individual conversion.
 if(typeof createImageBitmap==='function'){
  await Promise.all([...trees,needles,stones,tufts,grassTips].map(list=>Promise.all(list.map(async (source,i)=>{
   try{list[i]=await createImageBitmap(source)}catch{}
  }))))
 }
 // Keep the coarse mineral and shadow field stationary in the world. Shifting
 // the two reads relative to the material atlas breaks up obvious repeats.
 const field=new Float32Array(512*512);
 for(let y=0,k=0;y<512;y++)for(let x=0;x<512;x++,k++){
  let n=0;
  for(let f=8,w=.55;f<=256;f*=2,w*=.66){
   const px=x*f/512,py=y*f/512,i=px|0,j=py|0,u=smooth(0,1,px-i),v=smooth(0,1,py-j);
   const ni=(i+1)&(f-1),nj=(j+1)&(f-1);
   n+=w*(lerp(lerp(hash01(i,j),hash01(ni,j),u),lerp(hash01(i,nj),hash01(ni,nj),u),v)-.5)
  }
  field[k]=n
 }
 // One-time material passes in texture space. Combine facet slope, recessed
 // pores, cast shadows and exposed mineral tone. Smooth the distance band so
 // the fine chips don't glitter as the camera moves.
 const tile=Math.round(Math.sqrt(mask.length/8)),wrap=tile-1,pixels=tile*tile;
 const texScale=tile/512;
 const detail=new Int8Array(pixels*2),filtered=new Int8Array(pixels*2);
 const acrossGrid=rw/12.8,alongGrid=preGrid/4;
 for(let i=0;i<detail.length;i++){
  const j=i*4,row=i&~wrap,x=i&wrap;
  const relief=mask[j],gx=mask[j+1]-128,gy=mask[j+2]-128;
  const blocker=Math.max(mask[(row+((x+2)&wrap))*4]-relief-22,
                          mask[(row+((x+5)&wrap))*4]-relief-61,0);
  const tone=(mask[j+3]-150)*.66+(relief-132)*.085+.35*gx-.18*gy-.24*blocker;
  detail[i]=lim(Math.round(tone),-110,110)
 }
 for(let i=0;i<detail.length;i++){
  const row=i&~wrap,x=i&wrap;
  filtered[i]=(detail[i]+detail[row+((x+1)&wrap)]+detail[row+((x+wrap)&wrap)]+
    detail[(i&pixels)+((i+tile)&(pixels-1))]+detail[(i&pixels)+((i-tile)&(pixels-1))])*.2
 }
 const grit=buildGrit();
 // Project the shared moving parcels into a small optical depth buffer. This
 // lets a thick wake hide the hillside gradually without sorting translucent
 // sprites. The terrain depth buffer clips the lower edges against the road.
 const mist=document.createElement('canvas'),ink=mist.getContext('2d');
 const curls=[];
 // Rotate several scales of turbulent detail with each parcel. Keep the edge
 // soft enough for many overlapping lobes to read as one changing cloud.
 for(let k=0;k<5;k++){
  const a=new Float32Array(128*128*2);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
   const u=(x-63.5)/64,v=(y-63.5)/64,d=u*u+v*v;
   if(d>=1)continue;
   const broad=field[(((y+k*107)&511)<<9)+((x+k*183)&511)];
   const grain=field[(((y*3+k*93)&511)<<9)+((x*3+k*33)&511)];
   const roll=field[(((y*8+k*117)&511)<<9)+((x*8+k*197)&511)];
   const n=broad*.91+grain*.51+roll*.28;
   a[y*128+x]=Math.max(0,(1-d)*(1-d)*(.91+n*1.21+.41*grain));
   a[y*128+x+16384]=.56*n+.39*grain+.25*roll
  }
  curls.push(a)
 }
 let mImage,hazeColor,tauField,diffuse,vapour;
 function drawMist(project,F,aim,right,top,sun,cam){
  if(cam.air===0||!dust.air.length||cam.inspect||cam.section)return;
  const w=Math.ceil(W*.5),h=Math.ceil(H*.5),count=w*h;
  if(!mImage||mist.width!==w||mist.height!==h){
   mist.width=w;mist.height=h;
   mImage=ink.createImageData(w,h);hazeColor=new Uint32Array(mImage.data.buffer);
   tauField=new Float32Array(count);diffuse=new Float32Array(count);vapour=new Float32Array(count)
  }
  tauField.fill(0);diffuse.fill(0);vapour.fill(0);
  const wheel=cam.mode===5||cam.mode===6,behind=cam.mode===0||cam.mode===3;
  const guard=behind?1-smooth(.15,1.25,Math.abs(cam.orbit||0)):0;
  let minY=h,maxY=-1,minX=w,maxX=-1;
  for(const b of dust.air){
   const q=project(b.p),z=q[5],smoke=b.kind===2,low=b.kind===1;
   if(z<.46||b.rho<=0)continue;
   const scale=F*q[2]*.5,x=q[0]*.5,y=q[1]*.5;
   const rx=b.rx,ry=b.ry,wide=scale*rx;
   // The vertical span also includes the horizontal radius when looking down.
   const tall=scale*Math.sqrt(ry*ry*top[1]*top[1]+rx*rx*aim[1]*aim[1]);
   if(wide<.5||tall<.38||y+tall<0||y-tall>=h||x+wide<0||x-wide>=w)continue;
   const fade=smooth(.46+rx*.48,1.18+rx,z)*(wheel?.46:1-guard*.58);
   const column=b.rho*rx*fade*lim(1.45*z/(rx+ry))*(low?1.05:.93);
   if(column<.002)continue;
   const ax=Math.max(0,Math.ceil(x-wide)),bx=Math.min(w-1,Math.floor(x+wide));
   const ay=Math.max(0,Math.ceil(y-tall)),by=Math.min(h-1,Math.floor(y+tall));
   minY=Math.min(minY,ay);maxY=Math.max(maxY,by);
   minX=Math.min(minX,ax);maxX=Math.max(maxX,bx);
   const angle=b.seed*tau+b.age*(b.seed-.5)*2.32;
   const co=Math.cos(angle)*63,si=Math.sin(angle)*63;
   const dx=co/wide,dy=-si/wide;
   const curl=curls[Math.floor(b.seed*5)%5];
   const lift=smoke?.67:low?.28:.40+.39*smooth(.025,1.15,b.age);
   for(let j=ay;j<=by;j++){
    const py=(j-y)/tall;
    let tx=64+dx*(ax-x)+si*py,ty=64+dy*(ax-x)+co*py;
    const light=lim(lift-py*.37),row=2*(j*W+ax);
    for(let i=j*w+ax,stop=j*w+bx,g=row;i<=stop;i++,g+=2,tx+=dx,ty+=dy){
     const u=tx|0,v=ty|0;
     if((u|v)>>>7)continue;
     const density=curl[(v<<7)+u];
     if(density<=0)continue;
     const iz=zs[g],a=density*column*lim(.5+(1-z*iz)/(.002+1.45*rx*iz));
     tauField[i]+=a;diffuse[i]+=a*(light+curl[(v<<7)+u+16384]);
     if(smoke)vapour[i]+=a
    }
   }
  }
  if(maxY<minY)return;
  const sheen=.11*lim(dot3(sun,aim))**4,edgeX=Math.round(5*dot3(sun,right));
  const beam=Math.max(2,Math.round(6*dot3(sun,top))),warm=cam.light===1;
  hazeColor.fill(0);
  for(let j=minY;j<=maxY;j++)for(let x=minX,i=j*w+x;x<=maxX;x++,i++){
   const d=tauField[i];if(d<.003)continue;
   const above=tauField[Math.max(0,j-beam)*w+lim(x+edgeX,0,w-1)];
   const rim=(d-above)/(.63+d+above);
   const sunlit=lim(.2+diffuse[i]/d*.73+rim*.18+sheen-.14*above/(1+above));
   const smoke=vapour[i]/d;
   const r=lerp(137+101*sunlit,148+91*sunlit,smoke);
   const g=lerp(96+117*sunlit,159+83*sunlit,smoke)*(warm?.94:1);
   const b=lerp(67+118*sunlit,174+71*sunlit,smoke)*(warm?.89:1);
   const alpha=255*(1-Math.exp(-d));
   hazeColor[i]=r|g<<8|b<<16|alpha<<24
  }
  ink.putImageData(mImage,0,0);ctx.drawImage(mist,0,0,2*w,2*h)
 }
 // Cylindrical azimuth and sin(elevation) give a seamless, uniformly
 // sampled sky at the horizon. Bake the radiance once per light preset.
 const skies=[],skyRows=640,skyPole=448;
 function panorama(light,sun){
  if(skies[light])return skies[light];
  sun=Vnorm(sun);
  const warm=light===1,w=2048;
  const sheet=skies[light]=new Uint32Array(w*skyRows);
  const ridge=[],sunAngle=new Float32Array(w);
  const noise=(x,y)=>field[((y&511)<<9)+(x&511)];
  for(let x=0;x<w;x++){
   const a=x*tau/w,dx=Math.sin(a),dz=-Math.cos(a);
   sunAngle[x]=dx*sun[0]+dz*sun[2];
   // Independent ridgelines, descending towards the distant plains.
   for(let k=0;k<4;k++){
    let n=0;
    for(let f=1,v=32;f<180;f*=2,v*=.52)n+=v*(valnoise(dx*f*2.8+34*k,dz*f*2.8)-.5);
    (ridge[k]??=new Float32Array(w))[x]=442+11*k+7*dx+.74*n
   }
  }
  for(let y=0,j=0;y<skyRows;y++){
   const el=1-y/skyPole,level=Math.sqrt(1-el*el);
   const air=Math.exp(-Math.max(0,el)*4.2);
   const r0=warm?37+224*air**.63:10+177*air;
   const g0=warm?66+143*air:63+155*air**.75;
   const b0=warm?119+28*air:128+119*air**.6;
   const deck=smooth(7,51,y)*smooth(437,362,y);
   for(let x=0;x<w;x++,j++){
    const dot=level*sunAngle[x]+el*sun[1],sep=Math.max(0,1-dot);
    const glow=.025/(.024+sep),disc=lim(.00009/(.00005+sep));
    let r=r0+glow*(warm?135:94)+disc*242,g=g0+glow*79+disc*206,b=b0+glow*54+disc*184;
    if(deck>0){
     // Wide banks, curled edges and shaded undersides. The noise periods
     // all divide the circumference, including the offset light sample.
     const curl=noise(x,y)*12;
     const X=x+2048+curl,Y=y+curl*.55;
     const n=noise(X>>2,Y>>1)*.74+noise(X>>1,Y)*.35+noise(X,Y*2)*.17+noise(X*3,Y*4)*.10;
     const cloud=deck*smooth(-.005,.138,n+.046*(air-.25));
     if(cloud){
      const top=noise((X+6)>>2,(Y-21)>>1)*.74+noise((X+6)>>1,Y-21)*.35+noise(X+6,Y*2-42)*.17;
      const lit=lim(.75+(n-top)*1.21-.91*n-.19*air+glow*.27);
      const silver=glow*(1-cloud)*73;
      r=lerp(r,(warm?151:143)+lit*128+silver,cloud);
      g=lerp(g,(warm?103:159)+lit*(warm?121:105)+silver,cloud);
      b=lerp(b,(warm?92:186)+lit*(warm?84:76)+silver,cloud)
     }
    }
    if(y>402)for(let k=3;k>=0;k--){
     const dy=y-ridge[k][x];
     if(dy<0)continue;
     // Aerial perspective also fills the valleys below each crest.
     const haze=smooth(0,78,dy),n=noise(x*2,y*3)+noise(x*7,y*9)*.43;
     const l=(warm?8:6)*n*k,light=k*(1-.78*haze);
     r=(warm?220:165)-light*32+l;
     g=(warm?171:192)-light*26+l;
     b=(warm?146:214)-light*(warm?9:21)+l;
     break
    }
    sheet[j]=0xff000000|Math.min(255,r)|Math.min(255,g)<<8|Math.min(255,b)<<16
   }
  }
  return sheet
 }
 // Project through the actual lens, including roll. Only sky holes sample
 // the atlas. Interpolating the angles over short runs avoids per-pixel
 // trigonometry, and wrapping the shorter arc keeps north seamless.
 function drawSky(light,sun,eye,aim,right,top,F){
  const atlas=panorama(light,sun),scale=2048/tau;
  const dip=17*smooth(2870,4250,eye[1]);
  for(let y=0,o=0;y<H;y++){
   const dy=H*.5-y,xx=F*aim[0]+dy*top[0],yy=F*aim[1]+dy*top[1],zz=F*aim[2]+dy*top[2];
   const len=F*F+dy*dy;
   let u=0,v=0,du=0,dv=0,end=-1,midpoint=false;
   for(let x=0;x<W;x++,o++){
    if(zs[o])continue;
    if(x>=end){
     const dx=x-W*.5,a=dx+16;
     if(x===end){
      u+=16*du;v+=16*dv
     }else{
      u=Math.atan2(xx+dx*right[0],-zz-dx*right[2])*scale+2048;
      v=skyPole*(1-(yy+dx*right[1])/Math.sqrt(len+dx*dx))
     }
     du=Math.atan2(xx+a*right[0],-zz-a*right[2])*scale+2048-u;
     du=(du>1024?du-2048:du< -1024?du+2048:du)/16;
     dv=(skyPole*(1-(yy+a*right[1])/Math.sqrt(len+a*a))-v)/16;
     end=x+16
    }
    const offset=x-end+16,X=u+offset*du,Y=v+offset*dv;
    const V=lim(Y-dip*lim((Y-345)/65),0,skyRows-2);
    const i=(V|0)<<11,lo=i+(X&2047),hi=i+((X+1)&2047);
    const fx=(X*256)&255,fy=(V*256)&255;
    const a=atlas[lo],b=atlas[hi],c=atlas[lo+2048],d=atlas[hi+2048],rb=0xff00ff;
    const r0=(((a&rb)*(256-fx)+(b&rb)*fx)>>>8)&rb;
    const r1=(((c&rb)*(256-fx)+(d&rb)*fx)>>>8)&rb;
    const g0=((a&65280)*(256-fx)+(b&65280)*fx)>>>8;
    const g1=((c&65280)*(256-fx)+(d&65280)*fx)>>>8;
    pix[o]=0xff000000|(((r0*(256-fy)+r1*fy)>>>8)&rb)|(((g0*(256-fy)+g1*fy)>>>8)&65280)
    // Interpolate alternate pixels within the diffuse cloud deck. Preserve
    // full sampling on the ridge lines and against foreground silhouettes.
    if(midpoint){
     const a=pix[o-2],b=pix[o];
     pix[o-1]=(a&b)+(((a^b)&0xfefefefe)>>>1)
    }
    midpoint=Y<408&&x+2<W&&!zs[o+1]&&!zs[o+2];
    if(midpoint){x++;o++}
   }
  }
 }
 let W,H,image,pix,zs,cache=new Map(),lastBlock=0;
 // Lite has a different tree population. Keep its exact roadside sprites
 // and use their roots for contacts, including after a WebGPU fallback.
 const groves=new Map();
 {
  const records=[];
  for(let k=-24;k<END+34;k+=4){
   const r=road(k),foliage=[];
   for(let sign of [-1,1]){
    for(let t=0;t<4;t++){
     let u=hash01(k,sign*(t+1)),b=hash01(k+117,sign*(t+7)),p=at(r,sign*(7.8+t*9+u*6));
     let near=nearest(p[0],p[2]);if(near[0]<7)continue;
     p[1]=ground(p[0],p[2],near)-.37;
     const dens=1-smooth(3310,3680,p[1]);
     if(b<.82*dens)foliage.push([p,(6+12*u)*(.62+.38*dens),hash01(k-54,sign*(t+2))*4|0]);
     else if(t<2&&b<.67)foliage.push([p,.16+u*u*1.68,-1,t+hash01(k,sign*42)*3|0]);
    }
   }
   if(foliage.length)groves.set(k,foliage);
   for(const [p,h,type] of foliage)if(type>=0)records.push(...p,h,.5,0,type,0)
  }
  road.bindTrees([{buf:new Float32Array(records)}],true)
 }
 function station(k){
  if(cache.has(k))return cache.get(k);
  const r=road(k),foliage=groves.get(k)||[];
  const q={r,foliage};cache.set(k,q);return q
 }
 // Generate the near verge only on approach. A common moisture field
 // groups fans into meadows, with pockets of straw and bare granite.
 function grass(k,r){
  const sprouts=[];
  for(let j=0;j<6;j++){
   const sign=j%2?-1:1,u=hash01(k,j+68),span=5.93+u*u*6.3;
   const parent=at(r,sign*span),wet=valnoise(parent[0]*.15,parent[2]*.15);
   const alpine=smooth(3350,3850,r.p[1]),summit=smooth(3820,4250,r.p[1]);
   if(hash01(k+23,j)>.32+.83*wet-.25*alpine-.34*summit)continue;
   const density=1+Math.floor(2*wet+2.7*hash01(k-7,j));
   for(let i=0;i<density;i++){
    const salt=i+j*17,along=hash01(k+38,salt)*2-1;
    const side=span+.93*(hash01(k+44,salt)-.5);
    const pt=at(r,side*sign);
    pt[0]+=along*r.d[0];pt[2]+=along*r.d[2];
    const near=nearest(pt[0],pt[2],true);
    if(near[0]<5.48)continue;
    pt[1]=ground(pt[0],pt[2],near)-.23;
    if(side<7.22){
     const start=along<0?k-2:k;
     const lip=lerp(bermCrest(start,sign),bermCrest(start+2,sign),(k+along-start)*.5);
     const h=side<5.95?.14*(side-5.95)/.62:side<6.35?lip*(side-5.95)/.4:lerp(lip,-.4,(side-6.35)/.87);
     pt[1]=Math.max(pt[1],near[1]+h-.012*side-.022)
    }
    const seed=hash01(k,salt+122);
    const size=(.17+.43*seed)*(.57+.72*wet)*(1-.43*alpine)*(1-.31*summit);
    const band=lim(.56-.58*wet+.59*alpine+.34*(seed-.5));
    const variant=Math.min(2,Math.floor(band*3))*4+Math.floor(hash01(k-16,salt)*4);
    sprouts.push([pt,size,8,variant])
   }
  }
  return sprouts
 }
 // Keep the inexpensive sprite path on an intact car. During inspection, a
 // tumble and every subsequent drive with damage, project the same indexed
 // shell, cabin and chassis as WebGPU. Only the projection is software.
 let body;
 function loadBody(){
  if(body||typeof createBodyMesh!=='function')return;
  const mesh=createBodyMesh();
  const section=new Uint8Array(mesh.vertices.length/10);
  for(let i=mesh.cabinCount-1;i>=0;i--)section[mesh.indices[i]]=i<mesh.frameCount?1:2;
  body={mesh,section,clip:new Float32Array((mesh.vertices.length/10+2)*7),
    layer:document.createElement('canvas')}
 }
 if(typeof requestIdleCallback==='function')requestIdleCallback(loadBody);
 // At chase distance a pixel can subtend many atlas samples. Preserve a
 // fraction of each bright facet in a 256 KiB mip shared by all panes.
 // Refilter only rectangles crossed by an advancing tip.
 function fractureMip(cage){
  const atlas=glassAtlas.refresh(cage);
  if(!atlas)return null;
  const dst=body.fracture??=new Uint8Array(512*512);
  if(body.serial===atlas.serial)return dst;
  const stale=body.serial+1!==atlas.serial;
  if(atlas.clear)dst.fill(0);
  const pixels=atlas.pixels;
  for(const [x,y,w,h] of stale&&!atlas.clear?[[0,0,2048,2048]]:atlas.rectangles){
   for(let j=y>>2;j<(y+h+3)>>2;j++)for(let i=x>>2;i<(x+w+3)>>2;i++){
    let sum=0,peak=0;
    for(let a=(j<<13)+4*i,b=a+8192;a<b;a+=2048){
     sum+=pixels[a]+pixels[a+1]+pixels[a+2]+pixels[a+3];
     peak=Math.max(peak,pixels[a],pixels[a+1],pixels[a+2],pixels[a+3])
    }
    dst[j*512+i]=.58*peak+.42*sum/16
   }
  }
  body.serial=atlas.serial;
  return dst
 }
 function drawBody(car,cam,sun,view,F){
  const {p,x,y,f,right,aim,top,eye}=view;
  const {mesh,section,clip,layer}=body;
  const {vertices:v,indices:idx}=mesh;
  const count=cam.section===1?mesh.frameCount:cam.section===2?mesh.cabinCount:idx.length;
  // Give the narrow rails and uprights a high-resolution pass when paused.
  const scale=cam.inspect||cam.section?2:1,width=W*scale,height=H*scale;
  const cx=.5*width,cy=.5*height,near=.085;
  F*=scale;
  if(!body.img||layer.width!==width||layer.height!==height){
   layer.width=width;layer.height=height;
   body.ctx=layer.getContext('2d',{willReadFrequently:true});
   body.img=body.ctx.createImageData(width,height);
   body.rgba=new Uint32Array(body.img.data.buffer);
   body.depth=new Float32Array(width*height)
  }
  const {img,rgba,depth}=body;
  rgba.fill(0);depth.fill(0);
  const origin=Vsub(p,eye);
  const local=q=>[dot3(q,x),dot3(q,y),dot3(q,f)];
  const vx=local(right),vy=local(top),vz=local(aim),sunLocal=local(sun);
  const tx=dot3(origin,right),ty=dot3(origin,top),tz=dot3(origin,aim);
  const half=local(Vnorm(Vsub(sun,aim))),hubs=car.structure?.hubs;
  const wheels=car.wheels.map((w,j)=>[w.x,w.z,w.compression,Math.cos(w.angle),Math.sin(w.angle),
    Math.cos(w.steer),Math.sin(w.steer),(w.set||0)+(hubs?.[3*j]||0),(hubs?.[3*j+1]||0)-.002,hubs?.[3*j+2]||0]);
  for(let i=0,k=0,j=0;i<v.length;i+=10,k+=7,j++){
   if(cam.section&&(!section[j]||section[j]>cam.section))continue;
   let a=v[i],b=v[i+1],c=v[i+2],nx=v[i+3],ny=v[i+4],nz=v[i+5];
   const number=(v[i+9]-10)>>3;
   if(number>0){
    const wheel=wheels[number-1];
    const dx=a-wheel[0],dy=b-.35,dz=c-wheel[1];
    const d=dy*wheel[4]+dz*wheel[3],dn=ny*wheel[4]+nz*wheel[3];
    a=wheel[0]+dx*wheel[5]+d*wheel[6]+wheel[7];
    b=wheel[2]+.35+dy*wheel[3]-dz*wheel[4]+wheel[8];
    c=wheel[1]+d*wheel[5]-dx*wheel[6]+wheel[9];
    ny=ny*wheel[3]-nz*wheel[4];nz=dn*wheel[5]-nx*wheel[6];nx=nx*wheel[5]+dn*wheel[6]
   }
   const z=tz+vz[0]*a+vz[1]*b+vz[2]*c;
   const focal=F/Math.max(near,z);
   const sx=cx+focal*(tx+vx[0]*a+vx[1]*b+vx[2]*c);
   const sy=cy-focal*(ty+vy[0]*a+vy[1]*b+vy[2]*c);
   clip[k]=sx;clip[k+1]=sy;clip[k+2]=z<near?z-near:focal/F;
   clip[k+6]=(sx<0?1:sx>=width?2:0)|(sy<0?4:sy>=height?8:0)|(z<near?16:0);
   const norm=nx*nx+ny*ny+nz*nz;
   if(norm<.98||norm>1.02){
    const inv=1/Math.sqrt(Math.max(.000001,norm));nx*=inv;ny*=inv;nz*=inv
   }
   const facing=nx*vz[0]+ny*vz[1]+nz*vz[2],sgn=facing>0?-1:1;
   const nl=Math.max(0,sgn*(nx*sunLocal[0]+ny*sunLocal[1]+nz*sunLocal[2]));
   const sky=lim(.46+1.3*(aim[1]-2*facing*(x[1]*nx+y[1]*ny+f[1]*nz)));
   const nh=lim(sgn*(nx*half[0]+ny*half[1]+nz*half[2]));
   const h2=nh*nh,h4=h2*h2,h8=h4*h4,h16=h8*h8;
   const edge=1-Math.abs(facing);
   clip[k+3]=(.49+.52*nl+.16*sky)*(.73+.27*lim(1.6*b));
   clip[k+4]=(.12+.88*sky)*(.20+.8*edge*edge*edge);
   clip[k+5]=h16*h16*h16
  }
  // Position and lighting share the existing clip stream. Only a cut pane
  // needs extra storage for the two new texture coordinates.
  const aCut=clip.length-14,bCut=aCut+7;
  const cutUV=new Float32Array(4);
  const uv=(i,j)=>i<aCut?v[i/7*10+7+j]:cutUV[(i-aCut)/7*2+j];
  const atlas=car.structure?.fractures?fractureMip(car.structure):null;
  // Wheel and hood shots intersect the mesh. Clip against the lens plane,
  // preserving the visible part of each triangle crossing it.
  function cut(a,b,out){
   const z=1/clip[a+2],outside=clip[b+2],t=-outside/(z-near-outside);
   clip[out]=cx+(clip[b]-cx)*(1-t)+(clip[a]-cx)*z*t/near;
   clip[out+1]=cy+(clip[b+1]-cy)*(1-t)+(clip[a+1]-cy)*z*t/near;
   clip[out+2]=1/near;
   for(let k=3;k<=5;k++)clip[out+k]=lerp(clip[b+k],clip[a+k],t)
   if(atlas)for(let k=0;k<2;k++)cutUV[(out-aCut)/7*2+k]=lerp(uv(b,k),uv(a,k),t)
  }
  const warm=cam.light===1;
  function fractureSample(x,y){
   const i=x|0,j=y|0,a=i+j*512;
   return lerp(lerp(atlas[a],atlas[a+1],x-i),lerp(atlas[a+512],atlas[a+513],x-i),y-j)/255
  }
  function raster(i,j,q,offset){
   const ax=clip[i],ay=clip[i+1],bx=clip[j],by=clip[j+1],cx=clip[q],cy=clip[q+1];
   const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
   const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
   if(x1<x0||y1<y0)return;
   const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   if(Math.abs(det)<.00001)return;
   const ux=(cy-ay)/det,uy=(ax-cx)/det,vx=(ay-by)/det,vy=(bx-ax)/det;
   const zi=clip[i+2],zj=clip[j+2]-zi,zq=clip[q+2]-zi;
   const m=(v[offset+9]-10)&7,cracked=m===2&&v[offset+6]>1;
   const pigment=cracked?mesh.base:v;
   let xA,yA,xB,yB,xC,yC;
   if(cracked&&atlas){
    xA=uv(i,0)*zi;xB=uv(j,0)*clip[j+2]-xA;xC=uv(q,0)*clip[q+2]-xA;
    yA=uv(i,1)*zi;yB=uv(j,1)*clip[j+2]-yA;yC=uv(q,1)*clip[q+2]-yA
   }
   // Most distant pieces occupy at most one sample. Skip their lighting
   // entirely when a nearer skin already covers the same sample.
   if(x0===x1&&y0===y1&&depth[y0*width+x0]>=Math.max(zi,clip[j+2],clip[q+2]))return;
   for(let py=y0;py<=y1;py++){
    let u=(x0-ax)*ux+(py-ay)*uy,t=(x0-ax)*vx+(py-ay)*vy;
    const row=scale===1?py*W:(py>>1)*W;
    for(let px=x0,o=py*width+px;px<=x1;px++,o++,u+=ux,t+=vx){
     if(u<-.0001||t<-.0001||u+t>1.0001)continue;
     const z=zi+zj*u+zq*t;
     if(z<=depth[o]||z<zs[row+(scale===1?px:px>>1)]-.002)continue;
     depth[o]=z;
     // The skin supplies changed normals, albedo, lamp and glass state.
     // Interpolate lighting only after a sample passes the depth test.
     const w=1-u-t;
     const light=255*(clip[i+3]*w+clip[j+3]*u+clip[q+3]*t);
     const spec=(clip[i+5]*w+clip[j+5]*u+clip[q+5]*t)*(m===1||m===2||m===3?165:21);
     const env=(clip[i+4]*w+clip[j+4]*u+clip[q+4]*t)*(m===2?288:m===3?165:m===1?117:18);
     const ice=cracked&&atlas?fractureSample((xA+u*xB+t*xC)*512/z-.5,(yA+u*yB+t*yC)*512/z-.5):0;
     const glow=m===5?115:m===4?102+125*car.brake:0;
     const r=pigment[offset+6]*light+spec+env*.65+glow+ice*(warm?202:169);
     const g=pigment[offset+7]*light*(warm?.87:1)+spec+env*.83+(m===5?glow:0)+ice*202;
     const b=pigment[offset+8]*light*(warm?.76:1)+spec+env+(m===5?glow:0)+ice*(warm?179:223);
     rgba[o]=0xff000000|lim(r,0,255)|lim(g,0,255)<<8|lim(b,0,255)<<16
    }
   }
  }
  for(let k=count-3;k>=0;k-=3){
   let i=idx[k]*7,j=idx[k+1]*7,q=idx[k+2]*7;
   if(clip[i+6]&clip[j+6]&clip[q+6])continue;
   const offset=10*idx[k];
   if((clip[i+6]|clip[j+6]|clip[q+6])&16){
    // Put the odd vertex first. A clipped quad becomes two triangles.
    const ai=clip[i+2]<=0,aj=clip[j+2]<=0,aq=clip[q+2]<=0;
    if(ai===aj){const t=i;i=q;q=t}
    else if(ai===aq){const t=i;i=j;j=t}
    if(clip[i+2]<=0){
     cut(j,i,aCut);cut(q,i,bCut);raster(aCut,j,q,offset);raster(aCut,q,bCut,offset)
    }else{
     cut(i,j,aCut);cut(i,q,bCut);raster(i,aCut,bCut,offset)
    }
   }else raster(i,j,q,offset)
  }
  body.ctx.putImageData(img,0,0);ctx.drawImage(layer,0,0,W,H)
 }
 let cockpit;
 const angles=[0,4,8,14,24,42,65,88,112,138,158,172,180,0,10,28];
 function render(_,w,h,car,cam,gravel,time,dt){
  const shrink=Math.min(1,764/w,480/h),iw=Math.round(w*shrink),ih=Math.round(h*shrink);
  if(iw!==W||ih!==H){
   W=layer.width=iw;H=layer.height=ih;image=soft.createImageData(W,H);pix=new Uint32Array(image.data.buffer);zs=new Float32Array(W*H)
  }
  if(Math.abs(car.s-lastBlock)>1100){cache.clear();lastBlock=car.s}
  const view=rig(car,cam,gravel,time),{eye,aim,right,top,angle,p,x:axis,y:up,f,base,center}=view,F=H/(2*angle);
  const current=road(car.s),warm=cam.light===1,noon=cam.light===2, heading=Math.atan2(aim[0],-aim[2]);
  ctx.setTransform(w/W,0,0,h/H,0,0);ctx.globalAlpha=1;
  const sunDir=[[.46,.52,-.74],[-.93,.24,-.32],[.55,.85,.27]][cam.light];
  function project(a,u=0,v=0){
   const x=a[0]-eye[0],y=a[1]-eye[1],z=a[2]-eye[2];
   let depth=x*aim[0]+y*aim[1]+z*aim[2],inv=1/Math.max(depth,.16);
   return [W*.5+F*inv*(x*right[0]+y*right[1]+z*right[2]),H*.5-F*inv*(x*top[0]+y*top[1]+z*top[2]),inv,u*inv,v*inv,depth]
  }
  zs.fill(0);
  const toward=dot3(sunDir,aim);
  const glow=smooth(.15,.92,toward);
  const fogR=warm?204+40*glow:121+50*glow,fogG=warm?154+31*glow:162+35*glow,fogB=warm?143+18*glow:195+21*glow;
  const canopy=1-smooth(3330,3640,eye[1]);
  const lateral=dot3(current.right,sunDir),sunSlope=lim(lateral*1.4,-1,1);
  const rayX=Math.round(dot3(aim,current.right)),rayS=Math.round(dot3(aim,current.d));
  // Project only the part of a triangle in front of the lens. This is
  // particularly important when the wheel camera sweeps over a rut wall.
  function clip(a,b){
   const t=(.16-a[5])/(b[5]-a[5]),p=(1-t)/(.16*a[2]),q=t/(.16*b[2]);
   return [W*.5+(a[0]-W*.5)*p+(b[0]-W*.5)*q,H*.5+(a[1]-H*.5)*p+(b[1]-H*.5)*q,
    6.25,a[3]*p+b[3]*q,a[4]*p+b[4]*q,.16,lerp(a[6],b[6],t),lerp(a[7],b[7],t),lerp(a[8],b[8],t)]
  }
  function triangle(a,b,c,terrain){
   if(a[5]<.16&&b[5]<.16&&c[5]<.16)return;
   if(a[5]<.16||b[5]<.16||c[5]<.16){
    const clipped=[];
    for(let i of [a,b,c]){
     if((c[5]<.16)!==(i[5]<.16))clipped.push(clip(c,i));
     if(i[5]>=.16)clipped.push(i);
     c=i
    }
    for(let i=2;i<clipped.length;i++)triangle(clipped[0],clipped[i-1],clipped[i],terrain);
    return
   }
   if(a[1]>b[1]){let t=a;a=b;b=t}
   if(b[1]>c[1]){let t=b;b=c;c=t}
   if(a[1]>b[1]){let t=a;a=b;b=t}
   let ly=Math.max(0,Math.ceil(a[1])),hy=Math.min(H-1,Math.floor(c[1]));
   if(ly>hy||Math.min(a[0],b[0],c[0])>W||Math.max(a[0],b[0],c[0])<0)return;
   const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
   if(Math.abs(det)<.00001)return;
   const du=cy/det,dv=-by/det;
   const left=cx/cy,high=by?bx/by:0,low=cy!==by?(cx-bx)/(cy-by):0;
   for(let y=ly;y<=hy;y++){
    const l=a[0]+(y-a[1])*left,r=y<b[1]?a[0]+(y-a[1])*high:b[0]+(y-b[1])*low;
    const lx=Math.max(0,Math.ceil(Math.min(l,r)-.0001)),hx=Math.min(W-1,Math.floor(Math.max(l,r)+.0001));
    let u=du*(lx-a[0])-cx*(y-a[1])/det,v=dv*(lx-a[0])+bx*(y-a[1])/det;
    for(let x=lx,o=y*W+x;x<=hx;x++,o++,u+=du,v+=dv){
     const t=1-u-v,iz=a[2]*t+b[2]*u+c[2]*v;
     if(iz<=zs[o])continue;
     const d=1/iz,fx=(a[3]*t+b[3]*u+c[3]*v)*d,s=(a[4]*t+b[4]*u+c[4]*v)*d;
     let red,green,blue;
     if(terrain){
      const macro=field[((s*3&511)<<9)+(fx*3&511)];
      const chips=filtered[pixels+(s*23*texScale&wrap)*tile+(fx*23*texScale&wrap)];
      const shade=macro*Math.min(38,3100*iz)+chips*Math.min(.54-.21*canopy,26*iz);
      red=a[6]*t+b[6]*u+c[6]*v+shade;
      green=a[7]*t+b[7]*u+c[7]*v+shade;
      blue=a[8]*t+b[8]*u+c[8]*v+shade*.86
     }else{
      const side=Math.abs(fx);
      const macro=field[((s*6&511)<<9)+((fx*17+229)&511)];
      const dust=field[((s*49&511)<<9)+((fx*64+382)&511)];
      const coarse=field[((s*2.2&511)<<9)+((fx*97+170)&511)];
      const grain=((s*168+macro*19)*texScale&wrap)*tile+((fx*168+coarse*12)*texScale&wrap);
      const fine=lim(3.45*iz-.26),fade=Math.min(1,17*iz);
      const path=lim(1-2.93*Math.abs(Math.abs(side-2.19+macro*.33)-.79));
      let shade=1+.25*macro+.093*coarse+.12*dust-.128*path;
      let stone=pixels+grain;
      // Four shallow relief steps bend the lookup along the view ray close
      // to the lens. At normal chase distances use the filtered material.
      if(d<10&&gravel){
       const gx=grain&wrap,gy=(grain/tile)|0;
       for(let j=1;j<=4;j++){
        if(mask[stone*4]>=252-j*58)break;
        stone=pixels+((gy+rayS*j*texScale)&wrap)*tile+((gx+rayX*j*texScale)&wrap)
       }
      }
      const rock=(filtered[stone]+(detail[stone]-filtered[stone])*fine)*fade;
      if(gravel){
       const y0=lim(s*alongGrid+preGrid,0,rh-2),u0=lim(fx*acrossGrid+rw*.5,0,rw-2),j=(y0|0)*rw+(u0|0),a0=u0-(u0|0),b0=y0-(y0|0);
       const leftHeight=lerp(rdata[j],rdata[j+rw],b0),rightHeight=lerp(rdata[j+1],rdata[j+rw+1],b0);
       const cut=lerp(leftHeight,rightHeight,a0)-128;
       let amount=0;
       if(cut||leftHeight!==rightHeight){
        // Signed cut and raised lips share a reflected sky term. The fresher,
        // deeper bed is dark and packed, with mottled loam on the floor.
        const slope=lim((rightHeight-leftHeight)*unit*acrossGrid,-1,1),bevel=slope*sunSlope;
        amount=lim(cut*.016);
        const compaction=lim(cut*.009);
        shade*=lim(1-.131*amount+.36*bevel-.12*Math.abs(slope)+.0022*lim(-cut,0,38)-
          compaction*(.079+.088*dust+.054*coarse)*fade,.46,1.34)
       }
       const pigment=rock*(.385-.14*amount)+dust*9;
       shade=(shade+.088*path-.045*macro-.059*dust)*(1-.207*lim((side-4.08)*.87+dust*.24));
       red=181+pigment;green=132+pigment*.93;blue=97+pigment*.87+3*amount
      }else{
       const y0=lim(s*3,0,65534),u0=lim(fx*5+32,0,62),j=(y0|0)*64+(u0|0),a0=u0-(u0|0),b0=y0-(y0|0);
       const dirt=lerp(lerp(grit[j],grit[j+1],a0),lerp(grit[j+64],grit[j+65],a0),b0)/255;
       const fleck=(mask[stone*4]-132)*.006+1.12*dust+.28*macro;
       const scatter=lim(dirt*(.66+.85*fleck)+lim((dirt+fleck-.67)*2.15)*Math.min(1,dirt*9));
       // Crossfade a second rotated sample in uneven patches fixed to the road.
       const cross=((s*96+fx*61+coarse*19)*texScale&wrap)*tile+((fx*96-s*61+dust*8)*texScale&wrap);
       const chip=lerp(filtered[grain]+(detail[grain]-filtered[grain])*fine,
         filtered[cross],lim(.35+macro*.67+dust*.21))*fade;
       const asphalt=chip*.74+coarse*19;
       red=81+asphalt;green=85+asphalt;blue=93+asphalt;
       // Feather chipped markings, then cover them in the shared grit field.
       const yellow=Math.abs(side-.111)<Math.max(.057,.42*d/F);
       if(yellow||Math.abs(side-4.025)<Math.max(.065,.4*d/F)){
        const paint=lim(.88+.0051*chip+.21*dust+.28*macro);
        red=lerp(red,251,paint);green=lerp(green,yellow?184:235,paint);blue=lerp(blue,yellow?51:218,paint)
       }
       red=lerp(red,167+rock,scatter);green=lerp(green,132+rock*.92,scatter);blue=lerp(blue,98+rock*.8,scatter);
       if(Math.abs(s-3)<.29||Math.abs(s-19986)<.38)red=green=blue=(((Math.floor(fx*1.5)+Math.floor(s*6))&1)?217:47)+chip*.37
      }
      if(side>5.05){
       const verge=lim((side-5.05)*.81+.24*macro+.12*dust);
       red=lerp(red,144-75*canopy+rock*.46,verge);
       green=lerp(green,117-33*canopy+rock*.46,verge);
       blue=lerp(blue,91-54*canopy+rock*.41,verge)
      }
      let shadow=0;
      if(canopy){
       const n=field[((s*18+fx*10)&511)*512+((fx*11+127)&511)];
       shadow=canopy*lim((n+.47*dust+.31*macro+.025*side-.049)*8);
       shade*=1-shadow*(warm?.52:noon?.33:.45)
      }
      red*=shade*(1-.13*shadow);green*=shade;blue=blue*shade*(1+.19*shadow)+shadow*10
     }
     const fog=d/(d+1190);
     zs[o]=iz;
     pix[o]=0xff000000|lim(red+(fogR-red)*fog,0,255)|lim(green+(fogG-green)*fog,0,255)<<8|lim(blue+(fogB-blue)*fog,0,255)<<16
    }
   }
  }
  // Visibility follows the lens, including rear view while descending. Share
  // the same 411 m window smoothly across both sides of a sideways turn.
  const items=[],ahead=smooth(-.62,.62,Math.cos(heading-current.heading));
  const lo=Math.max(-24,Math.floor((car.s-lerp(345,66,ahead))/2)*2);
  const hi=Math.min(END+34,car.s+lerp(66,345,ahead));
  // Loose obstacles use the same moving centres and rotations as the
  // resident scene. Draw into the terrain depth buffer so a rolling
  // stone can cross the lane and pass behind a bank.
  function solid(o,r){
   const rock=o.kind==='rock',R=o.radius;
   const p=at(road((o.s0+o.s1)*.5),o.x,(o.bottom+o.top)*.5);
   const m=road.damageTransforms,j=12*o.id;
   const a=project(p);
   if(a[5]<-2||a[5]>260||Math.abs(a[0]-W*.5)>W*.5+F*a[2]*2)return;
   function point(x,y,z){
    const v=Vadd(Vmul(r.right,x),Vadd([0,y,0],Vmul(r.d,z)));
    return p.map((n,i)=>n+dot3(v,m.subarray(j+i*4,j+i*4+3)))
   }
   function face(a,b,c,d,paint=false){
    const n=Vnorm(cross3(Vsub(b,a),Vsub(c,a)));
    const light=.65+.48*Math.abs(dot3(n,sunDir))+.14*n[1];
    const shade=v=>{
     const q=project(v,v[0]+v[1],v[2]);
     q.push(...(paint?[245,133,32]:rock?[119,103,92]:[157,152,139]).map(x=>x*light));
     return q
    };
    const A=shade(a),B=shade(b),C=shade(c);
    triangle(A,B,C,1);if(d)triangle(A,C,shade(d),1)
   }
   if(rock){
    const height=(o.top-o.bottom)*.5;
    const top=point(-R*.19,height,R*.12),bottom=point(R*.16,-height,0);
    const ring=i=>point(Math.sin(i*tau/7)*R,((i*3+o.id)%5-2)*height*.19,Math.cos(i*tau/7)*R);
    let last=ring(6);
    for(let i=0;i<7;i++){
     const next=ring(i);
     face(top,last,next);face(bottom,next,last);last=next
    }
   }else{
    const shape=[[-R,-.47],[R,-.47],[R,-.2],[.115,.08],[.096,.47],[-.096,.47],[-.115,.08],[-R,-.2]];
    const ends=[-.945,.945].map(z=>shape.map(([x,y])=>point(x,y,z)));
    const [a,b]=ends;
    for(let i=0;i<8;i++){
     const n=(i+1)%8;
     face(a[i],b[i],b[n],a[n])
    }
    for(let side=0;side<2;side++){
     const f=ends[side],z=side?.95:-.95;
     for(let i=1;i<7;i++)face(f[0],f[i],f[i+1]);
     face(point(-.075,.26,z),point(.075,.26,z),point(.075,.4,z),point(-.075,.4,z),true)
    }
   }
  }
  function pole(record,r,type,face){
   const m=road.damageTransforms,i=record.id*12;
   const p=at(r,record.x),q=project(p);
   if(q[5]<.55||q[5]>225)return;
   let end=null;
   if(m[i+5]!==1)end=project([p[0]+m[i+1],p[1]+m[i+5],p[2]+m[i+9]]);
   items.push([q,F*q[2],type,face,end])
  }
  // Refine the road only where an imprint crosses it. Stitch rows of
  // different widths directly, leaving untouched spans as single triangles.
  let prev=null;
  function section(k,r,refine){
   const row=[],xs=[];
   function vertex(x,depth=0){
    row.push(project(at(r,x,-.012*Math.abs(x)-depth),x,k));xs.push(x)
   }
   vertex(-7.22,.4);vertex(-6.35,-bermCrest(k,-1));vertex(-road.berm);vertex(-5.34,.052);
   if(refine&&k>= -4){
    const offset=(Math.round(k*alongGrid)+preGrid)*rw;
    for(let c=rw*.5-5.3*acrossGrid;c<=rw*.5+5.3*acrossGrid;c++){
     const i=offset+c;
     if(c!==rw*.5&&rdata[i]===128&&rdata[i-1]===128&&rdata[i+1]===128)continue;
     const x=(c-rw*.5)/acrossGrid;
     vertex(x,signedRut(k,x)+.25*smooth(4.8,6.6,Math.abs(x)))
    }
   }else vertex(0);
   vertex(5.34,.052);vertex(road.berm);vertex(6.35,-bermCrest(k,1));vertex(7.22,.4);
   if(prev){
    let i=0,j=0;
    while(i+1<prev.row.length||j+1<row.length){
     if(j+1===row.length||i+1<prev.row.length&&prev.xs[i+1]<=xs[j+1]){triangle(prev.row[i],row[j],prev.row[i+1],false);i++}
     else{triangle(prev.row[i],row[j],row[j+1],false);j++}
    }
   }
   prev={row,xs}
  }
  for(let k=lo;k<hi;k+=2){
   const cell=station(k),{r,foliage}=cell,close=gravel&&Math.abs(k-car.s)<15;
   section(k,r,close);
   if(close)for(let j=1;j<2*alongGrid;j++)section(k+j/alongGrid,road(k+j/alongGrid),true);
   if(Math.abs(k-car.s)<70)for(let [pt,size,type,idx] of (cell.sprouts??=grass(k,r))){
    const z=project(pt),h=size*F*z[2];
    if(h>1.9&&z[5]>.45&&z[0]>-h&&z[0]<W+h&&z[1]>=0&&z[1]-h<H)items.push([z,h,type,idx])
   }
   for(let [pt,size,type,idx] of foliage){
    if(type>=0&&type<4){
      const dx=center[0]-eye[0],dz=center[2]-eye[2];
      const t=lim(((pt[0]-eye[0])*dx+(pt[2]-eye[2])*dz)/Math.max(.01,dx*dx+dz*dz));
      const py=lerp(eye[1],center[1],t);
      if(Math.hypot(pt[0]-center[0],pt[2]-center[2])>3.2&&py>pt[1]-1.2&&py<pt[1]+size+1.6&&Math.hypot(pt[0]-eye[0]-dx*t,pt[2]-eye[2]-dz*t)<1.48+size*.25)continue
    }
    let z=project(pt),h=size*F*z[2];
    if(z[5]>2&&z[0]>-h*.5&&z[0]<W+h*.5&&z[1]>=0&&z[1]-h<H)items.push([z,h,type,idx])
   }
   for(let sign of [-1,1]){
    const entry=roadsideAt(k,sign);
    if(entry?.rock)solid(entry.rock,r);
    if(entry?.block)solid(entry.block,r);
    const rail=entry?.rail;
    const edge=at(r,rail?.a.x??entry?.end?.x??entry?.post?.x??sign*5.38,-(rail?.a.drop||0));
    const q=project(edge),h=q[2]*F;
    if(q[5]<1.4||q[5]>225||q[0]<-h||q[0]>W+h)continue;
    const face=dot3(right,r.right)<0?-sign:sign;
    if(entry?.post)pole(entry.post,r,entry.arrow?5:rail?10:4,face);
    if(entry?.end)pole(entry.end,r,9,sign);
    if(entry?.flag)pole(entry.flag,road(entry.flag.s0),6,face);
    if(rail){
     let q2=project(at(road(k+2),rail.b.x,-rail.b.drop));
     if(q2[5]>1.4)items.push([q,h,7,sign,q2])
    }
   }
  }
  // Camera-facing rings sample the same elevation model as the 3D renderer.
  prev=null;const cols=32;
  for(let d=1.35;d<3460;d=d*1.19+1.8){
   let row=[];
   for(let i=0;i<=cols;i++){
    const t=2*i/cols-1,dx=(.62+.38*t*t)*t*d*W/F;
    const xx=eye[0]+right[2]*d+right[0]*dx,zz=eye[2]-right[0]*d+right[2]*dx;
    const yy=d<250?ground(xx,zz)-.21:dem(xx,zz),q=project([xx,yy,zz],xx,zz);
    // Broad swales keep rusty tundra above the last stands of pine.
    // Gradually widen the DEM light sample so distant faces remain stable.
    const reach=6+d*.019,sx=reach*sunDir[0],sz=reach*sunDir[2];
    const slope=lim((dem(xx-sx,zz-sz)-dem(xx+sx,zz+sz))/(2*reach),-.85,.85);
    const wet=valnoise(xx*.022,zz*.022),patch=d>520?.5:valnoise(xx*.11,zz*.11);
    const forest=1-smooth(3340,3700,yy-96*(wet-.5));
    const soil=smooth(3560,4100,yy+268*(.53-wet)+391*Math.abs(slope));
    const tint=lerp(.78+.32*patch+.19*(wet-.46),.94,smooth(60,520,d));
    const lit=tint*lim(.81+.25*sunDir[1]+.88*slope,.37,1.22);
    const stone=soil*(1-forest);
    q[6]=(139-73*forest+40*stone)*lit*(warm?1.11:1);
    q[7]=(127-44*forest+13*stone)*lit;
    q[8]=(75-31*forest+36*stone)*lit*(warm?.89:1)+15*lim(1.1-lit);
    row.push(q);
    if(prev&&i){
     const color=1;
     triangle(prev[i-1],prev[i],q,color);triangle(prev[i-1],q,row[i-1],color)
    }
   }
   prev=row
  }
  drawSky(cam.light,sunDir,eye,aim,right,top,F);
  soft.putImageData(image,0,0);ctx.drawImage(layer,0,0);
  items.sort((a,b)=>b[0][5]-a[0][5]);
  function line(x,y,a,b,c,w){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()
  }
  let count=0;
  for(let [q,h,type,side,q2] of items){
   let x=q[0],y=q[1],z=q[5];
   let sy=Math.min(H-1,Math.max(0,(y-h*.08)|0)),sx=Math.min(W-1,Math.max(0,x|0));
   if(zs[sy*W+sx]>q[2]*1.24)continue;
   const tilted=q2&&type!==7;
   if(tilted){
    const dx=q2[0]-x,dy=q2[1]-y;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dx,-dy));
    ctx.scale(1,lim(Math.hypot(dx,dy)/h,.09,1.4));x=y=0
   }
   ctx.globalAlpha=lim(1-z*.0018,.45,1);
   if(type>=0&&type<4){
    if(z<88){ctx.fillStyle='rgba(21,27,14,.26)';ctx.beginPath();ctx.ellipse(x+.024*h,y-.022*h,h*.138,h*.023,-.07,0,tau);ctx.fill()}
    const lod=lim(Math.round(Math.log2(768*shrink/h)),0,5);
    ctx.drawImage(trees[type][lod],x-h*.25,y-h,h*.5,h);count++;
    const rim=glow*smooth(55,20,z);
    if(rim>.02){
     ctx.globalAlpha=rim*(warm?.65:.47);
     ctx.drawImage(needles[type],x-h*.25,y-h,h*.5,h)
    }
   }
   else if(type<0){
    ctx.drawImage(stones[side],x-h*.94,y-h*.86,h*1.88,h*1.27);
   }else if(type===8){
    ctx.globalAlpha=smooth(2,7,h)*smooth(65,42,z)*(.96-.2*canopy);
    ctx.drawImage(tufts[side],x-.71*h,y-.92*h,h*1.4,h);
    if(glow>.08&&h>8){
     ctx.globalAlpha*=glow*.41;
     ctx.drawImage(grassTips[side],x-.71*h,y-.92*h,h*1.4,h)
    }
   }else if(type===4){
    line(x,y,x,y-h*.88,'#e6e4d9',h*.123);line(x,y-h*.63,x,y-h*.91,'#fd571d',h*.135)
   }else if(type===5){
    line(x,y,x,y-1.4*h,'#524d43',.086*h);
    y-=h*1.44;ctx.fillStyle='#20211e';ctx.fillRect(x-.5*h,y-.57*h,h,1.14*h);
    ctx.fillStyle='#fcb529';ctx.fillRect(x-.43*h,y-.5*h,.86*h,h);
    line(x+side*.2*h,y-.45*h,x-side*.2*h,y,'#171717',.25*h);line(x-side*.2*h,y,x+side*.2*h,y+.45*h,'#171717',.25*h)
   }else if(type===6){
    line(x,y,x,y-h*4.09,'#24282e',h*.055);
    ctx.fillStyle='#ec4420';ctx.fillRect(x,y-h*4.08,h*side*.67,h*2.94);
    ctx.fillStyle='#222632';ctx.fillRect(x,y-h*4.08,h*side*.67,h*1.19);
    for(let j=0;j<3;j++)line(x,y-h*(1.47+j*.47),x+side*h*.67,y-h*(1.66+j*.47),'#ffe7c2',h*.15);
    line(x+side*h*.33,y-h*3.82,x+side*h*.33,y-h*3.15,'#fff',h*.09)
   }else if(type===9){
    line(x,y,x,y-.8*h,'#54524e',.142*h);
    line(x,y-.31*h,x,y-.81*h,'#ffb52c',.244*h);
    for(const k of [.455,.63])line(x,y-k*h,x,y-(k+.079)*h,'#171717',.245*h)
   }else if(type===10){
    line(x,y,x,y-.75*h,'#54524e',.142*h)
   }else{
    let h2=F*q2[2];
    line(x,y-h*.61,q2[0],q2[1]-h2*.61,'#595a5c',.23*h);
    line(x,y-h*.68,q2[0],q2[1]-h2*.68,'#d4d1c5',.124*h)
   }
   if(tilted)ctx.restore()
  }
  ctx.globalAlpha=1;
  drawMist(project,F,aim,right,top,sunDir,cam);
  if(cam.air!==0&&!cam.inspect&&!cam.section)for(const b of dust.bits){
   const q=project(b.p),z=q[5];
   if(z<.48||q[0]<0||q[0]>=W||q[1]<0||q[1]>=H||zs[(q[1]|0)*W+(q[0]|0)]>q[2]+.002)continue;
   const r=lim(F*q[2]*b.radius,.4,7);
   ctx.fillStyle=b.size>.61?'#8b6148':b.size>.22?'#aa7953':'#d1af89';
   ctx.globalAlpha=.89*b.alpha*smooth(.48,1.42,z);
   ctx.beginPath();ctx.ellipse(q[0],q[1],r,r*.65,b.age*(4+9*b.size),0,tau);ctx.fill()
  }
  ctx.globalAlpha=1;
  const external=cam.inspect||cam.section;
  const inside=cam.mode===7&&!cam.rear&&!external;
  const meshView=!inside&&!cam.rear&&(external||(car.damage>0||car.structure?.version>0)&&cam.mode!==2);
  if(meshView)loadBody();
  if(meshView&&body){
   body.mesh.update(car);
   if(external||cam.mode===0||cam.mode===3||cam.mode===4){
    const lift=Math.max(0,car.lift||0),q=project(base),s=F*q[2];
    const sx=q[0]-lift*s*.73*dot3(sunDir,right);
    const sy=q[1]+lift*s*.73*(sunDir[0]*top[0]+sunDir[2]*top[2]);
    const over=Math.abs(dot3(axis,aim));
    ctx.save();ctx.translate(sx,sy);ctx.scale(s*(1.51+over*1.21+.15*lift),s*(.89+.09*lift));
    const shade=ctx.createRadialGradient(0,0,.11,0,0,1);
    shade.addColorStop(0,'#080b11e8');shade.addColorStop(.64,'#06091094');shade.addColorStop(1,'#00000000');
    ctx.globalAlpha=1/(1+.38*lift);ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
   }
   // Follow displaced hubs. Fade a wheel's contact shadow as it unloads.
   if(up[1]>.72&&(car.lift||0)<.25){
    const hubs=car.structure?.hubs;
    for(let i=0;i<4;i++){
     const wheel=car.wheels[i];
     const a=wheel.x+(wheel.set||0)+(hubs?.[3*i]||0),b=wheel.z+(hubs?.[3*i+2]||0);
     const foot=project(Vadd(p,Vadd(Vmul(axis,a),Vadd(Vmul(f,b),Vmul(up,wheel.compression)))));
     if(foot[5]<.15)continue;
     const radius=F*foot[2]*.35;
     ctx.save();ctx.translate(foot[0],foot[1]);ctx.scale(radius*1.25,radius*.32);
     const ao=ctx.createRadialGradient(0,0,.1,0,0,1);
     ao.addColorStop(0,'#080911e9');ao.addColorStop(1,'#05060b00');
     ctx.globalAlpha=(1-lim((car.lift||0)*4))*lim(wheel.load/1470);
     ctx.fillStyle=ao;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
   }
   drawBody(car,cam,sunDir,view,F)
  }else if(inside){
   cockpit??=makeLiteCockpit();
   cockpit(ctx,W,H,car,cam,dot3(sunDir,right),dot3(sunDir,aim));
  }else if(cam.mode===5||cam.mode===6){
   // The inspection camera shares the selected tyre's contact, steer angle,
   // suspension travel and rolling angle with the driving model.
   const rear=cam.mode===6,flip=rear?-1:1,border=rear?W:0;
   const wheel=car.wheels[rear?3:1],cs=Math.cos(wheel.steer),sn=Math.sin(wheel.steer);
   const centre=Vadd(p,Vadd(Vmul(axis,wheel.x),Vadd(Vmul(f,wheel.z),Vmul(up,.35+wheel.compression))));
   const axle=Vsub(Vmul(axis,cs),Vmul(f,sn)),roll=Vadd(Vmul(axis,sn),Vmul(f,cs));
   const hub=project(centre),R=F*hub[2]*.35;
   function local(side,height,along){
    return project([0,1,2].map(i=>centre[i]+axle[i]*side+up[i]*height+roll[i]*along))
   }
   const rim=(a,r,s=.127)=>local(s,r*Math.cos(a),flip*r*Math.sin(a));
   function polygon(points,color,stroke=0){
    ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
    ctx.closePath();
    if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=color;ctx.stroke()}
    else{ctx.fillStyle=color;ctx.fill()}
   }
   function ring(r,color,s=.127,stroke=0){
    const points=[];
    for(let j=0;j<52;j++)points.push(rim(j*tau/52,r,s));
    polygon(points,color,stroke)
   }
   const grad=(stops,h=1)=>{
    const g=ctx.createLinearGradient(0,hub[1]-R*h,0,hub[1]+R*h);
    for(const [t,col] of stops)g.addColorStop(t,col);
    return g
   };
   const foot=local(.04,-.342,0);
   ctx.save();ctx.translate(foot[0],foot[1]);ctx.scale(R*1.5,R*.37);
   const ao=ctx.createRadialGradient(0,0,.19,0,0,1);
   ao.addColorStop(0,'#080605e6');ao.addColorStop(1,'#100a0600');ctx.fillStyle=ao;ctx.fillRect(-1,-1,2,2);ctx.restore();
   // The dark wheel well and a narrow painted wing frame the exposed tyre.
   const arch=(a,r,offset)=>project([0,1,2].map(i=>centre[i]+axis[i]*offset+
      up[i]*(r*Math.cos(a)-wheel.compression)+f[i]*flip*r*Math.sin(a)));
   const lip=[];
   for(let j=0;j<=32;j++)lip.push(arch(-2.20+j*.121,.434,.102));
   const end=lip[lip.length-1],start=lip[0];
   polygon([...lip,[border,Math.min(end[1],start[1])],[border,start[1]]],'#130e10');
   const paint=grad([[0,'#fa4329'],[.11,'#ff7864'],[.18,'#d22a1c'],[.31,'#fb4528'],
     [.58,'#ba1e13'],[.95,'#6a0c10'],[1,'#25090b']]);
   polygon([...lip,[end[0]-flip*R*.12,0],[border,0],[border,start[1]]],paint);
   ctx.beginPath();for(let pt of lip)ctx.lineTo(pt[0],pt[1]);
   ctx.strokeStyle='#210f0f';ctx.lineWidth=R*.055;ctx.stroke();
   ctx.strokeStyle='#65322c';ctx.lineWidth=R*.023;ctx.stroke();
   line(border,start[1],start[0],start[1],'#1a1b20',R*.067);
   const tyre=grad([[0,'#171820'],[.25,'#3a3b40'],[.64,gravel?'#34302c':'#25282d'],[1,'#0b0b0c']]);
   ring(.346,'#111119',-.116);
   const band=[];
   for(let j=0;j<=36;j++)band.push(rim(-PI+j*PI/36,.35,-.119));
   for(let j=36;j>=0;j--)band.push(rim(-PI+j*PI/36,.35,.119));
   polygon(band,tyre);
   for(let j=0;j<51;j++){
    const a=axangle(flip*wheel.angle+j*tau/51);
    if(a>0||a< -PI)continue;
    const points=[rim(a,.35,-.118),rim(a-.06,.35,0),rim(a,.35,.118),
      rim(a+.039,.35,.118),rim(a-.022,.35,0),rim(a+.039,.35,-.118)];
    polygon(points,'#101013b8');
    line(points[4][0],points[4][1],points[3][0],points[3][1],gravel?'#d5ad8155':'#b2b6c444',R*.009)
   }
   for(const offset of [-.065,.065]){
    const groove=[];
    for(let j=0;j<=36;j++)groove.push(rim(-PI+j*PI/36,.35,offset));
    for(let j=36;j>=0;j--)groove.push(rim(-PI+j*PI/36,.35,offset+.012));
    polygon(groove,'#0a0a0c9b')
   }
   ring(.349,tyre,.119);
   ring(.321,'#8f8d8440',.119,R*.01);
   ring(.305,'#090a0c72',.119,R*.012);
   for(let j=0;j<24;j++){
    const a=flip*wheel.angle+j*tau/24;
    polygon([rim(a,.316),rim(a+.04,.334),rim(a+.17,.334),rim(a+.14,.316)],'#c8b89d40')
   }
   const metal=grad([[0,'#232a33'],[.32,'#ecebef'],[.48,'#686768'],[.59,'#f9ddbd'],[1,'#282734']]);
   ring(.249,metal);ring(.23,'#0a0c10');ring(.184,grad([[0,'#16181e'],[.36,'#606268'],[.7,'#272320'],[1,'#949590']]));
   ring(.139,'#070a0e',.127,R*.016);
   polygon([rim(1.14,.204),rim(2.13,.204),rim(2.13,.12),rim(1.14,.12)],'#ed3920');
   for(let j=0;j<10;j++){
    const a=flip*wheel.angle+j*tau/10;
    polygon([rim(a,.051),rim(a+.09,.23),rim(a+.28,.23),rim(a+.39,.051)],'#3d424b');
    polygon([rim(a+.05,.051),rim(a+.094,.23),rim(a+.202,.23),rim(a+.24,.051)],metal)
   }
   ring(.071,metal);ring(.052,'#18191e');ring(.027,'#b9bec2')
  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear){
   const toEye=Vsub(eye,p),a=Math.atan2(dot3(toEye,axis),-dot3(toEye,f)),deg=Math.abs(a)*180/PI;
   const high=cam.mode===3&&deg<36;
   let index=high?13:0;
   for(let j=index+1;j<(high?16:13);j++)if(Math.abs(angles[j]-deg)<Math.abs(angles[index]-deg))index=j;
   if(a<0&&sprites.height>=3072)index+=16;
   const origin=project(Vadd(p,Vmul(up,.75))),s=F*origin[2],q=project(p);
   ctx.save();ctx.translate(q[0],q[1]);
   ctx.scale(s*(1.5+1.22*Math.abs(Math.sin(a))),s*(high?1.46:1.01));
   const shade=ctx.createRadialGradient(0,0,.18,0,0,1);
   shade.addColorStop(0,'rgba(7,8,10,.94)');shade.addColorStop(.68,'rgba(7,8,10,.68)');shade.addColorStop(1,'rgba(7,8,10,0)');
   ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
   // The body's up vector projects cleanly even as the side axis swings
   // through the lens during a turnaround or in look-back mode.
   ctx.save();ctx.translate(origin[0],origin[1]);ctx.rotate(Math.atan2(dot3(up,right),dot3(up,top)));ctx.scale(s,s);
   ctx.drawImage(sprites,index%4*512,(index>>2)*384,512,384,-3.2,-2.4,6.4,4.8);
   ctx.restore();
   if(car.brake>.03&&deg<54){
    for(let sign of [-1,1]){
     let pt=project(Vadd(p,Vadd(Vmul(axis,.55*sign),Vadd(Vmul(up,.91),Vmul(f,-2.25)))));
     let radius=F*pt[2]*.33,glow=ctx.createRadialGradient(pt[0],pt[1],0,pt[0],pt[1],radius);
     glow.addColorStop(0,'#ff5334');glow.addColorStop(1,'#fa120000');ctx.fillStyle=glow;
     ctx.fillRect(pt[0]-radius,pt[1]-radius,2*radius,2*radius)
    }
   }
  }else if(cam.mode===1){
   let g=ctx.createLinearGradient(0,H*.86,0,H);g.addColorStop(0,'#ff785e');g.addColorStop(.34,'#cd270d');g.addColorStop(1,'#651013');
   ctx.beginPath();ctx.moveTo(0,H);ctx.bezierCurveTo(W*.16,H*.826,W*.84,H*.826,W,H);ctx.fillStyle=g;ctx.fill()
  }
  ctx.globalAlpha=1;
  if(warm||noon||cam.exposure!==1){
   ctx.fillStyle=warm?'rgba(248,127,44,.08)':noon?'rgba(255,239,214,.04)':'#00000000';ctx.fillRect(0,0,W,H);
   ctx.globalAlpha=lim(Math.abs((cam.exposure??1)-1)*.4);ctx.fillStyle=cam.exposure>1?'#fff':'#000';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1
  }
  // Lens falloff helps frame the road and cool the edges of the scene.
  const shade=ctx.createRadialGradient(W*.5,H*.48,H*.26,W*.5,H*.48,Math.hypot(W,H)*.54);
  shade.addColorStop(0,'#07132600');shade.addColorStop(.61,'#0713260b');shade.addColorStop(1,'#050d1d51');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
  ctx.setTransform(1,0,0,1,0,0);return {calls:items.length+4,trees:count,fov:Math.atan(angle)*360/Math.PI}
 }
 return {render,dust,busy:false}
}
