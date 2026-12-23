// Resident soil is a set of pages, each at the same resolution as one
// terrain patch. Blades exist only inside the active footprint. Their
// integer identities come from the mountain grid, never the camera.
struct PlantRoot { a:vec4f,b:vec4f }
@group(0) @binding(44) var<storage,read> soilPages:array<u32>;
@group(0) @binding(45) var<storage,read> oldTufts:array<PlantRoot>;
@group(0) @binding(46) var<storage,read_write> stems:array<PlantRoot>;
@group(0) @binding(47) var<storage,read_write> clumps:array<PlantRoot>;
@group(0) @binding(48) var<storage,read_write> ranges:array<atomic<u32>>;
@group(0) @binding(49) var<storage,read> batches:array<vec2u>;

fn unpackSoil(k:u32)->vec4f{
 let a=soilPages[k];let b=soilPages[k+1];
 return vec4f(1024.+f32(a&2097151u)/512.,f32(a>>21u)/32.,
              1024.+f32(b&2097151u)/512.,f32(b>>21u)/1024.);
}
struct BedSample{y:f32,span:f32,slope:vec2f}
fn bedAt(xz:vec2f)->BedSample{
 let page=vec2i(floor(xz/64.))+vec2i(88,24);
 if(any(page<vec2i(0))||any(page>=vec2i(116,204))){return BedSample(0.,0.,vec2f(0.));}
 let tile=soilPages[page.y*116+page.x];
 let n=tile&63u;
 let p=fract(xz/64.)*f32(n);
 let upper=dot(fract(p),vec2f(1.))>1.;
 let ij=vec2u(floor(p))+select(vec2u(0),vec2u(1),upper);
 let step=select(2,-2,upper);
 let base=i32((tile>>6u)+2u*(ij.x+(n+1u)*ij.y));
 let a=unpackSoil(u32(base));
 let b=unpackSoil(u32(base+step))-a;let c=unpackSoil(u32(base+step*i32(n+1u)))-a;
 let uv=select(fract(p),1.-fract(p),upper);
 let q=a+uv.x*b+uv.y*c;
 let grad=f32(n)/64.*select(1.,-1.,upper);
 var y=q.x;
 var slope=vec2f(b.x,c.x)*grad;
 if(q.y<7.22){
  let lip=select(select(.14*(q.y-5.95)/.62,q.w*(q.y-5.95)/.4,q.y>=5.95),
                 mix(q.w,-.4,(q.y-6.35)/.87),q.y>=6.35);
  let shoulder=q.z+lip-.012*q.y;
  if(shoulder>y){
   let grade=select(select(.14/.62,q.w/.4,q.y>=5.95),(-.4-q.w)/.87,q.y>=6.35)-.012;
   slope=(vec2f(b.z,c.z)+grade*vec2f(b.y,c.y))*grad;
   y=shoulder;
  }
 }
 return BedSample(y,q.y,slope);
}
fn fieldHash(id:u32)->u32{
 var h=id*747796405u+2891336453u;
 h=(h^(h>>((h>>28u)+4u)))*277803737u;
 return h^(h>>22u);
}
fn fieldRnd(id:u32)->f32{return f32(fieldHash(id)>>8u)/16777216.;}
fn inLens(p:vec3f,margin:f32,reach:f32)->bool{
 let r=p-C.eye.xyz;
 let z=dot(r,C.aim.xyz);
 if(z< -margin||dot(r,r)>reach*reach){return false;}
 let edge=z*C.aim.w*vec2f(C.right.w,1.)+margin*(vec2f(C.right.w,1.)*C.aim.w+1.);
 return all(abs(vec2f(dot(r,C.right.xyz),dot(r,C.up.xyz)))<edge);
}
// Reserve slots in the indirect packets. Retain valid draw bounds even
// for a camera looking straight down through a stack of hairpins.
fn appendCard(root:PlantRoot){
 let j=atomicAdd(&ranges[6],1u);
 if(j<arrayLength(&clumps)){clumps[j]=root;}
 else{atomicSub(&ranges[6],1u);atomicAdd(&ranges[9],1u);}
}
@compute @workgroup_size(64)
fn collectSprigs(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) i:u32){
 let batch=batches[group.x];
 if(i>=batch.y){return;}
 let tuft=oldTufts[batch.x+i];
 if(inLens(tuft.a.xyz,tuft.a.w+1.1,157.)){appendCard(tuft);}
}
fn plantAt(root:PlantRoot){
 let j=atomicAdd(&ranges[1],1u);
 if(j<arrayLength(&stems)){
  stems[j]=root;
  if(root.b.x<0.){atomicAdd(&ranges[10],1u);}
 }else{atomicSub(&ranges[1],1u);atomicAdd(&ranges[9],1u);}
}
var<workgroup> tileActive:u32;
@compute @workgroup_size(8,8)
fn sow(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_id) v:vec3u){
 let center=(floor(C.eye.xz*.5)+vec2f(g.xy)-80.)*2.+1.;
 let r=distance(center,C.eye.xz);
 if(v.x+v.y==0u){
  let bed=bedAt(center);
  let mid=vec3f(center.x,bed.y,center.y);
  tileActive=select(0u,1u,r<158.&&bed.y<4190.&&bed.span>3.42&&inLens(mid,5.,162.));
 }
 workgroupBarrier();
 if(tileActive==0u){return;}
 let dense=C.optics.z>1.5;
 let horizon=select(27.,43.,dense);
 let id=vec2i(center*4.)-4+vec2i(v.xy);
 let key=fieldHash((u32(id.x)*1836311903u)^(u32(id.y)*2971215073u));
 let u=fieldRnd(key);let f=fieldRnd(key+1u);let a=fieldRnd(key+2u);
 // Nested samples keep the same plant alive across LOD boundaries.
 // Beyond the detailed region whole patches replace individual clumps.
 let retain=fieldRnd(key+3u);
 if(r>horizon+2.&&retain>.38){return;}
 if(r>75.&&retain>.15){return;}
 let xz=(vec2f(id)+vec2f(u,f)*.94+.03)*.25;
 let bed=bedAt(xz);
 let p=vec3f(xz.x,bed.y,xz.y);
 let dist=distance(p,C.eye.xyz);
 if(bed.span<5.53||!inLens(p,1.1,155.)){return;}
 let grade=dot(bed.slope,bed.slope);
 if(grade>1.85){return;}
 let fringe=smoothstep(5.49,6.23,bed.span+.19*(a-.5));
 let runoff=noise(xz*.064);
 let tuftGroup=noise(xz*.37+vec2f(.3*runoff));
 let tuft=noise(xz*1.31+vec2f(runoff,tuftGroup));
 let water=sat(.49*runoff+.33*tuftGroup+.18*tuft+.11*bed.slope.y-.105*grade);
 let high=smoothstep(3390.,3790.,bed.y+85.*(tuftGroup-.5));
 let bare=smoothstep(3640.,4150.,bed.y+205.*(.47-runoff));
 let coverage=(.21+.79*fringe)*(.19+.81*smoothstep(.075,.49,water))*(1.-bare);
 if(a>coverage){return;}
 let dry=sat(.07+.72*(1.-smoothstep(.19,.58,water))+.18*high+.17*(f-.5));
 let height=(.09+.28*water+.076*tuft)*(.65+.72*fieldRnd(key+7u))*(1.-.43*high)*(.47+.53*fringe);
 let bladeRatio=1.-smoothstep(horizon*.48,horizon,dist);
 let weight=fieldRnd(key+6u);
 if(dist<horizon&&weight<bladeRatio&& (dense||u>.32)){
  plantAt(PlantRoot(vec4f(p-vec3f(0,.032,0),height),vec4f(f,dry,bed.slope)));
  // Fine understory, thinned gradually with distance. Anchor the short
  // blades individually to the bank rather than tilting a long ribbon.
  let under=1.-smoothstep(4.,select(10.,16.,dense),dist);
  if(under>0.){
   for(var k=0u;k<select(1u,4u,dense);k++){
    let t=key+61u+7u*k;
    if(fieldRnd(t)>under){continue;}
    let q=(vec2f(id)+(.88*vec2f(fieldRnd(t+1u),fieldRnd(t+2u))+.06))*.25;
    let b=bedAt(q);
    if(b.span<5.53||dot(b.slope,b.slope)>1.85){continue;}
    let v=fieldRnd(t+3u);
    plantAt(PlantRoot(vec4f(q.x,b.y-.032,q.y,height*(.51+.4*v)),vec4f(v,dry*.82,b.slope)));
   }
  }
  // In moist pockets a second instance shares the indexed strip topology
  // with blades. Its negative seed identifies the flowering stems.
  if(high<.92&&water>.385&&tuft>.47&&fieldRnd(key+44u)<.164){
   let flowerH=height*(1.18+.55*fieldRnd(key+35u));
   plantAt(PlantRoot(vec4f(p-vec3f(0,.032,0),flowerH),vec4f(-.01-f,dry,bed.slope)));
  }
 }
 let factor=mix(.34,.078,smoothstep(32.,71.,dist));
 if(retain < factor*(1.-bladeRatio*select(.61,.85,dense))){
  let angle=fieldRnd(key+13u)*2.*PI;
  let gradeOnStrip=dot(vec2f(cos(angle),sin(angle)),bed.slope);
  let foot=p-vec3f(0,.038+.031*grade,0);
  let size=height*(1.21+.43*high);
  appendCard(PlantRoot(vec4f(foot,size),vec4f(f,dry,9.5+.25*gradeOnStrip,angle)));
 }
 // Patches of seed spikes and sparse, light-catching wildflowers.
 if(dist<64.&&f<.077&&water>.43&&tuft>.47&&high<.88&&weight>=bladeRatio){
  appendCard(PlantRoot(vec4f(p-vec3f(0,.028,0),height*1.22),vec4f(u,dry,7.,a*2.*PI)));
 }
}

struct GrassV{
 @builtin(position) clip:vec4f,@location(0) pos:vec3f,
 @location(1) colour:vec3f,@location(2) normal:vec3f,
 @location(3) traits:vec3f
}
// Four narrow leaves, a curved stalk, a pollen disc and six petals.
// Every span meets the wind-bent stalk at its own attachment point.
fn bloom(root:Inst,k:u32,v:u32,s:f32)->GrassV{
 let seed=-root.b.x;let height=root.a.w;
 let signSide=select(-1.,1.,v%2u>0u)*select(1.,0.,v==6u);
 let p=root.a.xyz;
 let t=C.eye.w;
 let wind=sin(dot(p.xz,vec2f(.58,.41))-1.6*t);
 let wake=p.xz-C.body.xz;let r=dot(wake,wake);
 let drift=vec2f(.86,.49)*(.17*wind+.115*(seed-.45))+
   wake*inverseSqrt(.12+r)*(.66*(1.-smoothstep(2.,22.,r))*smoothstep(3.,25.,abs(C.extra.y)));
 let stem=k==4u;let leaf=k<4u;
 let h=select(select(1.,s,stem),.16+.115*f32(k),leaf);
 var pos=p+vec3f(drift.x*h*h,h,drift.y*h*h)*height;
 let axis=normalize(vec3f(.34*sin(28.*seed),1.,.58*cos(seed*39.)));
 let equator=normalize(cross(axis,vec3f(0,0,1)));
 let phase=seed*31.+f32(k)*select(1.0472,2.39996,leaf);
 let out=cos(phase)*equator+sin(phase)*cross(axis,equator);
 let right=cross(out,axis);
 var pigment=vec3f(.052,.123,.014);
 var normal=axis;
 var light=h;
 if(stem){
  let side=normalize(cross(C.aim.xyz,vec3f(.001,1,0)));
  pos+=side*(signSide*.0031);
  normal=normalize(side*signSide+vec3f(0.,.6,0.)-C.aim.xyz);
 }else if(leaf){
  let bulge=sin(3.14159*s);
  pos+=height*(out*s*.243+axis*(.14*s+.068*bulge)+right*signSide*(.004+.043*bulge));
  normal=normalize(axis+right*signSide*.68+out*(s-.48));
  pigment*=.75+.52*s;
  light=h+.17*s;
 }else{
  let diameter=.035+.032*fract(seed*79.);
  if(k==5u){
   pos+=diameter*(equator*(.33*s-.165)+.14*signSide*cross(axis,equator)+axis*(.19-.36*abs(s-.5)));
   pigment=vec3f(.68,.24,.016);
  }else{
   let w=.031+.229*sin(2.68*s);
   pos+=diameter*(out*(.068+.47*s)+right*signSide*w+axis*(.21*s-.21*s*s+.057*signSide*signSide));
   normal=normalize(axis+out*(.37*s-.23)+right*signSide*.28);
   let species=noise(p.xz*.126)+.15*(seed-.47);
   pigment=select(select(vec3f(.82,.66,.42),vec3f(.77,.405,.021),species>.412),vec3f(.215,.159,.52),species>.705);
   pigment*=.55+.57*s;
  }
 }
 return GrassV(C.vp*vec4f(pos,1.),pos,pigment,normal,vec3f(light,root.b.y,signSide));
}
@vertex fn grassVS(root:Inst,@builtin(vertex_index)index:u32)->GrassV{
 // Twelve blades share a root sample. Three spans per blade and a single
 // tapered tip. A common wind front travels over species of varying stiffness.
 let k=index/7u;let v=index%7u;
 let s=f32(v/2u)/3.;let h=s*(1.32-.32*s);
 if(root.b.x<0.){return bloom(root,k,v,s);}
 let key=fieldHash(u32(root.b.x*16777216.)+k);
 let seed=fieldRnd(key);let arch=fieldRnd(key+1u);
 let angle=2.39996*f32(k)+root.b.x*6.28318+.61*seed;
 let dir=vec2f(cos(angle),sin(angle));
 let radius=sqrt((f32(k)+.5)/12.);
 let offset=dir*(radius*(.092+.064*arch));
 let base=root.a.xyz+vec3f(offset.x,dot(offset,root.b.zw),offset.y);
 let plant=root.a.w*(.79+.43*seed)*(.99-.24*radius*radius);
 let dry=root.b.y;
 let seedHead=k==0u&&seed>.64;
 let time=C.eye.w;
 let front=dot(base.xz,vec2f(.58,.41))-1.6*time;
 let gust=sin(front)+.53*sin(1.47*front+.73*base.z-.38*time);
 let wake=base-C.body.xyz;
 let dsq=dot(wake.xz,wake.xz);
 let slip=1.-smoothstep(2.,22.,dsq);
 let outward=wake.xz*inverseSqrt(dsq+.1);
 let wind=vec2f(.86,.49)*(.118*gust+.044*sin(seed*17.+3.7*time))+
    outward*(slip*smoothstep(3.,25.,abs(C.extra.y))*.89);
 let lean=dir*(.19+.66*radius*arch)+wind*(.82+.41*seed);
 let bent=select(lean,wind*.86,seedHead);
 let curve=bent*s*s*plant;
 let y=h*plant*select(1.,1.34,seedHead)-.22*plant*s*s*dot(bent,bent);
 let mid=base+vec3f(curve.x,y+.42*dot(root.b.zw,curve),curve.y);
 let toEye=C.eye.xyz-mid;
 let side=vec2f(-dir.y,dir.x);
 let eyeSide=normalize(vec2f(toEye.z,-toEye.x)+vec2f(.0001));
 let right=normalize(mix(select(-side,side,dot(side,eyeSide)>0.),eyeSide,.46));
 let span=select(-1.,1.,v%2u>0u)*select(1.,0.,v==6u);
 let width=(.0029+.0048*arch+.0027*radius)*(1.-.73*s*s)*(.9+.24*sin(seed*13.+s*7.));
 let head=select(1.,select(.46,1.37,v>=4u),seedHead);
 let w=width*span*head;
 let pos=mid+vec3f(right.x*w,0.,right.y*w);
 let normal=normalize(vec3f(dir.x+.41*span*right.x,.26+.66*s,dir.y+.41*span*right.y));
 let yellow=sat(dry+.24*(seed-.49)+.09*h*h);
 let green=mix(vec3f(.016,.056,.009),vec3f(.094,.207,.035),.56*seed+.44*arch);
 let straw=mix(vec3f(.212,.146,.032),vec3f(.38,.302,.085),seed);
 var tint=mix(green,straw,yellow);
 if(seedHead&&v>=4u){tint=mix(tint,vec3f(.44,.327,.127),.72);}
 return GrassV(C.vp*vec4f(pos,1.),pos,tint,normal,vec3f(h,dry,span));
}
@fragment fn grassFS(v:GrassV)->@location(0) vec4f{
 let h=v.traits.x;
 let ray=v.pos-C.eye.xyz;
 let d=normalize(ray);
 var n=normalize(v.normal);
 if(dot(n,d)>0.){n=normalize(vec3f(-n.x,.81*n.y,-n.z));}
 let vis=sunVisibility(v.pos,vec3f(0,1,0),1);
 let ao=.21+.79*smoothstep(.04,.88,h);
 let rib=1.-abs(v.traits.z);
 let pigment=v.colour*(.66+.4*h+.13*rib+.045*cos(rib*27.));
 var c=gradeLight(pigment,n,ao,vis);
 if(C.sunOffset.w>.5){
  c+=leafTransmission(d,n,1.23-.55*h,v.traits.y,ao*vis)*(.29+.57*sqrt(pigment));
 }
 let gloss=pow(sat(dot(reflect(d,n),C.sun.xyz)),18.);
 c+=C.beam.rgb*gloss*.052*h*h*vis;
 return vec4f(fog(c,length(ray),d),1.);
}
