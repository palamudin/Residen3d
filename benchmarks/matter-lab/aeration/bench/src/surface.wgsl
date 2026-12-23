// Foam film, screen tile binning and optical resolve. Linear HDR until final output.
@group(0) @binding(1) var state:texture_2d<f32>;
@group(0) @binding(2) var bubbles:texture_2d<f32>;
@group(0) @binding(3) var tex:sampler;
@group(0) @binding(4) var<storage,read_write> caps:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> tiles:array<atomic<u32>>;
@group(0) @binding(6) var film:texture_2d<f32>;
@group(0) @binding(7) var glass:texture_2d<f32>;
@group(0) @binding(8) var<storage,read_write> metrics:array<atomic<u32>>;
fn mlState(xz:vec2f)->vec4f{
 return textureSampleLevel(state,tex,.5*xz+.5,0.);
}
fn h(f:vec4f)->f32{
 return f.w+(.003+.004*(1.-u.medium.y))*f.x;
}
fn getHeight(p:vec2f)->f32{
 let q=p*16.;
 let a=u.frame.z;
 return h(mlState(p))+.0016*(sin(q.x+1.7*q.y+a)+.36*sin(3.7*q.y-q.x-a*2.));
}
fn index4(p:vec2u)->u32{return 4u*(p.x+p.y*((u32(u.frame.x)+7u)>>3u));}
@compute @workgroup_size(128)
fn classify(@builtin(global_invocation_id) gid:vec3u){
 let i=gid.x;
 let grid=vec2f(f32(i%128u),f32(i/128u))-64.;
 let shift=vec2f(f32(u.sim.y%379u),f32(u.sim.y%149u));
 let rand=mlRand(grid+shift);
 let r2=mlRand(grid.yx+shift.yx+107.);
 let time=u.frame.z;
 let age=fract(time*(.043+.062*rand.y)/(.38+u.medium.w)+r2.x);
 let pulse=smoothstep(0.,.11,age)*(1.-smoothstep(.973,1.,age));
 let scale=clamp(u.style.y,.54,1.45);
 let spacing=.037*scale;
 var xz=(grid+rand.xy)*spacing;
 xz+=.025*vec2f(sin(xz.y*9.+time*.78),cos(xz.x*11.-time*.7));
 xz+=.004*sin(r2.xy*9.+time*.5);
 let f=mlState(xz);
 let dose=smoothstep(.012,.45,f.x+.13*(r2.z-.5))*smoothstep(.011,.081,f.x);
 let reach=(.11+.42*rand.z*rand.z+.52*pow(rand.z,13.))*(.65+.64*u.medium.y);
 // At the 48 mm/unit reference scale the water cap diameter
 // cannot exceed 1.8 mm. Soap remains the large-film control.
 let soap=u.sim.z==2u;
 let freshwater=min(.5*1.8/48.,spacing*reach*.42);
 let radius=select(freshwater,spacing*reach,soap)*pulse*dose;
 let center=vec3f(xz.x,getHeight(xz)+radius*(.24+.30*r2.y),xz.y);
 let px=project(center);
 let rp=radius*u.frame.x/u.eye.w;
 let w=u.frame.xy;
 if(rp<1.4||any(px<vec2f(-rp))||any(px>=w+rp)){return;}
 caps[i]=vec4f(center,radius);
 atomicAdd(&metrics[0],1u);
 let lo=vec2u(max(vec2f(0.),floor((px-1.12*rp-1.)*.125)));
 let hi=vec2u(min(floor((w-1.)*.125),floor((px+1.12*rp+1.)*.125)));
 let depth=dot(center-u.eye.xyz,u.view.xyz)+radius*.95;
 // 18 bits near-first, 14-bit stable index. Four descending ranks.
 let key=(u32(clamp(131072.+depth*32000.,1.,262143.))<<14u)|i;
 for(var y=lo.y;y<=hi.y;y++){
   for(var x=lo.x;x<=hi.x;x++){
     let b=index4(vec2u(x,y));
     var v=key;
     for(var k=0u;k<4u;k++){
       let old=atomicMax(&tiles[b+k],v);
       v=min(v,old); if(v==0u){break;}
     }
     if(v!=0u){atomicAdd(&metrics[1],1u);}
   }
 }
}
@vertex fn fullscreen(@builtin(vertex_index) id:u32)->@builtin(position)vec4f{
 return vec4f(f32((id<<1u)&2u)*2.-1.,f32(id&2u)*2.-1.,0.,1.);
}
fn mlThrough(p:vec2f)->vec4f{
 return textureSampleLevel(bubbles,tex,clamp(p,vec2f(0.),vec2f(1.)),0.);
}
fn mlPool(p:vec2f,t:f32)->vec3f{
 let a=mlNoise(p*2.4+vec2f(t*.054,0.));
 let b=mlNoise(p*5.+a*.46+vec2f(.04*t,.03*t));
 let c=mlNoise(p*11.-b*.3+vec2f(0.,-.08*t));
 let sun=clamp(.05+.39*a+.43*b+.17*c-.21*p.y-.085*p.x,0.,1.);
 let base=mix(vec3f(.0007,.010,.025),vec3f(.009,.205,.212),sun*sun);
 return base;
}
@fragment fn shade(@builtin(position) ip:vec4f)->@location(0)vec4f{
 let point=unproject(ip.xy);let V=u.view.xyz;let L=keyLight();
 let uv=ip.xy/u.frame.xy;
 let t=u.frame.z;
 if(u.style.x==2.){
   let dep=max(0.,-point.y);
   let sky=exp(-4.6*dep);
   let ray=point.x-.4*point.y+.04*sin(point.y*5.+t*.21);
   let shafts=mlNoise(vec2f(14.*ray,.34*t))*.6+.4*mlNoise(vec2f(ray*43.,t*.42));
   let water=mix(vec3f(.001,.006,.019),vec3f(.009,.215,.28),sky*(.46+.86*shafts));
   let air=mlThrough(uv);
   return vec4f(water*(1.-air.a)+air.rgb,1.);
 }
 let inc=1./max(.22,V.y);
 let pixel=u.eye.w/u.frame.x;
 let slope=V.xz*inc;
 let flat=point.xz-point.y*slope;
 var p=flat+getHeight(flat)*slope;
 p=flat+getHeight(p)*slope;
 let f=mlState(p);
 if(u.style.x==3.){
   var map=mix(vec3f(.004,.011,.037),vec3f(.007,.44,.52),smoothstep(0.,.55,f.r));
   map=mix(map,vec3f(1.1,1.4,.59),smoothstep(.48,1.,f.r));
   return vec4f(map+vec3f(.3,.11,.04)*f.b,1.);
 }
 let dx=vec2f(max(.0039,pixel),0.);
 let grad=vec2f(getHeight(p+dx)-getHeight(p-dx),getHeight(p+dx.yx)-getHeight(p-dx.yx));
 let n=normalize(vec3f(-grad.x,2.*dx.x,-grad.y));
 let look=clamp(dot(n,V),0.,1.);
 let mir=reflect(-V,n);
 let refr=refract(-V,n,1./1.333);
 let fres=textureLoad(glass,vec2i(i32(511.*look),0),0).w;
 let sky=mlLights(mir,L,.05);
 let optical=p+refr.xz*.16;
 var water=mlPool(optical,t);
 let slide=vec2f(dot(n,u.right.xyz),-dot(n-vec3f(0,1,0),u.up.xyz));
 let b=mlThrough(uv-.021*slide);
 water=water*(1.-b.a*.80)+b.rgb*.74;
 water=mix(water,sky/(1.+sky*.32)*.55,min(1.,.85*fres));
 let shadow=mlState(p+L.xz*.024);
 water*=1.-.55*shadow.r;
 if(u.style.x==1.){water=vec3f(.001,.003,.007);}
 let offset=f32(u.sim.y%112u)*.173;
 let pitch=u.style.y*select(.85*25./48.,1.,u.sim.z==2u);
 let r=mlFoam(p/pitch+offset,pixel*sqrt(inc)/pitch,t,f.rgb,n,V,L,vec2f(u.style.z,u.up.w),water);
 return vec4f(r,1.);
}

// Reuse the same background for all transmissions, with the angular
// deflection from every cap in front of it and one RGB dispersion offset.
fn backdrop(px:vec2f)->vec3f {
 let q=clamp(px,vec2f(.5),u.frame.xy-.51);
 return textureSampleLevel(film,tex,q/u.frame.xy,0.).rgb;
}
fn mlTrace(px:vec2f)->vec3f {
 var sum=vec3f(0.);var transmission=vec3f(1.);
 var screen=px;
 let k=index4(vec2u(px)>>vec2u(3));
 let V=u.view.xyz;let L=keyLight();
 let aa=u.eye.w/u.frame.x;
 for(var j=0u;j<4u;j++){
   let id=atomicLoad(&tiles[k+j]); if(id==0u){break;}
   let cap=caps[id&16383u];
   let p=unproject(screen);
   let q=p-cap.xyz;let dist=dot(V,q);
   let ray=q-dist*V;
   let r=cap.w;let s=dot(ray,ray)/(r*r);
   if(s>1.+aa/r){
     let rim=ray+L*r*.19;
     let len=dot(rim,rim)/(r*r);
     transmission*=.68+.32*smoothstep(.79,1.34,len);
     continue;
   }
   let mu=sqrt(max(0.,1.-s));
   let n=ray/r+mu*V;
   let hit=cap.xyz+n*r;
   let meniscus=(hit.y-cap.y)/r;
   let alpha=clamp((1.-sqrt(s))*r/aa+.5,0.,1.)*smoothstep(-.52,-.27,meniscus)
     *smoothstep(1.4,3.4,r/aa);
   if(alpha<.001){continue;}
   let optics=textureLoad(glass,vec2i(i32(511.*mu),0),0);
   let specDir=reflect(-V,n);
   let seed=fract(f32(id&16383u)*.917874);
   let rim=1.-mu;
   let thin=mlSpectral(175.+seed*356.+n.y*109.+sin(u.frame.z*.84+seed*19.)*38.,mu);
   let irid=mix(vec3f(1.),thin,u.style.z);
   let shininess=clamp(optics.w*2.*irid,vec3f(.005),vec3f(.94));
   let env=mlLights(specDir,L,.012+aa/r*.8);
   let ghost=mlLights(reflect(V,n),L,.045+aa/r);
   let contact=1.-smoothstep(-.32,-.09,meniscus);
   let border=exp(-abs(1.-s)*24.);
   let shade=vec3f(.31,.59,.65)*(.022+.05*max(0.,n.y)+.10*rim+contact*.36);
   let spec=(env+.24*ghost)*shininess+shade*(.64+.44*irid)+.34*border*vec3f(.78,.96,1.);
   sum+=transmission*alpha*spec;
   transmission*=mix(vec3f(1.),(1.-shininess)*(.18+.21*mu)*(1.-.6*contact),alpha);
   let offset=vec2f(dot(n,u.right.xyz),-dot(n,u.up.xyz));
   // A thin curved shell bends less than a solid water sphere.
   screen-=offset*(alpha*r/aa)*(.27+.71*optics.z);
 }
 var col=backdrop(screen);
 if(u.up.w>1.5 && length(screen-px)>.8){
   let shift=(screen-px)*.028;
   col=vec3f(backdrop(screen+shift).r,col.g,backdrop(screen-shift).b);
 }
 return sum+transmission*col;
}
fn display(c:vec3f)->vec3f{
 let x=max(vec3f(0.),c);
 let y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
 return pow(clamp(y,vec3f(0.),vec3f(1.)),vec3f(1./2.2));
}
@fragment fn compose(@builtin(position) ip:vec4f)->@location(0)vec4f{
 let uv=ip.xy/u.frame.xy;
 var col=vec3f(0.);
 if(u.style.x<1.5){col=mlTrace(ip.xy);}else{col=backdrop(ip.xy);}
 let vig=1.-.53*dot(uv-.5,uv-.5);
 let dither=(mlRand(ip.xy).r-.5)/255.;
 return vec4f(display(col*vig*u.view.w)+dither,1.);
}
