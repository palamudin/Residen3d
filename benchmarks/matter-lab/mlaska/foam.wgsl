// Surface optics for Mlaska. mlNearest and mlSpectral come directly from
// Matter Lab's aeration/src/cells.wgsl. The two populations in the mesh
// limit the amount of each film. No cells are stored per screen pixel.
fn rainHit(p:vec2f,clock:f32)->vec3f{
 let cell=floor(p);
 let shift=mlRand(cell);
 let cycle=clock+shift.z;
 let seed=mlRand(cell+vec2f(11.,29.)*floor(cycle));
 let age=fract(cycle);
 let delta=fract(p)-.5-(seed.xy-.5)*.50;
 let len=length(delta);
 let radius=.235*sqrt(age);
 let edge=len-radius;
 let mask=(1.-smoothstep(.19,.25,len))*smoothstep(.0,.025,age)*(1.-age);
 let ring=mask*sin(185.*edge)*exp(-1220.*edge*edge);
 let splash=mask*(1.-smoothstep(.02,.16,age))*(1.-smoothstep(.0,.045,len));
 return vec3f(ring*delta/max(.001,len),splash);
}
fn shower(p:vec2f,px:f32,t:f32)->vec3f{
 let rain=C.met.x;
 if(rain<.001||px>.036){return vec3f(0.);}
 let a=rainHit(p*3.17,t*2.6);
 let b=rainHit(vec2f(.8*p.x-.6*p.y,.6*p.x+.8*p.y)*5.79+71.,t*3.53);
 let slope=a.xy+.82*rain*vec2f(.8*b.x+.6*b.y,.8*b.y-.6*b.x);
 return vec3f(slope,a.z+b.z*rain)*rain*(1.-smoothstep(.002,.036,px));
}
// Draining rafts open holes between strings of bubbles over several cm.
// Smaller power cells are resolved separately at sub-centimetre scale.
// Return mean coverage, specular edge response and cap transparency.
fn raft(p:vec2f,px:f32,amount:f32,fresh:f32,eye:vec3f)->vec3f{
 // Modulate the *distance* and break strands with a second scale.
 // Uniformly widening one set of cells makes regular white polygons.
 let coord=vec2f(.93*p.x+.27*p.y,.81*p.y-.243*p.x);
 let warp=vec2f(mlNoise(coord*6.1+21.),mlNoise(coord*7.5-16.))-.5;
 let bend=vec2f(mlNoise(coord*23.3),mlNoise(coord*26.1-7.))-.5;
 let st=coord+.079*warp+.022*bend;
 let pattern=mlNoise(st*4.6)+.53*mlNoise(st*16.2+.72);
 let mist=mlNoise(st*79.3);
 let patchiness=smoothstep(.42,.98,amount*.99+.94*(pattern-.74));
 let band=mlNearest(st*14.7);
 let size=px*14.7;
 let width=max(.004,.012+.042*amount+.047*(pattern-.74)+.036*(mist-.5));
 let web=1.-smoothstep(max(.0,width*.29-size*.44),width*1.71+.5*size,band.edge);
 let broken=smoothstep(.28,.82,pattern+.37*(mist-.54)+.41*(amount-.56));
 let network=mix(.18,web,1.-smoothstep(.15,.56,size))*broken;
 var cover=sat(network*(.68+.44*patchiness)+.46*patchiness*mist)*smoothstep(.018,.31,amount);
 var sheen=0.;
 var thin=0.;
 let detail=px*149.;
 if(detail<.73&&cover>.006){
   let seed=mlNearest((p+.009*warp)*149.);
   let roundness=fresh*(1.-.47*amount);
   let edge=mix(seed.edge,min(seed.edge,.346+.135*seed.seed-length(seed.v)),roundness);
   let rim=1.-smoothstep(.012,.072+.52*detail,abs(edge));
   let cap=smoothstep(-.06-.34*detail,.013+.35*detail,edge);
   let slope=seed.v*(1.06+.36*fresh)+seed.axis*.38*rim;
   let micro=safeN(vec3f(slope.x,1.,slope.y));
   let glint=pow(sat(dot(reflect(-eye,micro),C.sun.xyz)),72.);
   let rainbow=mlSpectral(148.+290.*seed.seed,sat(dot(eye,micro)));
   let resolve=1.-smoothstep(.16,.73,detail);
   let Fresnel=pow(1.-sat(dot(eye,micro)),4.);
   sheen=resolve*cap*(.46*rim+.24*Fresnel+.91*glint)*(.87+.13*rainbow.y);
   thin=resolve*cap*(1.-rim)*(.33+.51*seed.seed)*(1.-.75*fresh);
   cover*=mix(1.,cap*(.63+.47*rim+.37*seed.seed),resolve);
 }
 return vec3f(cover,sheen,thin);
}
fn lattice(p:vec2f,t:f32,vel:f32,px:f32,dry:f32,fresh:f32,eye:vec3f)->vec3f{
 // Reset the flow map only at zero weight, with a second advected
 // sample crossing the seam. Filaments follow both uprush and backwash.
 let travel=vec2f(.043*sin(2.7*p.y+t),1.)*(vel/(1.+1.3*abs(vel)))*.84;
 let a=fract(t*1.13+.091*sin(2.4*p.x+.61*p.y));
 let b=fract(a+.5);
 let shift=vec2f(.004*sin(p.y*6.1+t*.44),.007*sin(p.x*7.7-t*.38));
 let amount=dry*(1.-.53*fresh);
 if(px>=.052){return vec3f(amount*.29,0.,0.);}
 let filmA=raft(p+shift-travel*(a-.5),px,amount,fresh,eye);
 let filmB=raft(p+shift-travel*(b-.5),px,amount,fresh,eye);
 let mean=mix(filmB,filmA,smoothstep(.06,.94,1.-abs(2.*a-1.)));
 return mix(mean,vec3f(amount*.29,0.,0.),smoothstep(.022,.052,px));
}
