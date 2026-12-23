// A visible stone uses four vertices and one ray / oriented ellipsoid intersection.
// Work in radius units around the billboard to avoid subtracting long camera rays.
struct Gravel {
 @builtin(position) clip:vec4f,
 @location(0) delta:vec3f,
 @location(1) @interpolate(flat) centre:vec4f,
 @location(2) @interpolate(flat) ell:vec4f,
 @location(3) @interpolate(flat) spin:vec2f
}
@vertex fn gritVertex(@location(0)a:vec4f,@location(1)b:vec4f,@builtin(vertex_index)i:u32)->Gravel{
 let uv=corner(i)*2.-1.;
 let r=a.w*(1.-smoothstep(.62,1.,distance(a.xyz,C.eye.xyz)/(8.+a.w*577.)));
 let delta=(C.right.xyz*uv.x+C.up.xyz*uv.y)*1.29;
 let centre=vec4f(a.xyz,max(.0001,r));
 let inv=vec3f(1.,1./b.y,1./b.x);
 return Gravel(project(a.xyz+delta*r),delta,centre,vec4f(inv,b.w),vec2f(cos(b.z),sin(b.z)));
}
fn yawG(p:vec3f,cs:vec2f)->vec3f{return vec3f(p.x*cs.x+p.z*cs.y,p.y,p.z*cs.x-p.x*cs.y);}
@fragment fn gritPixel(i:Gravel)->Solid{
 let r=i.centre.w;let anchor=i.centre.xyz;
 let ray=safeN(anchor+r*i.delta-C.eye.xyz);
 let rd=yawG(ray,i.spin)*i.ell.xyz;
 let ro=yawG(i.delta,i.spin)*i.ell.xyz;
 let a=dot(rd,rd);let b=dot(ro,rd);
 let h=b*b-a*(dot(ro,ro)-1.);
 if(h<=0.){discard;}
 let t=(-b-sqrt(h))/a;
 let p=anchor+(i.delta+t*ray)*r;
 let m=ro+t*rd;
 let seed=i.ell.w;
 let dst=distance(C.eye.xyz,p);
 let mip=log2(max(.1,dst*2.*C.up.w/C.opt.y*5100.));
 // m is the ellipsoid-space hit. Use it for both the pores and the
 // calcite seam so rolling pebbles carry their markings through the wash.
 let localPoint=m*r/i.ell.xyz;
 let pores=textureSampleLevel(tiles,sm,localPoint.xz*9.7+vec2f(.62,1.17)*localPoint.y*8.+seed,0,mip);
 let grainNormal=m*i.ell.xyz+.247*(pores.xyz-.5)+.084*vec3f(m.y,m.x,m.z);
 let n=safeN(yawG(grainNormal,i.spin*vec2f(1.,-1.)));
 let shade=fract(seed*38.644);
 var albedo=mix(vec3f(.507,.457,.385),vec3f(.951,.913,.813),smoothstep(.06,.81,shade));
 if(seed<.24){albedo=mix(vec3f(.156,.166,.15),vec3f(.54,.567,.541),shade);}
 if(seed>.939){albedo=vec3f(.613,.448,.332)*(.58+shade*.51);}
 let line=1.-smoothstep(.021,.094,abs(m.y+.31*m.x-.22*m.z+.28*(pores.g-.5)+2.*seed-1.));
 albedo=mix(albedo,vec3f(.881,.861,.82),line*(.15+.50*pores.r));
 let wetUV=vec2f((p.z+.008*p.x*p.x+4.82)/11.52,(p.x+12.3)/24.);
 let wash=textureSampleLevel(wetSand,clampSam,wetUV,0.).r*(1.-smoothstep(9.,12.,abs(p.x)));
 let wet=max(C.met.w,max(wash,1.-smoothstep(.012,.34,p.y)));
 let light=lightAt(anchor+vec3f(0.,r*.84,0.));
 let sun=C.beam.rgb*light;let diff=dot(C.sun.xyz,n);
 let contact=.31+.69*smoothstep(-.07,.71,m.y+.25*pores.g);
 let grain=(.779+.31*pores.a+.137*pores.b)*(1.-.319*wet);
 let sss=vec3f(1.,.77,.48)*.116*shade*sat(-dot(ray,-C.sun.xyz))*sat(.9-diff);
 let bounce=C.fill.rgb*(.71+.21*n.y)+vec3f(.128,.108,.078)*C.beam.rgb*(1.-.69*n.y)*light;
 let glint=ggx(n,-ray,mix(.64,.177,wet),vec3f(.031));
 var lit=albedo*albedo*grain*contact*(bounce+sun*(sat(diff)+sss))+sun*min(vec3f(2.4),glint);
 lit+=C.fill.rgb*wet*(.018+.34*pow(1.-sat(-dot(ray,n)),4.));
 let clip=C.vp*vec4f(p,1.);
 return Solid(vec4f(lit,dst),sat(clip.z/clip.w));
}
