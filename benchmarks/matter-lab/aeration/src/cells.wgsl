// Local power cells on the reconstructed interface. Coordinates and
// footprints are measured in units of the selected bubble spacing.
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
fn mlFoam(q:vec2f,pixel:f32,foam:vec3f,N:vec3f,U:vec3f,W:vec3f,V:vec3f,L:vec3f,optics:vec2f,water:vec3f)->vec3f{
  let cover=foam.x;let wet=foam.y;let pack=foam.z;
  let size=max(.001,pixel);
  let site=mlNearest(q);
  let grain=mlNoise(q*3.7);
  let v=site.v;
  let radial=length(v);
  let radius=.312+.223*site.seed;
  // Separate round caps in a wet raft. As neighbouring films drain
  // and pack, the contact lines approach the power-cell boundaries.
  let rounded=mix(1.,wet,smoothstep(.08,.63,cover))*(1.-smoothstep(.42,.91,cover));
  let edge=mix(site.edge,min(site.edge,radius-radial),rounded);
  let axis=mix(site.axis,v/max(.001,radial),rounded);
  let ridge=exp(-abs(edge)*mix(20.,12.,wet));
  let border=.016+.018*wet;
  let lumen=smoothstep(border-.55*size,border+.028+.55*size,edge);
  // Sparse coverage selects whole caps. No time-based popping, and no
  // films can appear outside the air inventory at this interface.
  let chance=min(1.,cover*mix(1.,1.94,rounded));
  let seed=fract(site.seed*17.73+.41);
  let live=smoothstep(seed-.044,seed+.044,chance)*smoothstep(0.,.046,chance);
  let mask=live*smoothstep(-border-.53*size,border+.53*size,edge);
  // Rotate the bubble normals into the tangent frame of this projection.
  let slope=v*(1.28+.80*wet)+ridge*axis*.58;
  let u=U-N*dot(U,N);let w=W-N*dot(W,N);
  let face=normalize(N+u*slope.x+w*slope.y);
  let light=clamp(.75+.35*dot(face,L),.31,1.1);
  let look=clamp(dot(face,V),0.,1.);
  let gloss=mlLights(reflect(-V,face),L,min(.25,size*.94));
  let thin=mlSpectral(136.+325.*site.seed+face.y*65.+117.*wet,look);
  let fres=.026+.85*pow(1.-look,4.);
  let shell=gloss*fres*mix(vec3f(1.),thin,optics.x*.83);
  let scatter=vec3f(.87,.965,1.)*(.60+.59*max(0.,dot(N,L)));
  let interior=mix(water*.69,scatter,(.16+.76*pack)*(.97-.31*wet));
  let bubble=interior*light*(1.-.61*ridge)+shell+vec3f(.93,1.,1.)*ridge*light*.51;
  // Smaller bubbles fill the borders of dense rafts. Filter their
  // contrast to the area mean before they fall below a pixel.
  var micro=.86+.28*grain;
  if(optics.y>.5 && size<.15 && pack>.03){
    let z=mlNearest(vec2f(q.x*.80-q.y*.60,q.x*.60+q.y*.80)*3.55+31.);
    let line=1.-smoothstep(.0,.063+size*2.1,z.edge);
    let br=.63+.45*z.seed+line*.38-.61*dot(z.v,vec2f(dot(U,L),dot(W,L)));
    micro=mix(micro,br,1.-smoothstep(.055,.15,size));
  }
  let rim=scatter*(.64+.46*pack)*micro+.46*shell;
  let film=mix(rim,bubble,lumen);
  let milk=mix(water,scatter*micro,pack*(.27+.52*cover));
  return mix(milk,film,mask);
}
