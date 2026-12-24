// Existing five-quad tuft budget. Species share page culling and use fixed
// world-space roots with a continuous projected-density fade.
@vertex fn blade(@location(0)a:vec4f,@location(1)b:vec4f,@builtin(vertex_index)i:u32)->V{
 let uv=corner(i);
 let j=f32(i/4u);
 let species=i32(floor(b.w));
 let tint=fract(b.w);
 let eyeDist=distance(C.eye.xz,a.xz);
 let remain=mix(1.,.27,sat((eyeDist-12.)/33.));
 let visibility=(1.-smoothstep(39.,45.,eyeDist))*(1.-smoothstep(.0,.068,b.y-remain+.068)*smoothstep(12.,16.,eyeDist));
 // Low-frequency bend persists until the tuft leaves the visible set.
 let damp=1.-.83*smoothstep(8.,41.,eyeDist);
 let phase=dot(a.xz,vec2f(.623,.441))-2.21*C.beam.w-.18*C.surf.w;
 let flick=.47*sin(phase)+.31*sin(phase*1.72+3.*b.z)+.22*sin(phase*2.91+a.x*.39);
 let gust=groveGust(a.xz);
 let height=clamp(log(1.+max(.0,b.x)*48.)*.358,.44,1.16);
 let drive=(gust*(1.04+.62*flick*damp)+.17*flick*damp)*min(.89,C.surf.y*.064*height);
 let snow=C.climate.x;
 let wind=vec3f(.819,-.13,.574)*drive*(1.-.63*snow);
 let leaf=species==1;
 let k=select(j,floor(j*.5),leaf);
 let theta=b.z*6.283185+k*2.39996;
 let rad=vec3f(cos(theta),0.,sin(theta));
 let edge=vec3f(-rad.z,0.,rad.x);
 let upright=vec3f(0.,1.,0.);
 let l=b.x*(.78+.22*cos(k*3.18+13.*b.y))*visibility;
 let f=select(uv.y,select((uv.y+j%2.)*.5,uv.y,j>3.5),leaf);
 let base=a.xyz+rad*a.w*(.038+.053*k);
 let bend=rad*(.17+.30*b.z+.13*snow)+wind;
 // Race Day projected width. Turn through the edge-on pose continuously,
 // preserving a narrow tip and retaining coverage on distant grass.
 let arch=fract(4.37*b.z+6.74*b.y+.713*k);
 let wax=fract(9.1*b.z+6.9*b.y+2.31*k);
 let eyeSide=safeN(vec3f(C.eye.z-base.z+.0001,0.,base.x-C.eye.x));
 let turn=dot(edge,eyeSide);
 let side=safeN(edge*turn+eyeSide*.54);
 let width=.005+.0076*arch+.0036*b.y+.00064*max(0.,eyeDist-6.);
 let span=select(width*(1.-.83*f),.032*select(.69,1.,f>.1)*(1.-pow(f,4.)*.96),leaf)
             *mix(.68+.32*abs(turn),1.,smoothstep(3.,14.,eyeDist));
 var p=base+l*(upright*f*(1.-.23*snow)+bend*f*f)+side*span*visibility*(uv.x-.5);
 let tilt=.22+f*(.33+.97*dot(bend,rad));
 var n=safeN(upright*tilt-rad*(1.-.23*f)+edge*(uv.x-.5)*(.46+.68*wax));
 let dry=sat(tint+.21*(wax-.5)+(.043+.14*tint)*f);
 var albedo=mix(vec3f(.214,.361,.137),vec3f(.675,.557,.327),dry*dry);
 if(leaf){albedo=mix(vec3f(.165,.311,.135),vec3f(.64,.636,.336),tint*.79);}
 albedo*=.86+.23*arch;
 if(species==2){
   // Two pairs of opposed corollas share one pliant broom stem.
   let pair=floor((j-1.)*.5);
   let topScale=select(.802,1.,pair>.5);
   let head=a.xyz+l*(upright+wind)*topScale;
   let spread=b.z*6.283185+pair*1.72+(j%2.)*3.14159;
   let axis=vec3f(cos(spread),0.,sin(spread));
   let along=vec3f(-axis.z,0.,axis.x);
   if(j<.5){
    p=a.xyz+l*(upright*uv.y+wind*uv.y)+C.right.xyz*(uv.x-.5)*.006*visibility;
    n=upright;albedo=vec3f(.38,.431,.155)*(.51+.5*uv.y);
   }else{
    let size=(.011+.011*b.y)*visibility;
    p=head+size*(axis*f+along*((uv.x-.5)*(.29+f*.57))+upright*.54*f);
    n=safeN(upright-.51*axis);
    let pop=sin(dot(a.xz,vec2f(1.501,1.787))+sin(a.z*2.)+.29*b.z);
    let petal=select(select(vec3f(.995,.893,.232),vec3f(.924,.907,.793),pop>.21),vec3f(.61,.424,.731),pop<-.76);
    albedo=mix(vec3f(.706,.35,.032),petal,smoothstep(.09,.63,f));
   }
 }
 if(species==3){
   // Fallen needles, including the brown duff between the exposed roots.
   let q=abs(uv.y-.5)*2.;
   let scatter=select(.7,.19,j>.5);
   p=a.xyz+upright*.034+edge*(uv.x-.5)*.005*visibility+rad*l*(uv.y-.5)+a.w*scatter*edge;
   n=safeN(upright+edge*.26);
   albedo=mix(vec3f(.22,.125,.067),vec3f(.636,.449,.251),tint)*(.77+.19*q);
 }
 albedo=mix(albedo,vec3f(.885,.927,.982),sat(snow*(.24+.63*n.y)*(.68+.32*b.y)));
 return V(project(p),p,n,albedo,vec3f(5.125,f32(species),b.z),vec4f(uv.x,f,dry,wax));
}
