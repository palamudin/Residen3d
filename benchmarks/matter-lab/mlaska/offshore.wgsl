// Material coordinates q follow the orbit. Keep the same long and short
// packet phases in geometry, the compression atlas and the optical normal.
// Components: height, displacement XZ, minus spectral divergence.
fn crestOrbit(q:vec2f,h:f32,near:f32,fine:f32)->vec4f{
 let E=envelope(h);
 let g=seaGust(q);
 let a=seaPair(q,600.,0,5)*E.x;
 let b=seaPair(q,85.,1,6)*(E.y*(1.+.14*g));
 let weight=E.z*(1.+.327*g);
 var c=vec4f(0.);
 if(near<1.){c=seaPair(q,12.,2,7)*(.51*weight*(1.-near));}
 if(near>0.){c+=seaPair(q,12.,2,8)*(weight*near);}
 var d=vec4f(0.);
 if(fine>0.){d=seaPair(q,2.1,3,9)*(E.z*(1.+.42*g)*fine);}
 // Increase the horizontal velocity potential in the short gravity bands.
 // Reduce gain at storm energy to reserve headroom for crossing crests.
 let gain=near*(1.-.51*smoothstep(7.,18.,C.met.y));
 let sumWave=a+b+c+d;
 let orbit=sumWave+gain*(.28*a+.72*b+.98*c+.51*d);
 return vec4f(sumWave.x,orbit.yzw);
}
fn detailedSea(q:vec2f,h:f32)->vec3f{
 if(h<.01){return vec3f(0.);}
 // Preserve every legacy vertex along the curved solver boundary.
 let strip=max(abs(q.x)-16.2,-q.y-.008*min(262.44,q.x*q.x)-4.8);
 let outer=1.-smoothstep(139.,153.,max(abs(q.x),-q.y));
 let r=distance(C.eye.xyz,vec3f(q.x,0.,q.y));
 let gate=outer*smoothstep(.0,1.7,strip);
 let near=gate*(1.-smoothstep(8.,13.,r));
 let fine=gate*(1.-smoothstep(3.5,6.5,r));
 let wave=crestOrbit(q,h,near,fine);
 let D=wave.yz*smoothstep(.016,.31,h);
 return vec3f(D.x,max(-.87*h,wave.x),D.y);
}

// Fixed, non-wrapping material domain. It never moves with the camera.
@group(0) @binding(38) var caps:texture_2d<f32>;
@group(0) @binding(39) var orbitField:texture_2d<f32>;
@group(0) @binding(40) var<uniform> capFrame:vec4f;
const capOrigin=vec2f(-48.,-88.);
const capSpan=96.;
@fragment fn orbitMap(in:SkyV)->@location(0) vec4f{
 let q=capOrigin+in.clip.xy*.125;
 // Resolve wavelengths above the map Nyquist limit. No capillary normal
 // or rain-ring term in the source. Depth is applied on the receiving mesh.
 let wave=crestOrbit(q,4.2,1.,0.);
 return vec4f(wave.yzw,wave.x);
}
@fragment fn capStep(in:SkyV)->@location(0) vec4f{
 let size=vec2i(textureDimensions(orbitField));
 let i=vec2i(in.clip.xy);
 if(any(i<vec2i(1))||any(i>=size-1)){return vec4f(0.);}
 let delta=capSpan/f32(size.x);
 let uv=in.clip.xy/vec2f(size);
 let q=capOrigin+uv*capSpan;
 let a=textureLoad(orbitField,i,0);
 let xp=textureLoad(orbitField,i+vec2i(1,0),0);
 let xm=textureLoad(orbitField,i-vec2i(1,0),0);
 let zp=textureLoad(orbitField,i+vec2i(0,1),0);
 let zm=textureLoad(orbitField,i-vec2i(0,1),0);
 let dx=(xp.xy-xm.xy)*(.5/delta);
 let dz=(zp.xy-zm.xy)*(.5/delta);
 // Principal contractions of -sym(grad D). The second eigenvalue
 // distinguishes two-axis crowding from a ridge pulled into a saddle.
 let halfTrace=-.5*(dx.x+dz.y);
 let shear=.5*length(vec2f(dx.x-dz.y,dx.y+dz.x));
 let major=halfTrace+shear;
 let minor=halfTrace-shear;
 let bend=(4.*a.w-xp.w-xm.w-zp.w-zm.w)/delta;
 let measure=.69*major+.31*a.z+.23*minor;
 let previous=textureLoad(caps,i,0);
 let dt=capFrame.x;
 let reset=capFrame.y;
 let rising=mix(smoothstep(-.18,.72,(measure-previous.z)/max(.001,dt)),1.,reset);
 // A breaking proxy, calibrated for this spectrum and this filter support.
 // Thin, rising crowns entrain air. A relaxing convergence is no new source.
 let drive=smoothstep(.286,.455,measure)*smoothstep(.016,.139,bend);
 let rate=drive*rising*smoothstep(2.8,6.4,C.met.y)*capFrame.z*18.;
 // In Lagrangian coordinates only transport *relative* to the orbital flow.
 // A low frequency eddy and the slope of convergence stretch old fragments.
 let wind=vec2f(.375,.927);
 let crossFlow=vec2f(-wind.y,wind.x);
 let curl=sin(dot(q,vec2f(.83,1.57))+.64*C.eye.w);
 let strain=vec2f(xp.z-xm.z,zp.z-zm.z);
 let drift=wind*(.013*C.met.y)+crossFlow*(.065*curl)+.31*strain;
 let back=uv-drift*(dt/capSpan);
 let prev=textureSampleLevel(caps,clampSam,back,0.)*(1.-reset);
 let born=1.-exp(-dt*rate);
 let retained=exp(-dt*4.7);
 let live=prev.x*retained;
 let drained=(prev.y+.83*(prev.x-live))*exp2(-dt/max(.15,C.surf.z*.305));
 let fresh=live+(1.-live)*born;
 // R and G partition one occupation. The last channel transports local
 // shear for the subcell texture, decaying as film drains.
 let lace=min(1.-fresh,drained*(1.-born));
 let slip=prev.w*exp(-dt*.67)+dt*dot(drift,crossFlow);
 return vec4f(fresh,lace,measure,slip);
}

// xy = active cap, draining film. z = concentration of dispersed air.
// The pore field is only a mask within the physical patch. Its scale
// follows material metres and it contracts with the geometry.
fn surfaceCap(q:vec2f,h:f32,shore:f32,foot:f32,signal:f32,tilt:vec2f)->vec4f{
 let wet=smoothstep(.25,1.05,h)*(1.-shore);
 if(wet<.001){return vec4f(0.);}
 let uv=(q-capOrigin)/capSpan;
 let margin=min(uv,1.-uv);
 let trust=smoothstep(.01,.075,min(margin.x,margin.y));
 let texel=textureSampleLevel(caps,clampSam,uv,0.);
 let outer=smoothstep(.238,.46,signal)*smoothstep(2.8,9.,C.met.y);
 let field=mix(vec2f(outer,0.),texel.xy,trust)*wet;
 let air=field.x+.30*field.y;
 if(field.x+field.y<.009){return vec4f(0.);}
 // The film rides the orbit already. Slip is relative to that chart.
 let wind=vec2f(.375,.927);
 let side=vec2f(-wind.y,wind.x);
 let s=q-.013*C.surf.w*wind-texel.w*side*trust;
 let offset=vec2f(mlNoise(s*3.7),mlNoise(s*5.3+.753))-.5;
 let warp=vec2f(mlNoise(s*11.5),mlNoise(s*13.3+.753))-.5;
 let pore=s+.089*offset+.030*warp;
 let grain=.63*mlNoise(pore*48.)+.37*mlNoise(s*109.);
 let fine=1.-smoothstep(.004,.029,foot);
 let holes=mix(.5,grain,fine);
 var lace=.18;
 var glint=.0;
 var shade=1.;
 if(foot<.027){
  let cell=mlNearest(vec2f(dot(pore,side)*23.1,dot(pore,wind)*36.));
  let span=.012+foot*7.;
  let rim=1.-smoothstep(.012,.072+span,cell.edge);
  // Large channels break under shear. Leave loose microbubbles
  // in gaps rather than a continuous network of closed polygons.
  let torn=smoothstep(.32,.68,grain+.26*warp.x+.19*offset.y+.21*field.y);
  let pearl=1.-smoothstep(.031,.082+foot*9.,abs(length(cell.v)-.19-.24*cell.seed));
  let veins=mix(rim,pearl,.27+.18*warp.y)*torn;
  // Collapse groups of neighbouring cells together under strain.
  // Gaps should run across multiple bubbles in a single streak.
  let ribbon=mlNoise(vec2f(dot(side,pore)*6.6,dot(wind,pore)*18.1)+3.2*offset);
  let islands=smoothstep(.26,.64,ribbon+.26*warp.y+.19*offset.x);
  lace=mix(lace,veins*islands,fine);
  glint=.21*fine*rim*pow(sat(.48+dot(cell.v,C.sun.xz)),4.);
  shade+=fine*(.21*rim+.22*(grain-.71)-.17*dot(cell.v,C.sun.xz));
 }
 // Bias the live portion towards the crest line, including short
 // gravity waves unresolved by the history grid. Never seed from noise.
 let curl=dot(tilt,wind);
 let lip=1.-smoothstep(.012,.128,abs(curl-.023));
 let pinch=smoothstep(.06,.31,signal);
 let crestLine=mix(.68,.12+.62*lip+.41*pinch,1.-smoothstep(.02,.15,foot));
 let breakup=1.68*(holes-.5)+.38*warp.x+.42*offset.y;
 let fade=1.-smoothstep(.013,.088,foot);
 let activeCover=smoothstep(.136,.64,field.x*(crestLine+fade*breakup))*mix(.87,1.,lace);
 let threads=1.-smoothstep(.027,.17,abs(mlNoise(15.*pore)-.52));
 let strings=smoothstep(.064,.40,field.y*(.81+fade*breakup))*(.018+.75*lace+.14*threads*fade);
 let partial=smoothstep(.009,.026,field.x+field.y);
 return vec4f(activeCover,(1.-activeCover)*strings,air,shade+glint)*vec4f(vec3f(partial),1.);
}
