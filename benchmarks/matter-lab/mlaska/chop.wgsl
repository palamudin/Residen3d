// Surface projection after the Counterflow 15.1 IFFT. The first five array
// slices are elevation, gradient and |k| eta. The last five carry low-passed
// geometric height, the two horizontal orbits and their negative divergence.
@group(0) @binding(23) var windSea:texture_2d_array<f32>;
struct W{@builtin(position) clip:vec4f,@location(0) p:vec3f,@location(1) wash:vec4f,@location(2) motion:vec2f,@location(3) film:f32,@location(4) hit:vec3f,@location(5) arc:f32,@location(6) chart:vec2f,@location(7) setHeight:f32}
struct SeaFields{a:vec4f,b:vec4f,c:vec4f,d:vec4f,e:vec4f,rough:f32}

fn seaRotate(p:vec2f,r:vec2f)->vec2f{
 return vec2f(p.x*r.x-p.y*r.y,p.x*r.y+p.y*r.x);
}
// The 6.8 m/s wind packet agrees with the grove's default weather.
// Avoid t * liveWind, which shifts the sea on long-running wind edits.
// Wind changes packet strength. All spectral phases evolve continuously.
fn seaGust(p:vec2f)->f32{
 let along=dot(p,vec2f(.819,.574))-C.eye.w*5.806;
 let lateral=dot(p,vec2f(-.574,.819));
 let large=.58*sin(.189*along+.41*sin(.122*lateral))+.30*sin(.395*along+.131*lateral);
 let fine=.12*sin(.714*along-.205*lateral);
 return (large+fine)*(.57+.43*smoothstep(.0,6.8,C.met.y)+.17*smoothstep(8.,16.,C.met.y));
}
// Artistic shelter response of the cove, applied identically to the
// horizontal orbit, visible height, normals and compression. In high wind
// the long wave reaches 0.34 * 2.83 of the full finite-depth spectrum.
// A shower excites short waves only. It cannot manufacture long swell.
fn seaExposure(c:i32)->f32{
 let wind=C.met.y;
 let open=smoothstep(6.8,16.7,wind);
 let still=mix(.34,1.,smoothstep(.0,2.55,wind));
 let gain=array<f32,5>(1.83,.61,.225,.08,.03)[c];
 let shower=array<f32,5>(.0,.0,.0,.27,.62)[c];
 return (1.+gain*open)*still+shower*C.met.x;
}
fn seaRead(uv:vec2f,c:i32,r:vec2f)->vec4f{
 let sampleWave=textureSampleLevel(windSea,sm,uv+.00390625,c,0.);
 // Both the horizontal orbit and the derivative live in the sampled basis.
 return vec4f(sampleWave.x,seaRotate(sampleWave.yz,vec2f(r.x,-r.y)),sampleWave.w);
}
fn seaPrimary(c:i32)->vec2f{
 return array<vec2f,5>(vec2f(.9715491,-.2368381),vec2f(.9809552,.1942344),vec2f(.8544588,.5195191),vec2f(.7705132,-.637424),vec2f(.9598053,-.2806667))[c];
}
fn seaSecondary(c:i32)->vec2f{
 return array<vec2f,5>(vec2f(1,0),vec2f(.7058716,.7083398),vec2f(.9225381,-.385906),vec2f(.5778576,.8161376),vec2f(.4424452,.8967955))[c];
}
// Adaptation of stiNG poc/world/water3/surface.js, w3Blend + w3Gust.
// Rotating every lattice removes the common x/z axes. Sample short fields
// through two independently rotated coordinates with a slow non-affine
// phase offset and complementary weights. Their squared weights sum to one.
// The same map is used for displacement, moorings, break crests and light.
fn seaPair(q:vec2f,lengthM:f32,c:i32,layer:i32)->vec4f{
 let base=seaPrimary(c);
 let u=q/lengthM;
 if(c==0){return seaRead(seaRotate(u,base),layer,base)*seaExposure(c);}
 let other=seaSecondary(c);
 let shift=array<vec2f,5>(vec2f(0),vec2f(.31,.67),vec2f(.53,.19),vec2f(.83,.41),vec2f(.39,.76))[c];
 // These smooth phase envelopes stay continuous across a wrap in either tile.
 let rate=array<f32,5>(.0,.026,.127,.413,.76)[c];
 let phi=vec2f(dot(u,vec2f(2.731,1.744)),dot(u,vec2f(-1.314,2.327)))+shift*9.17;
 let wrinkle=sin(phi+vec2f(-.93,.57)*(C.eye.w*rate));
 let packet=.50+.245*wrinkle.x+.174*wrinkle.y;
 let k=vec2f(1.-packet,packet);
 let weight=k*inverseSqrt(dot(k,k));
 let drift=vec2f(wrinkle.y,-wrinkle.x);
 let a=seaRead(seaRotate(u+.037*drift,base),layer,base);
 let b=seaRead(seaRotate(u-.029*drift,other)+shift,layer,other);
 return (weight.x*a+weight.y*b)*seaExposure(c);
}
fn band(p:vec2f,lengthM:f32,c:i32)->vec4f{
 let gain=select(.0,select(.14,.327,c>1),c>0);
 return seaPair(p,lengthM,c,c)*(1.+gain*seaGust(p));
}
fn envelope(h:f32)->vec3f{
 return vec3f(.34*smoothstep(.04,4.2,h),.59*smoothstep(.025,1.79,h),.71*smoothstep(.01,.88,h));
}
fn swell(q:vec2f,h:f32)->vec3f{
 if(h<.01){return vec3f(0.);}
 let E=envelope(h);
 let gust=seaGust(q);
 let a=seaPair(q,600.,0,5)*E.x;
 let b=seaPair(q,85.,1,6)*(E.y*(1.+.14*gust));
 let c=seaPair(q,12.,2,7)*(E.z*(1.+.327*gust));
 let displacement=a+b+.51*c;
 // Keep the dry edge of the folded section and the surrounding sea fixed.
 let horizontal=displacement.yz*smoothstep(.016,.31,h);
 return vec3f(horizontal.x,max(-.87*h,displacement.x),horizontal.y);
}
fn shoalSpectrum(q:vec2f,h:f32,foot:f32,shore:f32)->SeaFields{
 let E=envelope(h);
 let g=seaGust(q);
 let gust=1.+.327*g;
 let a=seaPair(q,600.,0,0)*E.x;
 let b=seaPair(q,85.,1,1)*(E.y*(1.+.14*g)*(1.-smoothstep(.38,1.83,foot)));
 let resolvable=vec3f(1.)-smoothstep(vec3f(.046,.014,.002),vec3f(.35,.089,.011),vec3f(foot));
 var c=vec4f(0.);var d=vec4f(0.);var e=vec4f(0.);
 // Orbitally transport the small scales across the long crests. A smooth
 // receiver displacement is bounded to avoid stretching the short ripples.
 let orbit=shore*clamp(.54*a.yz+.104*b.yz,vec2f(-.073),vec2f(.073));
 if(resolvable.x>.0){
  c=seaPair(q-orbit,12.,2,2)*(resolvable.x*gust);
  c=vec4f(c.x,c.yz*1.32,c.w);
 }
 let slip=orbit+shore*.009*c.yz;
 let crest=clamp(.83*b.w+.57*c.w,-.27,.33);
 let capGain=(1.+.42*g)*(1.+crest);
 if(resolvable.y>.0){
  d=seaPair(q-slip,2.1,3,3)*(resolvable.y*capGain);
  d=vec4f(d.x,d.yz*1.36,d.w);
 }
 if(resolvable.z>.0){
  e=seaPair(q-slip-.0015*d.yz,.37,4,4)*(resolvable.z*capGain);
  e=vec4f(e.x,e.yz*1.21,e.w);
 }
 // Convert unresolved mean-square slope to an effective GGX width. Use
 // the wind bank's Cox-Munk target and attenuate in the thin contact film.
 let lost=dot(vec3f(.50,.43,.07),1.-resolvable*resolvable);
 let mss=(.003+.00512*max(1.1,C.met.y)+.023*C.met.x)*mix(.18,1.,smoothstep(.018,.23,h));
 let rough=min(.202,.705*gust*sqrt(mss*max(.0,lost)));
 return SeaFields(a,b,c,d,e,rough);
}
