// Resident soil is a set of pages, each at the same resolution as one
// terrain patch. Blades exist only inside the active footprint. Their
// integer identities come from the mountain grid, never the camera.
struct PlantRoot { a:vec4f,b:vec4f }
@group(0) @binding(44) var<storage,read> soilPages:array<u32>;
@group(0) @binding(45) var<storage,read> woodland:array<PlantRoot>;
@group(0) @binding(46) var<storage,read_write> blades:array<vec4u>;
@group(0) @binding(47) var<storage,read_write> botany:array<PlantRoot>;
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
// A world-space competition map. Each bin lists trunks and outcrops whose
// influence extends into the bin. A negative radius denotes mineral exposure.
@group(0) @binding(50) var<storage,read> influence:array<u32>;
struct Growth { density:f32,moisture:f32,roots:f32,alpine:f32,dry:f32,nearRock:bool }
fn pressureAt(xz:vec2f)->vec3f{
 let page=vec2i(floor(xz/64.))+vec2i(88,24);
 if(any(page<vec2i(0))||any(page>=vec2i(116,204))){return vec3f(0.);}
 let base=influence[page.y*116+page.x];
 if(base==0u){return vec3f(0.);}
 let ij=vec2u(fract(xz/64.)*8.);
 let tag=influence[base+ij.x+8u*ij.y];
 var tree=0.; var stone=0.;var nearRock=0.;
 for(var j=0u;j<(tag&255u);j++){
  let i=(tag>>8u)+3u*j;
  let delta=xz-bitcast<vec2f>(vec2u(influence[i],influence[i+1u]));
  let r=bitcast<f32>(influence[i+2u]);
  let q=dot(delta,delta)/(r*r);
  if(r<0.&&dot(delta,delta)<(.18-r)*(.18-r)){nearRock=1.;}
  if(q>=1.){continue;}
  if(r<0.){stone=max(stone,1.-smoothstep(.58,1.,q));}
  else{
   // Where two crowns overlap they compete for the same ground.
   let depletion=1.-smoothstep(.125,1.,q);
   tree+=depletion*(1.-tree);
  }
 }
 return vec3f(tree,stone,nearRock);
}
fn growthAt(xz:vec2f,altitude:f32,span:f32,grade:f32)->Growth{
 let block=pressureAt(xz);
 let basin=noise(xz*.047);
 let shelter=noise(xz*.235+basin);
 let fleck=noise(xz*1.73+shelter);
 let alpine=smoothstep(3380.,3830.,altitude+145.*(shelter-.5));
 let exposed=smoothstep(3700.,4110.,altitude+215.*(.52-basin));
 let competition=block.x;
 let water=sat(.16+.42*basin+.27*shelter+.15*fleck-.13*grade-.23*competition);
 let rough=noise(xz*3.47+vec2f(.71,.19));
 let road=smoothstep(5.42,6.17,span+.39*(rough-.5)+.27*(fleck-.5));
 let drying=smoothstep(.095,.37,water+.16*(shelter-.5));
 let pasture=smoothstep(.147,.307,.56*basin+.28*shelter+.16*fleck+.085*(rough-.5));
 // Root pressure sets a hard core and a ragged, thinning margin. Runoff
 // and local disturbance break up the edge well outside the trunk.
 let margin=smoothstep(.07,.72,competition);
 let damage=.59*(shelter-.5)+.66*(fleck-.5)+.32*(rough-.5);
 let room=(1.-smoothstep(.16,.90,competition+margin*damage))*(1.-smoothstep(.55,1.,competition));
 let vigor=(.69+.31*drying)*(.85+.15*fleck);
 let density=road*room*pasture*vigor*(1.-exposed)*(1.-block.y)*(1.-smoothstep(.85,2.65,grade));
 let dry=sat(.035+.65*(1.-smoothstep(.145,.555,water))+.24*alpine+.19*(rough-.52));
 return Growth(density,water,competition,alpine,dry,block.z>.5);
}
fn fieldReach()->f32{return array<f32,4>(112.,160.,224.,288.)[u32(C.optics.z)];}
fn appendPlant(root:PlantRoot,flower:bool){
 let j=atomicAdd(&ranges[6],1u);
 if(j<arrayLength(&botany)){
  botany[j]=root;
  if(flower){atomicAdd(&ranges[11],1u);}
 }else{
  atomicSub(&ranges[6],1u);atomicAdd(&ranges[10],1u);
 }
}
@compute @workgroup_size(64)
fn collectSprigs(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) i:u32){
 let batch=batches[group.x];
 if(i>=batch.y){return;}
 let plant=woodland[batch.x+i];
 if(!inLens(plant.a.xyz,plant.a.w+1.1,144.)){return;}
 let site=pressureAt(plant.a.xz);
 if(site.x<.82&&site.y<.5){appendPlant(plant,false);}
}
// Reserve contiguous slots once per fertile quarter-metre sample. Even
// on overflow no instance can exceed the capacity of the vertex buffer.
fn reserve(n:u32)->u32{
 let begin=atomicAdd(&ranges[1],n);
 let excess=min(n,begin+n-min(begin+n,arrayLength(&blades)));
 if(excess!=0u){
  atomicSub(&ranges[1],excess);atomicAdd(&ranges[10],excess);
 }
 return begin;
}
// The two paths share one root sequence. A zero height marks a rejected
// candidate. Keep the holes in the sequence so that distance always
// selects the same prefix, even next to a small boulder or tree root.
fn bladeRecord(cell:vec2f,shift:vec2f,key:u32,i:u32,stature:f32,dry:f32,boundary:bool)->vec4u{
 let seed=fieldHash(key+i*2137u+61u);
 let jitter=vec2f(f32(seed&255u),f32((seed>>8u)&255u))*(.048/255.);
 let offset=fract(shift+vec2f(.754877666,.569840296)*f32(i)+jitter);
 let xz=cell+offset*.25;
 let b=bedAt(xz);
 if(boundary){
  if(b.span<5.48||dot(b.slope,b.slope)>2.75){return vec4u(0);}
  let nearby=pressureAt(xz);
  if(nearby.x>.999||nearby.y>.55){return vec4u(0);}
 }
 let height=stature*(.59+.71*f32(seed>>16u)/65536.);
 let bits=pack4x8unorm(vec4f(height,dry,f32(seed&255u)/255.,f32((seed>>8u)&255u)/255.));
 return vec4u(bitcast<vec3u>(vec3f(xz.x,b.y-.016,xz.y)),bits);
}
fn flowerRecord(cell:vec2f,key:u32,site:Growth,stature:f32)->PlantRoot{
 let xz=cell+vec2f(fieldRnd(key+41u),fieldRnd(key+42u))*.25;
 let b=bedAt(xz);let foot=pressureAt(xz);
 if(b.span<5.56||foot.x>.77||foot.y>.1){return PlantRoot();}
 let h=stature*(1.26+.64*fieldRnd(key+44u));
 let colony=noise((cell+vec2f(.125))*.28+vec2f(4.69,17.1));
 return PlantRoot(vec4f(xz.x,b.y-.019,xz.y,h),vec4f(-.01-fieldRnd(key+45u),site.dry,7.,colony));
}
fn flowerChance(climate:vec2f,site:Growth)->f32{
 if(site.roots>.54||site.alpine>.91){return 0.;}
 let colony=noise(climate*.28+vec2f(4.69,17.1));
 return (.069+.548*smoothstep(.45,.83,colony))*smoothstep(.18,.52,site.moisture)*site.density;
}
fn plantHeight(climate:vec2f,bed:BedSample,site:Growth)->f32{
 let fringe=smoothstep(5.48,6.34,bed.span);
 return (.142+.303*site.moisture+.111*(noise(climate*1.19)-.5))
           *(.47+.53*fringe)*(1.-.48*site.alpine)*(.56+.44*site.density);
}
fn fringeCell(site:Growth,bed:BedSample,grade:f32)->bool{
 return site.nearRock||bed.span<5.85||site.roots>.3||grade>.91||site.density<.63;
}
struct Plot{
 id:vec2i, key:u32, u:f32, bed:BedSample, d:f32, population:f32
}
var<workgroup> tileActive:u32;
fn findPlot(g:vec3u,v:vec3u,grid:vec3u)->Plot{
 let center=(floor(C.eye.xz*.5)+vec2f(g.xy)-vec2f(grid.xy)*.5)*2.+1.;
 let reach=fieldReach();
 if(v.x+v.y==0u){
  let bed=bedAt(center);
  let mid=vec3f(center.x,bed.y,center.y);
  tileActive=select(0u,1u,bed.y<4220.&&bed.span>3.42&&inLens(mid,5.,reach+5.));
 }
 workgroupBarrier();
 if(tileActive==0u){return Plot();}
 let id=vec2i(center*4.)-4+vec2i(v.xy);
 let key=fieldHash((u32(id.x)*1836311903u)^(u32(id.y)*2971215073u));
 let u=fieldRnd(key);
 let climate=vec2f(id)*.25+vec2f(.125);
 let bed=bedAt(climate);
 let p=vec3f(climate.x,bed.y,climate.y);
 if(bed.span<5.33||!inLens(p,1.25,reach)){return Plot();}
 let d=length(C.eye.xyz-p);
 let tier=u32(C.optics.z);
 let rate=array<f32,4>(.28,.56,1.,1.52)[tier];
 let fade=1.-smoothstep(reach*.77,reach,d);
 let population=(2200./(1.+pow(d/12.,2.65))+26./(1.+d*d/11664.))*rate*fade/16.;
 if(population<u){return Plot();}
 return Plot(id,key,u,bed,d,population);
}
fn emitBlade(record:vec4u,boundary:bool,index:u32){
 if(record.w==0u){return;}
 var j=index;
 if(boundary){j=reserve(1u);}
 if(j<arrayLength(&blades)){blades[j]=record;}
}
@compute @workgroup_size(8,8)
fn sow(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_id) v:vec3u,
      @builtin(num_workgroups) grid:vec3u){
 let a=findPlot(g,v,grid);
 if(a.population<=0.){return;}
 let cell=vec2f(a.id)*.25;let climate=cell+.125;
 let grade=dot(a.bed.slope,a.bed.slope);
 let site=growthAt(climate,a.bed.y,a.bed.span,grade);
 let count=select(0u,u32(floor(site.density*a.population+1.-a.u)),site.density>0.);
 if(count==0u||site.density<=0.){return;}
 let stature=plantHeight(climate,a.bed,site);
 let shift=vec2f(fieldRnd(a.key+1u),fieldRnd(a.key+2u));
 let boundary=fringeCell(site,a.bed,grade);
 var first=0u;
 if(!boundary){first=reserve(count);}
 for(var i=0u;i<count;i++){
  emitBlade(bladeRecord(cell,shift,a.key,i,stature,site.dry,boundary),boundary,first+i);
 }
 if(a.d<=105.&&fieldRnd(a.key+40u)<flowerChance(climate,site)*(1.-smoothstep(63.,105.,a.d))){
  let fl=flowerRecord(cell,a.key,site,stature);
  if(fl.a.w>0.){appendPlant(fl,true);}
 }
}

// A world-addressed directory points into two append-only banks. Each
// plot has a unique slot in this dispatch. A bank can be overwritten
// only after its generation expires, before the next dispatch begins.
// A plot owns its span exclusively. No CPU readback decides visibility.
struct Nursery { used:atomic<u32>, epoch:u32 }
@group(0) @binding(52) var<storage,read_write> meadowRoots:array<vec4u>;
@group(0) @binding(53) var<storage,read_write> plots:array<vec2u>;
@group(0) @binding(54) var<storage,read_write> nursery:Nursery;
@compute @workgroup_size(1)
fn turnNursery(){
 if(nursery.epoch==0u||atomicLoad(&nursery.used)>=arrayLength(&meadowRoots)*3u/8u){
  nursery.epoch++;
  atomicStore(&nursery.used,0u);
 }
}
@compute @workgroup_size(8,8)
fn sowResident(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_id) v:vec3u,
               @builtin(num_workgroups) grid:vec3u){
 let a=findPlot(g,v,grid);
 if(a.population<=0.){return;}
 let side=grid.x*8u;
 let ij=vec2u(a.id+vec2i(1048576))%vec2u(side);
 let slot=ij.x+ij.y*side;
 let page=plots[slot];
 let epoch=nursery.epoch;
 // The mountain spans fewer than 65,536 quarter-metre cells per axis.
 let tag=(u32(a.id.x)&65535u)|(u32(a.id.y)<<16u);
 var priorCount=0u;var room=0u;
 let old=page.x;
 let drawFlower=fieldRnd(a.key+40u);
 let fade=1.-smoothstep(63.,105.,a.d);
 if(page.y!=0u&&epoch-page.y<=1u){
  let hdr=meadowRoots[old];
  if(hdr.x==tag){
   let density=bitcast<f32>(hdr.y);
   let count=select(0u,u32(floor(density*a.population+1.-a.u)),density>0.);
   room=hdr.z>>17u;
   priorCount=hdr.z&65535u;
   if(count<=priorCount){
    atomicAdd(&ranges[13],1u);
    if(count==0u){return;}
    let holes=(hdr.z&65536u)!=0u;
    var first=0u;
    if(!holes){first=reserve(count);}
    for(var i=0u;i<count;i++){emitBlade(meadowRoots[old+1u+i],holes,first+i);}
    if(drawFlower<bitcast<f32>(hdr.w)*fade){
     let f=old+1u+priorCount;
     appendPlant(PlantRoot(bitcast<vec4f>(meadowRoots[f]),bitcast<vec4f>(meadowRoots[f+1u])),true);
    }
    return;
   }
  }
 }
 let cell=vec2f(a.id)*.25;let climate=cell+.125;
 let grade=dot(a.bed.slope,a.bed.slope);
 let site=growthAt(climate,a.bed.y,a.bed.span,grade);
 let count=select(0u,u32(floor(site.density*a.population+1.-a.u)),site.density>0.);
 let stature=plantHeight(climate,a.bed,site);
 let shift=vec2f(fieldRnd(a.key+1u),fieldRnd(a.key+2u));
 let boundary=fringeCell(site,a.bed,grade);
 var chance=flowerChance(climate,site);
 var fl=PlantRoot();
 if(drawFlower<chance){
  fl=flowerRecord(cell,a.key,site,stature);
  if(fl.a.w<=0.){chance=0.;}
 }else{chance=0.;}
 let bank=arrayLength(&meadowRoots)/2u;
 // Leave space for the next few metres of motion. A growing prefix
 // uses its existing span until that plot needs a larger allocation.
 let extend=room>0u&&count<=room;
 var start=old;
 var save=true;
 if(!extend){
  room=count+(count>>2u);
  let need=1u+room+select(0u,2u,chance>0.);
  let offset=atomicAdd(&nursery.used,need);
  save=offset+need<=bank;
  start=offset+(epoch&1u)*bank;
 }
 atomicAdd(&ranges[12],1u);
 atomicAdd(&ranges[14],count-priorCount);
 if(save){
  meadowRoots[start]=vec4u(tag,bitcast<u32>(site.density),count|select(0u,65536u,boundary)|(room<<17u),bitcast<u32>(chance));
  if(!extend){plots[slot]=vec2u(start,epoch);}
 }else{atomicAdd(&ranges[15],1u);}
 // If the lens gets closer, only extend the old population. If the
 // bank fills, render uncached misses directly with the same seed.
 var first=0u;
 if(count>0u&&!boundary){first=reserve(count);}
 for(var i=0u;i<count;i++){
  var rec:vec4u;
  if(i<priorCount){rec=meadowRoots[old+1u+i];}
  else{rec=bladeRecord(cell,shift,a.key,i,stature,site.dry,boundary);}
  if(save&&(!extend||i>=priorCount)){meadowRoots[start+1u+i]=rec;}
  emitBlade(rec,boundary,first+i);
 }
 if(chance>0.){
  let f=start+1u+count;
  if(save){meadowRoots[f]=bitcast<vec4u>(fl.a);meadowRoots[f+1u]=bitcast<vec4u>(fl.b);}
  if(count>0u&&drawFlower<chance*fade){appendPlant(fl,true);}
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
  let diameter=.034+.034*fract(seed*79.)+.001*max(0.,length(p-C.eye.xyz)-14.);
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
 return GrassV(worldClip(pos),pos,pigment,normal,vec3f(light,root.b.y,signSide));
}
// Share topology with flowers for young pines and sage. Opposing layers
// grow at distinct heights around the main stalk, each with its own bend.
fn woody(root:Inst,k:u32,v:u32,s:f32)->GrassV{
 let seed=root.b.x;let pine=root.b.z>7.5;let p=root.a.xyz;
 let t=C.eye.w;
 let d=length(p-C.eye.xyz);
 let h=root.a.w*(1.-smoothstep(102.,144.,d));
 let lane=f32(k);
 let q=fieldRnd(u32(611431.*seed)+k*234u);
 let ang=root.b.w+2.39996*lane+.55*q;
 let dir=vec3f(cos(ang),0.,sin(ang));
 let side=vec3f(-dir.z,0.,dir.x);
 let signSide=select(-1.,1.,v%2u>0u)*select(1.,0.,v==6u);
 let stem=k==0u;
 let baseY=select(.04,.14+.061*lane,pine);
 let tier=select(.06+.019*lane,.11+(1.-baseY)*.21,pine);
 let start=select(baseY,0.,stem);
 let top=select(select(.52+.45*q,baseY+tier,pine),1.,stem);
 let y=mix(start,top,s);
 let r=select(select(.16+.37*q,.39*(1.-baseY),pine),0.,stem);
 let spread=r*s*(1.38-.38*s);
 let sway=vec3f(.86,0.,.48)*(.057*sin(.58*p.x+.41*p.z-1.6*t)+.019*sin(11.*seed+t*1.7));
 let wide=select((.026+.073*sin(3.07*s))*(.81+.35*q),.024*(1.-.81*s),stem);
 let widthDir=select(side,normalize(vec3f(C.aim.z,0.,-C.aim.x)+vec3f(.00001)),stem);
 let pos=p+h*(dir*spread+sway*y*y+vec3f(0.,y,0.)+widthDir*wide*signSide);
 let pigment=select(mix(vec3f(.054,.082,.025),vec3f(.195,.224,.079),.45*q+.55*seed),
                    mix(vec3f(.014,.041,.022),vec3f(.088,.144,.039),q),pine);
 let col=select(pigment*(.63+.51*s),vec3f(.069,.041,.017),stem);
 return GrassV(worldClip(pos),pos,col,normalize(dir*.6+side*signSide*.76+vec3f(0,.51,0)),vec3f(y,root.b.y,signSide));
}
@vertex fn botanyVS(root:Inst,@builtin(vertex_index)i:u32)->GrassV{
 let k=i/7u;let v=i%7u;let s=f32(v/2u)/3.;
 if(root.b.x<0.){return bloom(root,k,v,s);}
 return woody(root,k,v,s);
}
// Exactly one root/instance, three curved spans and a tapered tip. Density
// is reduced by retaining a prefix of each world sequence at longer ranges.
@vertex fn grassVS(@location(0) blade:vec4u,@builtin(vertex_index)v:u32)->GrassV{
 let base=bitcast<vec3f>(blade.xyz);
 let traits=unpack4x8unorm(blade.w);
 let s=f32(v/2u)/3.;let h=s*(1.32-.32*s);
 let seed=traits.z;let arch=traits.w;let dry=traits.y;let plant=traits.x;
 let angle=6.28318*seed;
 let dir=vec2f(cos(angle),sin(angle));
 let seedHead=arch>.971&&seed>.5;
 let time=C.eye.w;
 let front=dot(base.xz,vec2f(.58,.41))-1.6*time;
 let gust=sin(front)+.53*sin(1.47*front+.73*base.z-.38*time);
 let wake=base-C.body.xyz;
 let dsq=dot(wake.xz,wake.xz);
 let slip=1.-smoothstep(2.,22.,dsq);
 let outward=wake.xz*inverseSqrt(dsq+.1);
 let wind=vec2f(.86,.49)*(.135*gust+.047*sin(seed*17.+3.7*time))+
    outward*(slip*smoothstep(3.,25.,abs(C.extra.y))*.89);
 let lean=dir*(.14+.71*arch*arch)+wind*(.69+.44*seed);
 let bent=select(lean,wind*.86,seedHead);
 let curve=bent*s*s*plant;
 let y=h*plant*select(1.,1.32,seedHead)-.22*plant*s*s*dot(bent,bent);
 let mid=base+vec3f(curve.x,y,curve.y);
 let toEye=C.eye.xyz-mid;
 let distanceM=length(toEye);
 let side=vec2f(-dir.y,dir.x);
 let eyeSide=normalize(vec2f(toEye.z,-toEye.x)+vec2f(.0001));
 let right=normalize(mix(select(-side,side,dot(side,eyeSide)>0.),eyeSide,.47));
 let span=select(-1.,1.,v%2u>0u)*select(1.,0.,v==6u);
 // Compensate for sub-pixel blades as the sampling density falls off.
 // Every blade retains an independent root, length, heading and tip.
 let width=(.0025+.0038*arch+.0018*seed+min(.051,.00036*max(distanceM-6.,0.)))*(1.-.73*s*s);
 let head=select(1.,select(.49,1.39,v>=4u),seedHead);
 let w=width*span*head;
 let pos=mid+vec3f(right.x*w,0.,right.y*w);
 let normal=normalize(vec3f(dir.x+.41*span*right.x,.26+.66*s,dir.y+.41*span*right.y));
 let yellow=sat(dry+.29*(seed-.49)+.053*h*h);
 let green=mix(vec3f(.012,.044,.006),vec3f(.079,.176,.026),.56*seed+.44*arch);
 let straw=mix(vec3f(.212,.146,.032),vec3f(.38,.302,.085),seed);
 var tint=mix(green,straw,yellow);
 if(seedHead&&v>=4u){tint=mix(tint,vec3f(.44,.327,.127),.72);}
 return GrassV(worldClip(pos),pos,tint,normal,vec3f(h,dry,span));
}
@fragment fn grassFS(v:GrassV)->@location(0) vec4f{
 let h=v.traits.x;
 let ray=v.pos-C.eye.xyz;
 let d=normalize(ray);
 var n=normalize(v.normal);
 if(dot(n,d)>0.){n=normalize(vec3f(-n.x,.81*n.y,-n.z));}
 let vis=sunVisibility(v.pos,vec3f(0,1,0),1);
 // Once a blade is subpixel, integrate its foot and lit tip. The
 // close-up root shadow alone would turn distant alpine turf black.
 let tiny=smoothstep(16.,76.,length(ray))*smoothstep(3360.,3690.,v.pos.y);
 n=normalize(mix(n,vec3f(0.,1.,0.),tiny*.57));
 let ao=mix(.21+.79*smoothstep(.04,.88,h),.84,tiny);
 let rib=1.-abs(v.traits.z);
 let pigment=mix(v.colour*(.66+.4*h+.13*rib+.045*cos(rib*27.)),vec3f(.211,.185,.078),.44*tiny);
 var c=gradeLight(pigment,n,ao,vis);
 if(C.sunOffset.w>.5){
  c+=leafTransmission(d,n,1.23-.55*h,v.traits.y,ao*vis)*(.235+.54*sqrt(pigment));
 }
 let gloss=pow(sat(dot(reflect(d,n),C.sun.xyz)),18.);
 c+=C.beam.rgb*gloss*.052*h*h*vis;
 return vec4f(fog(c,length(ray),d),1.);
}
