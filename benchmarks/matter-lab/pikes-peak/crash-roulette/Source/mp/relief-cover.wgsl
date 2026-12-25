// Optical relief on the existing signed 50 by 83.33 mm pressure ledger.
// Coordinates are measured in the banked road frame. local.y is relative
// to a whole 128 m block. Add its exact row only after splitting off the
// fraction, so that a camera rebase never drags the tread or the clods.
fn pressBasis(t:f32)->vec4f{
 return .5*vec4f(t*((2.-t)*t-1.),2.+t*t*(3.*t-5.),t*(1.+t*(4.-3.*t)),t*t*(t-1.));
}
fn pressSlope(t:f32)->vec4f{
 return .5*vec4f(-1.+4.*t-3.*t*t,t*(9.*t-10.),1.+8.*t-9.*t*t,t*(3.*t-2.));
}
fn pressCoord(q:vec2f)->vec2f{
 return vec2f(128.+clamp(q.x,-6.2,6.2)*20.,q.y*12.);
}
fn pressQuad(id:vec2f)->vec4f{
 let uv=(id+vec2f(0.,roadOrigin()*12.))/vec2f(256,4096);
 return (textureGather(0,roadSkin,sm,uv)*255.-128.)/127.;
}
// Return pressure and both derivatives in inverse metres. Clamp a
// reconstruction to its four enclosing values to avoid negative halos.
fn pressProfile(q:vec2f,foot:vec2f)->vec3f{
 let pos=pressCoord(q);
 let a=floor(pos);let t=pos-a;
 let lu=pressQuad(a);let ru=pressQuad(a+vec2f(2,0));
 let ld=pressQuad(a+vec2f(0,2));let rd=pressQuad(a+vec2f(2,2));
 let m=mat4x4f(vec4f(lu.wz,ru.wz),vec4f(lu.xy,ru.xy),vec4f(ld.wz,rd.wz),vec4f(ld.xy,rd.xy));
 let v=vec4f(lu.y,ru.x,ld.z,rd.w);
 let lo=min(min(v.x,v.y),min(v.z,v.w));let hi=max(max(v.x,v.y),max(v.z,v.w));
 let bx=pressBasis(t.x);let by=pressBasis(t.y);
 let row=bx*m;
 let value=dot(row,by);
 let grad=vec2f(dot(pressSlope(t.x)*m,by)*20.,dot(row,pressSlope(t.y))*12.);
 let bilinear=mix(mix(v.x,v.y,t.x),mix(v.z,v.w,t.x),t.y);
 let resolve=1.-smoothstep(.020,.085,max(foot.x,.60*foot.y));
 let attenuation=edgeWeight(q.x)*(1.-smoothstep(141.,164.,abs(q.y+roadOrigin()-C.extra.x)));
 let pressure=mix(bilinear,clamp(value,lo,hi),resolve);
 let gate=1.-smoothstep(.001,.047,abs(value-clamp(value,lo,hi)));
 return vec3f(pressure,grad*gate)*attenuation;
}
// Nonrepeating value and analytic slope of a bed of fines. Integral
// road frequencies keep large-station cell IDs exact in the high word.
fn clodField(p:vec2f,rate:vec2f,shift:vec2f)->vec3f{
 let k=p*rate+shift;let f=fract(k);
 let i=vec2i(floor(k))+vec2i(0,i32(roadOrigin()*rate.y));
 let a=sealedHash(i);let b=sealedHash(i+vec2i(1,0));
 let c=sealedHash(i+vec2i(0,1));let d=sealedHash(i+vec2i(1,1));
 let u=f*f*(3.-2.*f);let deriv=6.*rate*f*(1.-f);
 let ab=mix(a,b,u.x);let cd=mix(c,d,u.x);
 return vec3f(mix(ab,cd,u.y)-.5,deriv*vec2f(mix(b-a,d-c,u.y),cd-ab));
}
// Two grooves and alternating chevrons from the Matter Lab relief
// contact profile. The lateral coordinate follows a pressure moment,
// never a guessed wheel location. A broad skid loses block definition.
fn skinPrint(q:vec2f,foot:vec2f,cut:f32,dist:f32,wear:f32)->vec3f{
 let fidelity=smoothstep(.055,.35,cut)*(1.-smoothstep(11.,21.,dist));
 if(fidelity<.001||foot.x>.029){return vec3f(0);}
 let cell=pressCoord(q);let origin=floor(cell);
 var mass=vec2f(0);var moment=vec2f(0);var spread=vec2f(0);
 // Eight gathers recover two 16-column rows. Taper the outer two
 // columns smoothly as the window follows a fragment across the track.
 for(var i=-7;i<=7;i+=2){
  let v=max(pressQuad(origin+vec2f(f32(i),1.)),vec4f(0.));
  let x=(vec2f(f32(i-1),f32(i))-fract(cell.x))*.05;
  let fade=1.-smoothstep(vec2f(.29),vec2f(.35),abs(x));
  let p=v.wx*fade.x;let r=v.zy*fade.y;
  mass+=p+r;moment+=p*x.x+r*x.y;spread+=p*x.x*x.x+r*x.y*x.y;
 }
 let mean=moment/max(mass,vec2f(.001));
 let center=mix(mean.x,mean.y,fract(cell.y));
 let variance=max(spread/max(mass,vec2f(.001))-mean*mean,vec2f(0));
 let sigma=sqrt(mix(variance.x,variance.y,fract(cell.y)));
 let lock=smoothstep(.32,.78,min(mass.x,mass.y))*(1.-smoothstep(.078,.129,sigma));
 let radius=clamp(.088+.422*sigma,.098,.128);
 let u=-center/radius;
 let width=foot.x+min(1.,abs(mean.y-mean.x)*12.)*foot.y;
 let intact=(1.-smoothstep(.77,1.03,abs(u)))*fidelity*lock;
 let ax=abs(u)+wear*.055;
 let r=select(.254,.664,ax>.459);
 let across=.025+width*.51/radius;
 let line=1.-smoothstep(.047-across,.047+across,abs(ax-r));
 let side=sign(u);
 let phase=19.*fract(q.y)+1.06*ax+.215*u*u+select(0.,.237,u>0.)+wear*.095;
 let block=fract(phase+.5)-.5;
 let along=.033+.52*(foot.y*19.+width*10.);
 let web=(1.-smoothstep(.131-along,.131+along,abs(block)))*smoothstep(.045,.18,ax);
 let live=1.-smoothstep(.006,.024,width);
 let contact=line*live;let fin=web*(.76+.24*smoothstep(-.26,.03,wear))*(1.-smoothstep(.009,.030,foot.y))*live;
 let pattern=contact+fin-contact*fin;
 let edge=sign(ax-r)*side*contact*(1.-contact)*4.*(1.-fin);
 let rib=sign(block)*fin*(1.-fin)*4.*(1.-contact);
 return intact*vec3f(edge*.37+side*rib*.15,rib*.35,pattern);
}
struct RutRelief{
 stroke:f32,grade:vec2f,pack:f32,bank:f32,rim:f32,
 wall:f32,print:vec3f,lumps:f32,grain:f32,normal:vec2f,front:f32
}
fn readRut(q:vec2f,du:vec2f,dv:vec2f,dist:f32,substrate:vec4f,snow:bool)->RutRelief{
 let foot=sqrt(du*du+dv*dv);
 let far=max(foot.x,foot.y);
 let press=pressProfile(q,foot);let v=press.x;
 let g=press.yz;let mag=length(g);let dir=g/max(.001,mag);
 let pix=length(vec2f(dot(du,dir),dot(dv,dir)));
 let wide=1.-smoothstep(.037,.126,far);
 let small=1.-smoothstep(.005,.027,far);
 let fine=1.-smoothstep(.0017,.008,far);
 let a=clodField(q,vec2f(5,4),vec2f(1.7,5.6))*(1.-smoothstep(.074,.199,far));
 var b=vec3f(0.);
 if(wide>0.){b=clodField(q,vec2f(12,15),vec2f(a.x*.93,-.72*a.x));}
 var chips=vec3f(0.);
 if(small>0.){chips=clodField(q,select(vec2f(38,44),vec2f(23,62),snow),vec2f(.8*b.x,-.52*b.x));}
 // The smallest particles are resolved only under a close camera.
 // Use an analytic normal for their facets and fade before Nyquist.
 var dust=vec3f(0.);
 let close=1.-smoothstep(.0017,.0056,far);
 if(close>0.){
  dust=clodField(q,vec2f(91,107),.69*chips.xx+vec2f(.44,-.61)*b.xx)*close;
 }
 let wear=substrate.x-.52;
 let fracture=.75*a.x+.46*b.x*wide+.315*chips.x*small+wear*.42;
 let facets=.48+.52*(1.-smoothstep(.065,.25,abs(chips.x)));
 let tooth=chips.yz*.0041*small*facets+dust.yz*.0018+substrate.yz*(.7+.62*fine);
 let grit=.68*chips.x*small+.41*dust.x+1.15*wear+.72*(substrate.w-.56);
 let rimNoise=.007*b.x*wide+.008*chips.x*small+.006*wear+.003*dust.x;
 // Distance to the compacted shoulder in road metres. Filter normal
 // to the contour, so a long footprint along it cannot widen the wall.
 let span=select(.0046,.0034,snow)+.59*pix;
 let d=(v-.115)/max(3.2,mag)+rimNoise;
 let impressed=smoothstep(.003,.059,abs(v)+.016*mag);
 let face=1.-smoothstep(span*.22,span*1.57,abs(d));
 let edge=impressed*smoothstep(.85,4.1,mag)*(1.-smoothstep(.037,.092,pix));
 let compact=smoothstep(-span,span,d);
 let pack=mix(sat(v),compact*mix(sat(v),1.,select(.38,.56,snow)),.74*edge+.22*impressed);
 let bank=smoothstep(.006,.135,max(0.,-v)*(1.+.63*grit));
 let thrown=1.-smoothstep(.003+.47*pix,.025+.67*pix,abs(d+.012));
 let crest=thrown*edge;
 let scarp=face*edge;
 let intact=smoothstep(-.32,.17,fracture+.21*grit);
 let print=skinPrint(q,foot,v,dist,fracture)*mix(select(.09,.47,snow),1.,intact);
 let rough=(.46+.85*bank+.46*crest)*(1.-.65*pack);
 let chipsN=(tooth+.003*b.yz*wide)*rough;
 let wallGain=(.55+.45*sat(mag*.125))*(min(1.,.00475/span));
 let norm=chipsN+dir*wallGain*(.84*scarp-.41*crest)+print.xy;
 return RutRelief(v,g,pack,bank,crest,scarp,print,fracture,grit,norm,edge);
}
