// The tier generator is adapted from SamG-Coder/ProcThreeTree (MIT,
// ProcThreeTree-LICENSE.txt). Branch habits match the four distant trees.
// Distances and positions are stored in units of mature tree height.
function pineRecipes(){
 const variants=16,capacity=1024;
 let seed=1;
 const random=()=>{
  let t=seed=(seed+0x6d2b79f5)|0;
  t=Math.imul(t^t>>>15,t|1);
  t^=t+Math.imul(t^t>>>7,t|61);
  return ((t^t>>>14)>>>0)/4294967296
 };
 const {min,max,cos,sin,PI,pow}=Math,r=(lo,hi)=>lo+(hi-lo)*random();
 const forms=[
 // Stem clearance, radius, taper, droop, terminal lift, arch, boughs, colour.
  [.134,.190,.87,.40,.075,.19,144,.054,.096,.042],
  [.153,.199,.79,.48,.11,.19,134,.051,.091,.066],
  [.257,.189,.67,.22,.29,.25,109,.081,.114,.043],
  [.123,.159,.84,.56,.13,.10,151,.041,.078,.046]
 ];
 const parts=new Float32Array(variants*capacity*12);
 let maxCount=0;
 for(let type=0;type<variants;type++){
  seed=Math.imul(type+19,0x661a2f3f);
  const [start,width,taper,droop,lift,arch,branches,R,G,B]=forms[type>>2];
  let count=0;
  function emit(a,b,r0,r1,color,q,id){
   if(count>=capacity)throw Error('Pine recipe overflow');
   parts.set([...a,r0,...b,r1,color[0]*q,color[1]*q,color[2]*q,id],(type*capacity+count++)*12)
  }
  const base=start*r(.94,1.14),tilt=r(-.025,.025),bend=r(-.012,.012),height=r(.946,.974);
  const stem=y=>[y*(tilt+.006*sin(13*y)),y,y*(bend+.009*cos(y*8))];
  const girth=y=>.0087*max(.048,1-y/height)+.0038*Math.exp(-y*29);
  const wood=[.11,.066,.039],green=[R,G,B];
  for(let i=0;i<18;i++){
   const a=height*i/18,b=height*(i+1)/18;
   emit(stem(a),stem(b),girth(a),girth(b),wood,r(.86,1.08),-1)
  }
  for(let i=0;i<12;i++){
   // Old broken limbs in the shade below the first green tier.
   const a=r(0,PI*2),y=base*r(.26,1.28),len=r(.014,.054),s=stem(y);
   emit(s,[s[0]+cos(a)*len,y+r(-.023,.008),s[2]+sin(a)*len],.0025,.00064,wood,.73,-2)
  }
  // Alternating the order within a whorl leaves room on opposite sides
  // of the trunk and avoids a continuous spiral.
  for(let tier=0;tier<branches;){
   const n=min(branches-tier,4+Math.floor(3*random())),phase=2*PI*random();
   // Break up the otherwise even cone with shorter, shaded tiers.
   const tierScale=.62+.38*Math.sin(phase*4.17+tier*.43)**2;
   for(let i=0;i<n;i++){
    const t=(tier+n*(.38+.19*(i+.5)/n+.09*random()))/branches;
    const theta=phase+((i%2)*Math.ceil(n/2)+(i>>1))*2*PI/n+r(-.11,.11);
    const y=base+(height-base)*t+r(-.009,.009)*(1-t),s=stem(y);
    // The leeward half carries longer asymmetric tiers. Correlate a few
    // whorls at a time so the outline breaks up even in the distant atlas.
    const shelter=.92+.08*sin(theta+type*2.17+t*9);
    const reach=width*pow(1-t,taper)*tierScale*r(.79,1.21)*(random()<.17?.54:1)*shelter+.005;
    const slope=droop+r(-.11,.12)-t*.47,curve=lift+r(-.047,.13),curl=r(-.18,.18);
    const dx=cos(theta),dz=sin(theta);
    const at=(u,side=0,up=0)=>{
     const a=reach*u,b=reach*(side+curl*u*u);
     return [s[0]+a*dx-b*dz,y+a*(-slope+curve*u+arch*u*u*u)+up*reach,s[2]+a*dz+b*dx]
    };
    const thick=.00075+reach*.013,rim=r(.73,1.08)*tierScale;
    const knuckle=at(.58),tip=at(.985);
    emit(s,knuckle,thick,thick*.58,wood,r(.54,.84),-2);
    emit(knuckle,tip,thick*.62,thick*.18,wood,r(.70,.9),-2);
    // Each spray is a swept SDF supported by the curved bough. Alternating
    // side shoots and the central leader give genuine parallax along it.
    const sprays=reach>.118?5:reach>.069?4:reach>.03?3:2;
    for(let j=0;j<sprays;j++){
     const f=(j+.3)/sprays,leader=j===sprays-1;
     const u=leader?.56:r(.12,.28)+.51*f;
     const side=leader?r(-.08,.08):r(.15,.34)*(j%2?1:-1)*(1-.55*f);
     const point=at(leader?1.035+r(0,.078):min(.98,u+r(.27,.41)),side,
      leader?r(.006,.07):r(-.128,.062)-Math.abs(side)*droop*.42);
     const radius=min(.022,.0036+reach*.114)*r(.67,1.22)*(1-f*.22);
     const socket=knuckle.map((v,k)=>u<.58?s[k]+(v-s[k])*u/.58:v+(tip[k]-v)*(u-.58)/.405);
     emit(socket,point,radius,radius*.64,green,rim*r(.74,1.22)*(.69+.15*t+.22*f),Math.floor(random()*8))
    }
   }
   tier+=n
  }
  emit(stem(height-.04),stem(height+.023),.014,.009,green,1.23,7);
  maxCount=max(count,maxCount)
 }
 return {parts,maxCount}
}

// Build the needle field once. Each live sprig has a union of tapered
// segment distance fields, including central rib, shoots and fascicles.
// The ramps in the spare channels carry tip light and local relief.
function pineNeedles(){
 const W=256,H=128,N=W*H,layers=8,data=new Uint8Array(N*layers*4);
 let seed=21388901;
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const {cos,sin,min,max,floor,ceil,sqrt}=Math;
 const dist=new Float32Array(N);
 for(let k=0;k<layers;k++){
  dist.fill(4);
  function line(x,y,a,b,w,t,lum,depth){
   const r=ceil(w+2),x0=max(0,floor(min(x,a))-r),x1=min(W-1,ceil(max(x,a))+r);
   const y0=max(0,floor(min(y,b))-r),y1=min(H-1,ceil(max(y,b))+r);
   const dx=a-x,dy=b-y,inv=1/max(.00001,dx*dx+dy*dy);
   for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
    let u=max(0,min(1,((i-x)*dx+(j-y)*dy)*inv));
    const d=sqrt((i-x-u*dx)**2+(j-y-u*dy)**2)-w-(t-w)*u;
    const p=j*W+i;
    if(d>=dist[p])continue;
    dist[p]=d;
    const z=(k*N+p)*4;
    data[z]=min(255,lum*(.82+.28*u));
    data[z+1]=depth;
    data[z+2]=min(255,max(0,128-50*d));
    data[z+3]=min(255,max(0,(.5-d)*255))
   }
  }
  const sag=(rnd()-.5)*21;
  const axis=u=>64+sag*(u-.5)+sin(u*7+k)*4;
  for(let i=0;i<16;i++)line(7+14*i,axis(i/16),21+14*i,axis((i+1)/16),2.15-i*.089,2.07-i*.089,103,98);
  for(let i=0;i<32;i++){
   const f=(i+rnd()*.82)/32,side=i%2?-1:1;
   const x=12+195*f,y=axis(f);
   const dx=min(36,18+rnd()*32),dy=side*(16+rnd()*26)*(1-.72*f**3);
   const depth=rnd()*120+80;
   line(x,y,x+dx,y+dy,1.9,.45,109,depth);
   for(let j=0;j<6;j++){
    const u=(j+.33)/6,px=x+dx*u,py=y+dy*u;
    const a=Math.atan2(dy,dx)+(j%2?-1:1)*(.34+rnd()*.66),len=8+rnd()*12;
    const ex=cos(a)*len,ey=sin(a)*len,lum=(.65+rnd()*.46)*(149+45*u+33*f);
    line(px,py,px+ex,py+ey,1.15,.5,lum*.78,depth);
    for(let n=0;n<17;n++){
     const t=rnd(),x0=px+t*ex,y0=py+t*ey;
     const theta=a+(rnd()-.5)*2.64,h=4+9*rnd();
     const X=max(3,min(252,x0+h*cos(theta))),Y=max(3,min(124,y0+h*sin(theta)));
     if(x0>252||y0<3||y0>124)continue;
     line(x0,y0,X,Y,.83,.24,lum*(.86+.36*rnd()),min(255,depth+32*rnd()))
    }
   }
  }
 }
 return data
}

// A resident set of transforms points into 16 immutable crown recipes. Each
// instanced command addresses 32 contiguous sprays. Compact commands are
// the only per-frame upload. The same roots drive the distant impostors.
const pineBatchSize=32;
const pineRanges=[0,48,96,154];

// Keep the four nearest stems on each side of a seven-metre length of
// road. Station is independent of the camera, heading and terrain tiles.
// A 30 m lateral cutoff keeps sparse high-altitude stands out of the
// live list. Nothing is removed from the shadow or collision inventory.
function pineRows(groups){
 const bins=[];
 for(const g of groups){
  const b=g.buf,dist=g.roadDistance,station=g.roadStation;
  if(!dist||!station)throw Error('Pine placement requires road coordinates');
  for(let j=0;j<station.length;j++){
   const i=j*8+7;
   // Four rows and 20 seed bits fit in one float without rounding up
   // across a cultivar boundary. Row zero is an impostor at every range.
   b[i]=Math.floor((b[i]%1)*1048576)/1048576;
   const d=Math.abs(dist[j]);
   if(station[j]<0||d>30)continue;
   const k=2*Math.floor(station[j]/7)+(dist[j]<0?1:0);
   const cell=bins[k]??=[];
   let row=cell.length;
   while(row&&cell[row-1].d>d)row--;
   if(row===4)continue;
   for(let a=Math.min(cell.length,3);a>row;a--)cell[a]=cell[a-1];
   cell[row]={d,b,i}
  }
 }
 for(const cell of bins)if(cell){
  for(let n=0;n<cell.length;n++){
   const {b,i}=cell[n];b[i]+=n+1
  }
 }
 // The vertex stream for the atlas still contains every tree. Only the
 // roadside strip stays in host memory for live crown culling.
 const forest=[];
 for(const g of groups){
  const b=g.buf;
  let count=0;
  for(let i=7;i<b.length;i+=8)if(b[i]>=1)count++;
  if(!count)continue;
  const buf=new Float32Array(count*8);
  let at=0;
  for(let i=0;i<b.length;i+=8)if(b[i+7]>=1){
   for(let a=0;a<8;a++)buf[at++]=b[i+a]
  }
  forest.push({x:g.x,z:g.z,buf})
 }
 return forest
}

// Keep this factor in sync with pineWeight in pines.wgsl. The first row
// stays in relief longer than the fourth. A seed offsets the handoff by
// up to 17 m on Ultra so a stand never changes all at once.
function pineReach(word){
 const rank=Math.floor(word);
 return rank?1-.05*(rank-1)-.109*((word*8)%1):0
}
function pineClusters(recipe){
 const src=recipe.parts,shape=Array.from({length:16},()=>[]);
 const block=pineBatchSize,cap=1024;
 // Four vec4s per part. The extra channel carries local exposure rather
 // than asking each pixel to trace dozens of neighbouring branches.
 const packed=new Float32Array(16*cap*16);
 let stride=0;
 for(let type=0;type<16;type++){
  const parts=[];
  for(let i=0;i<cap;i++){
   const j=(type*cap+i)*12;
   if(!src[j+3])break;
   const data=src.subarray(j,j+12);
   const height=.5*(data[1]+data[5]);
   const radial=Math.hypot(data[4],data[6]);
   const open=Math.min(1,radial/(.215-.154*height));
   // Only short interior shoots and fine wood lose coverage with range.
   // Trunk, terminal foliage and the lower outline always survive.
   const layer=data[11]===-2?2:data[11]>=0&&open<.53&&height<.922?1:0;
   parts.push({data,height,open,layer})
  }
  // Integrate sky occlusion through each variant once, from top to base.
  // The grid only exists during setup. Nearby spires leave narrow bright
  // gaps between whorls even when the impostor casts a solid shadow.
  const density=new Float32Array(96*96);
  parts.sort((a,b)=>b.height-a.height);
  for(const t of parts){
   const a=t.data,r=a[3]*146;
   const x0=48+a[0]*146,z0=48+a[2]*146,x1=48+a[4]*146,z1=48+a[6]*146;
   const mid=Math.floor(.36*x0+.64*x1)+96*Math.floor(.36*z0+.64*z1);
   t.exposure=.28+.72*Math.exp(-.4*density[mid]);
   if(a[11]<0)continue;
   const dx=x1-x0,dz=z1-z0,inv=1/Math.max(.001,dx*dx+dz*dz);
   const ox=Math.max(0,Math.floor(Math.min(x0,x1)-r)),ex=Math.min(95,Math.ceil(Math.max(x0,x1)+r));
   const oz=Math.max(0,Math.floor(Math.min(z0,z1)-r)),ez=Math.min(95,Math.ceil(Math.max(z0,z1)+r));
   for(let z=oz;z<=ez;z++)for(let x=ox;x<=ex;x++){
    const u=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)*inv));
    density[x+96*z]+=Math.max(0,1-((x-x0-dx*u)**2+(z-z0-dz*u)**2)/(r*r))
   }
  }
  parts.sort((a,b)=>a.layer-b.layer||a.height-b.height);
  const clusters=shape[type];
  // Whole groups come and go under a continuous dither. Pad only the last
  // group. A group crossing a layer boundary keeps the higher detail.
  for(let first=0;first<parts.length;first+=block){
   let lo=Infinity,hi=-Infinity,wide=0,sprayRadius=0;
   const base=type*cap+first;
   for(let k=0;k<block&&first+k<parts.length;k++){
    const part=parts[first+k],a=part.data,j=(base+k)*16;
    packed.set(a,j);
    packed.set([part.height,part.open,part.exposure,part.layer],j+12);
    const pad=a[3]*1.48+.004;
    if(a[11]>=0)sprayRadius=Math.max(sprayRadius,a[3]);
    lo=Math.min(lo,a[1]-pad,a[5]-pad);
    hi=Math.max(hi,a[1]+pad,a[5]+pad);
    wide=Math.max(wide,1.18*Math.max(Math.hypot(a[0],a[2]),Math.hypot(a[4],a[6]))+pad)
   }
   clusters.push({base,mid:(lo+hi)*.5,r:Math.hypot(wide,(hi-lo)*.5),layer:parts[first].layer,sprayRadius})
  }
  stride=Math.max(stride,clusters.length)
 }
 return {packed,shape,stride}
}

async function makePines(d,module,bindings,groups){
 const forest=pineRows(groups);
 const pip=await d.createRenderPipelineAsync({
  layout:'auto',label:'Pine distance fields',
  vertex:{module,entryPoint:'pineVS',buffers:[{arrayStride:8,stepMode:'instance',attributes:[
   {shaderLocation:0,format:'uint32',offset:0},{shaderLocation:1,format:'float32',offset:4}
  ]}]},
  fragment:{module,entryPoint:'pineFS',targets:[{format:'rgba16float'}]},
  primitive:{topology:'triangle-list',cullMode:'none'},
  depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:true}
 });
 const U=GPUBufferUsage,T=GPUTextureUsage;
 let stream,transforms,index,group,capacity=0,resources,shape,stride;
 function prepare(){
  const recipe=pineClusters(pineRecipes());
  shape=recipe.shape;stride=recipe.stride;
  const parts=d.createBuffer({size:recipe.packed.byteLength,usage:U.STORAGE|U.COPY_DST});
  d.queue.writeBuffer(parts,0,recipe.packed);
  const ids=new Uint16Array(pineBatchSize*6);
  for(let i=0;i<pineBatchSize;i++){
   const k=i*4;ids.set([k,k+1,k+2,k+2,k+1,k+3],i*6)
  }
  index=d.createBuffer({size:ids.byteLength,usage:U.INDEX|U.COPY_DST});
  d.queue.writeBuffer(index,0,ids);
  const brush=d.createTexture({size:[256,128,8],format:'rgba8unorm',mipLevelCount:8,usage:T.TEXTURE_BINDING|T.COPY_DST});
  let bytes=pineNeedles();
  for(let level=0;level<8;level++){
   const W=256>>level,H=128>>level;
   d.queue.writeTexture({texture:brush,mipLevel:level},bytes,{bytesPerRow:4*W,rowsPerImage:H},[W,H,8]);
   if(level===7)break;
   const next=new Uint8Array(bytes.length>>2);
   for(let y=0;y<H*4;y++)for(let x=0;x<W;x+=2){
    const a=(2*y*W+x)*4,b=a+4*W,o=2*(y*W+x);
    for(let i=0;i<4;i++){
     const sum=bytes[a+i]+bytes[a+4+i]+bytes[b+i]+bytes[b+4+i];
     next[o+i]=Math.min(255,Math.round(sum*(i===3?.264:.25)))
    }
   }
   bytes=next
  }
  resources=[{binding:26,resource:{buffer:parts}},{binding:27,resource:brush.createView({dimension:'2d-array'})}];
 }
 function link(){
  if(!transforms)return;
  const entries=[0,1,2,6,7,12,28,56].map(binding=>({binding,resource:bindings[binding]}));
  entries.push(...resources,{binding:36,resource:{buffer:transforms}});
  group=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries})
 }
 // All four roadside rows remain resident. At this density the entire
 // 20 km route needs less than 350 KiB of transforms. Scrolling through
 // a tile never allocates replacement GPU buffers or resends the poses.
 function install(){
  const count=forest.reduce((n,g)=>n+g.buf.length/8,0);
  if(count>65536)throw Error('Pine transforms exceed 16-bit keys');
  if(!count)return;
  const poses=new Float32Array(count*12);
  let id=0;
  for(const cell of forest){
   const b=cell.buf;
   const trees=cell.trees=[];
   for(let j=0;j<b.length;j+=8){
    const h=b[j+3],seed=b[j+7]%1,kind=4*b[j+6]+Math.floor(seed*4);
    trees.push({center:{x:b[j],y:b[j+1]+.48*h,z:b[j+2]},y:b[j+1],h,radius:.64*h,
     key:id<<16,blocks:shape[kind],distance:0,limit:pineReach(b[j+7]),reach:0});
    const i=id++*12,angle=b[j+5]*6.283185+seed*3.18,w=.41+.18*b[j+4],q=w*h*2;
    poses[i]=b[j];poses[i+1]=b[j+1];poses[i+2]=b[j+2];poses[i+3]=h;
    poses[i+4]=Math.cos(angle)*q;poses[i+5]=Math.sin(angle)*q;poses[i+6]=w;poses[i+7]=seed;
    const gain=.76+.63*b[j+5];
    poses[i+8]=(.89+.4*b[j+4])*gain;poses[i+9]=(.976+.091*b[j+4])*gain;
    poses[i+10]=(.987-.215*b[j+4])*gain;poses[i+11]=b[j+5]
   }
   cell.buf=null
  }
  transforms=d.createBuffer({size:poses.byteLength,usage:U.STORAGE|U.COPY_DST});
  d.queue.writeBuffer(transforms,0,poses,0,poses.length);
  link()
 }
 const near=[];
 let submitted=0,drawn=0,lastX=Infinity,lastZ=Infinity,lastRange=0,lastSlots=0,batch,opacity;
 function gather(x,z,range,slots){
  lastX=x;lastZ=z;lastRange=range;lastSlots=slots;
  near.length=0;
  const r=range+12;
  for(const cell of forest){
   if(Math.abs(cell.x-x)>128+r||Math.abs(cell.z-z)>128+r)continue;
   for(const t of cell.trees){
    const dx=t.center.x-x,dz=t.center.z-z;
    const d2=dx*dx+dz*dz,reach=range*t.limit;
    if(d2>(reach+12)*(reach+12))continue;
    t.distance=d2;t.reach=reach;
    near.push(t)
   }
  }
  near.sort((a,b)=>a.distance-b.distance);
  if(near.length*slots>capacity){
   capacity=Math.max(near.length*2,128)*slots;
   batch=new Uint32Array(capacity*stride*2);
   opacity=new Float32Array(batch.buffer);
   stream?.destroy();
   stream=d.createBuffer({size:batch.byteLength,usage:U.VERTEX|U.COPY_DST})
  }
 }
 const test={center:{x:0,y:0,z:0},radius:0};
 const fade=u=>u<=0?1:u>=1?0:1-u*u*(3-2*u);
 function draw(pass,eye,range,fr,angle=.445,forest=false,aerial=false){
  submitted=drawn=0;
  if(!(range>0))return 0;
  const slots=forest?4:1;
  if(lastSlots!==slots||lastRange!==range||(lastX-eye[0])**2+(lastZ-eye[2])**2>=100)gather(eye[0],eye[2],range,slots);
  let n=0;
  for(let j=0;j<near.length;j++){
   const t=near[j],a=t.center,dx=a.x-eye[0],dz=a.z-eye[2];
   // Keep gather() conservative in XZ even while the drone climbs.
   // The final test matches pineDistance() in both tree shaders.
   const dy=aerial?Math.max(0,t.y-eye[1],eye[1]-t.y-t.h):0;
   const d2=dx*dx+dz*dz+dy*dy;
   if(d2>=t.reach*t.reach)continue;
   const partial=fr?.classifySphere?fr.classifySphere(t):fr?(fr.intersectsSphere(t)?63:-1):0;
   if(partial<0)continue;
   const dist=Math.sqrt(d2),h=t.h,scaled=dist*Math.min(1,angle/.445)/h;
   // Finish tapering individual shoots before the atlas handoff, even
   // for the innermost reach of the fourth row. Match pineVS exactly.
   const forks=forest&&scaled<5.5&&dist<range*.49;
   const silhouette=fade((dist-t.reach)/(.245*range)+1);
   // At larger projected heights keep the sockets beneath the new
   // sprays. Otherwise the fine tips appear to float between tiers.
   const wood=forest?fade((scaled-3.15)/2.35):fade((scaled-1.52)/1.80);
   const inner=forest?fade((scaled-4.26)/3.14):fade((scaled-2.28)/2.45);
   const start=n;
   test.center.x=a.x;test.center.z=a.z;
   const blocks=t.blocks;
   for(let k=0;k<blocks.length;k++){
    const block=blocks[k],alpha=block.layer===0?1:block.layer===1?inner:wood;
    if(alpha===0)break;
    if(partial){
     test.center.y=t.y+block.mid*h;test.radius=(block.r+(forks?3*block.sprayRadius:0))*h;
     if(fr.classifySphere?fr.classifySphere(test,partial)<0:!fr.intersectsSphere(test))continue
    }
    batch[n++]=t.key|block.base;opacity[n++]=silhouette*alpha
    // 16 x 1024 parts use 14 bits. The two spare bits select a side
    // shoot on the same parent without allocating more tree transforms.
    if(forks&&block.sprayRadius){
     for(let shoot=1;shoot<=3;shoot++){
      batch[n++]=t.key|block.base|(shoot<<14);opacity[n++]=silhouette*alpha
     }
    }
   }
   if(n>start)submitted++
  }
  if(!n)return 0;
  drawn=n/2*pineBatchSize;
  d.queue.writeBuffer(stream,0,batch,0,n);
  pass.setPipeline(pip);pass.setBindGroup(0,group);pass.setVertexBuffer(0,stream);
  pass.setIndexBuffer(index,'uint16');pass.drawIndexed(6*pineBatchSize,n/2);
  return 1
 }
 prepare();install();
 return {draw,link,resources,get submitted(){return submitted},get parts(){return drawn}}
}
