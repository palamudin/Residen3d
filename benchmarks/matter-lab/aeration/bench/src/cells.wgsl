// Local SDF microstructure shared with the Wide Water free-surface pass.
// Units are arbitrary. One unit spans ~25 primary foam cells.
fn mlRand(q:vec2f)->vec3f{
  var p=fract(q.xyx*vec3f(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
fn mlNoise(x:vec2f)->f32{
  let q=floor(x);let a=fract(x);let w=a*a*(3.-2.*a);
  return mix(mix(mlRand(q).z,mlRand(q+vec2f(1,0)).z,w.x),
    mix(mlRand(q+vec2f(0,1)).z,mlRand(q+1.).z,w.x),w.y);
}
struct MlSite { v:vec2f, edge:f32, seed:f32, axis:vec2f }
fn mlNearest(p:vec2f)->MlSite{
  let cell=floor(p);let f=p-cell;
  var d=100.;var d2=100.;var v=vec2f(0.);var w=v;var seed=0.;
  for(var i=0;i<9;i++){
    let off=vec2f(f32(i%3-1),f32(i/3-1));
    let ofs=mlRand(cell+off);
    let r=f-off-(.10+.8*ofs.xy);
    // Power distance gives wide cells more area. The bisector's exact
    // signed distance is the difference divided by twice the site spacing.
    let k=dot(r,r)-.325*ofs.z*ofs.z;
    if(k<d){ d2=d;w=v;d=k;v=r;seed=ofs.z; }
    else if(k<d2){ d2=k;w=r; }
  }
  let dr=v-w;let inv=inverseSqrt(max(.0001,dot(dr,dr)));
  return MlSite(v,.5*(d2-d)*inv,seed,dr*inv);
}
fn mlLights(r:vec3f,L:vec3f,blur:f32)->vec3f{
  let side=normalize(vec3f(-L.z,0.,L.x)+vec3f(1e-5,0.,0.));
  let a=vec3f(dot(side,r),dot(cross(L,side),r),dot(L,r));
  let sky=smoothstep(-.18,.55,r.y);
  let room=mix(vec3f(.006,.023,.044),vec3f(.22,.47,.64),sky);
  let soft=smoothstep(.65,1.,a.z);
  let box=(1.-smoothstep(.105,.13+blur,abs(a.y)))*(1.-smoothstep(.4,.45+blur,abs(a.x)))*step(.5,a.z);
  let bar=smoothstep(.7,.9,-a.x)*(1.-smoothstep(.02,.052+blur,abs(r.y-.26)));
  let win=smoothstep(.68,.81,a.x)*(1.-smoothstep(.2,.26+blur,abs(r.y-.38)))*smoothstep(.02,.055+blur,abs(a.z+.1));
  let seam=exp(-abs(r.y+.24)*23.);
  return room*(1.-.67*smoothstep(-.05,.03,a.y)*smoothstep(.54,.15+0.5,abs(a.z))*.9)
    +vec3f(1.,.90,.74)*(box*17.+soft*soft*1.5+pow(max(.0,a.z),270.)*64.)
    +vec3f(.62,.9,1.)*(bar*6.+win*3.7+seam*.29);
}
fn mlSpectral(thickness:f32,mu:f32)->vec3f{
  // Optical path 2*n*h*cos(theta_t) in nanometres. A single phase
  // inversion darkens the very thinnest films.
  let opd=2.*thickness*sqrt(.777+mu*mu);
  return 1.-.84*cos(6.2831853*opd/vec3f(640.,535.,455.));
}
fn mlFoam(xz:vec2f,pixel:f32,time:f32,foam:vec3f,N:vec3f,V:vec3f,L:vec3f,optics:vec2f,water:vec3f)->vec3f{
  let d=foam.r;let wet=foam.g;
  if(d<.014){return water;}
  let p=xz+.026*vec2f(sin(xz.y*8.-time*.7)+sin(xz.x*4.+time*.5),sin(xz.x*9.+time*.63));
  let q=p*25.;
  let size=max(.002,pixel*25.);
  let jitter=mlNoise(q*.28+22.);
  let grain=mlNoise(q*3.7);
  let site=mlNearest(q);
  let rad=.215+site.seed*.32;
  let edge=mix(site.edge,rad-length(site.v),smoothstep(.28,.92,wet));
  let v=site.v;
  let m=min(.99,length(v)/(rad+.08));
  let axis=mix(site.axis,v/max(length(v),.001),smoothstep(.28,.92,wet));
  // A rounded liquid border replaces the knife edge between two films.
  let ridge=exp(-abs(edge)*11.);
  let lumen=smoothstep(.016-.45*size,.045+.45*size,edge);
  let face=normalize(N+vec3f(v.x,-.15*m,v.y)*(1.3+.82*wet)+.55*ridge*vec3f(axis.x,0.,axis.y));
  let vao=clamp(.62+.45*dot(face,L),.22,1.);
  let look=clamp(dot(face,V),0.,1.);
  let gloss=mlLights(reflect(-V,face),L,min(.32,size*1.6));
  let life=fract(site.seed*13.+time*.078);
  let live=smoothstep(0.,.08,life)*(1.-smoothstep(.94,1.,life));
  let thin=mlSpectral(170.+400.*site.seed+face.y*65.+65.*life,look);
  let col=mix(vec3f(1.),thin,optics.x*.83);
  let fres=.026+.85*pow(1.-look,4.);
  let shell=gloss*fres*col;
  let packing=smoothstep(.07,.65,d+(jitter-.5)*.35);
  let scatter=vec3f(.7,.88,.96)*(.50+.55*max(0.,dot(N,L)));
  let interior=mix(water*.27,scatter,(.09+.58*packing)*(1.-wet*.70)*(.56+.58*grain));
  let bubble=(interior*vao*(1.-.75*ridge)+shell+vec3f(.89,1.,1.)*ridge*vao*.44);
  // Second population fills interstitial regions and softens with the footprint.
  var micro=.60+.34*grain;
  if(optics.y>.5 && size<.13){
    let z=mlNearest(vec2f(q.x*.80-q.y*.60,q.x*.60+q.y*.80)*4.7+31.);
    let line=1.-smoothstep(.0,.066+size*2.8,z.edge);
    let br=.56+.44*z.seed+line*.34-.65*dot(z.v,L.xz);
    micro=mix(micro,br,1.-smoothstep(.048,.13,size));
  }
  let milk=scatter*micro*(.4+.93*packing)*(.64+.61*jitter);
  let siteWet=site.seed+.44*(jitter-.5)+.48*wet;
  let exposed=smoothstep(.42,.63,siteWet)*live;
  let details=mix(milk,bubble,exposed*lumen);
  let mist=(.23+.64*packing)*(.75+.27*grain);
  let solitary=live*smoothstep(.63,.86,site.seed)*smoothstep(-.025,size+.01,rad-length(v));
  let mass=d+.19*(jitter-.5)+.095*(grain-.5);
  let blend=smoothstep(.095,.34,mass);
  let mask=max(blend,solitary*smoothstep(.034,.17,d));
  let color=mix(mix(bubble,milk,1.-lumen),details,blend);
  return mix(water,mix(color,scatter*mist,smoothstep(.11,.52,size)),mask);
}
