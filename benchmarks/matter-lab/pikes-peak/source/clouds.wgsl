// AllWeatherJS multiple-scattering LUT and Cloudsurf-inspired two-deck volume.
// Distances in the cloud functions are kilometres. Scene positions are metres.
@group(0) @binding(10) var atmosphere:texture_3d<f32>;
@group(0) @binding(11) var cloudNoise:texture_3d<f32>;
@group(0) @binding(12) var dome:texture_2d<f32>;
const PI=3.141592654;
fn octSky(d:vec3f)->vec2f{
 return vec2f(.5+atan2(d.x,-d.z)/(2.*PI),clamp(sqrt(sat(d.y)),.003,.996));
}
fn environment(d:vec3f)->vec3f{
 return textureSampleLevel(dome,sm,octSky(d),0.).rgb;
}
fn zenithColor(d:vec3f)->vec3f{
 let cosPhi=dot(normalize(d.xz+vec2f(.000001)),normalize(C.sun.xz+vec2f(.000001)));
 let x=acos(clamp(cosPhi,-1.,1.))/PI;
 let uvw=vec3f(x,sqrt(sat(d.y)),sqrt(sat(C.sun.y)));
 let cell=(uvw*vec3f(63.,39.,23.)+.5)/vec3f(64.,40.,24.);
 let color=textureSampleLevel(atmosphere,clampSam,cell,0.).rgb;
 return color*vec3f(.65,.87,1.21)*mix(1.72,1.12,smoothstep(.0,.3,C.sun.y));
}
// Flattened base at condensation level, with a slowly varying ceiling.
// The RG noise volume carries two independent, band-limited turbulence fields.
fn cloudDensity(pos:vec3f)->f32{
 let h=pos.y;
 if(h<.54||h>2.46){return 0.;}
 let xz=pos.xz+vec2f(4.54,11.4)-vec2f(.819,.574)*C.met.y*C.beam.w*.001;
 // Shear the tall condensate downwind while the base stays level.
 let shear=.194*(h-.54);
 let p=vec3f(xz.x+shear,h,xz.y+.46*shear);
 let weather=textureSampleLevel(cloudNoise,sm,p*vec3f(.037,.006,.037),0.).rg;
 let bank=textureSampleLevel(cloudNoise,sm,p*vec3f(.094,.066,.094)+.073*weather.y,0.).rg;
 let cap=2.38-1.4*C.fill.w+.66*(weather.y-.5);
 let altitude=h+.11*(bank.y-.5);
 let base=.49*weather.x+.51*bank.x-.58+(C.sun.w-.75)
     -.55*(1.-smoothstep(.56,.84,altitude))-.46*smoothstep(.88,cap,altitude);
 if(base<-.30){return 0.;}
 let roll=textureSampleLevel(cloudNoise,sm,p*.235+.052*vec3f(bank,.5),0.).rg;
 let puff=base+.333*(roll.r-.5);
 if(puff<-.155){return 0.;}
 let erosion=textureSampleLevel(cloudNoise,sm,p*.67+.116*vec3f(roll,.0),0.).rg;
 let tuft=textureSampleLevel(cloudNoise,sm,p*1.57+.12*erosion.g,0.).r;
 let shape=puff+.151*(erosion.g-.5)+.054*(tuft-.5);
 return smoothstep(-.048,.124,shape);
}
// The sky and lofted road dust share the same approximate scattering law.
// Optical thickness is dimensionless. The two volumes use different units.
fn scatteredSun(depth:f32)->f32{
 return .69*exp(-depth)+.235*exp(-.32*depth)+.075*exp(-.074*depth);
}
fn forwardLobe(mu:f32)->f32{return .875+.69*pow(mu,6.)+2.05*pow(mu,45.);}
fn cloudSun(p:vec3f)->f32{
 let L=C.sun.xyz;
 let depth=(cloudDensity(p+L*.054)*.088+cloudDensity(p+L*.162)*.192
           +cloudDensity(p+L*.427)*.47+cloudDensity(p+L*.97)*.98)*8.4;
 return scatteredSun(depth);
}
fn scatterDeck(origin:vec3f,d:vec3f,air:vec3f)->vec3f{
 let mu=sat(dot(d,C.sun.xyz));
 let start=.54/max(.006,d.y);
 let end=min(28.,2.46/max(.006,d.y));
 if(end<=start){return air;}
 // Spend extra samples on the long slant paths visible from the road.
 let count=i32(mix(C.detail.z,C.detail.w,smoothstep(.24,.83,d.y)));
 let dt=(end-start)/f32(count);
 var T=1.;var Li=vec3f(0.);var moment=0.;
 let phase=forwardLobe(mu);
 let jitter=hash2(floor(vec2f(atan2(d.x,-d.z),sqrt(d.y))*4061.));
 for(var j=0;j<count;j++){
  // Quadratic spacing concentrates probes at the leading edge of the bank.
  let t=(f32(j)+.112+.776*fract(jitter+.61803*f32(j)))/f32(count);
  let dist=start+(end-start)*t*(.56+.44*t);
  let p=origin+d*dist;
  let density=cloudDensity(p);
  if(density>.002){
   let opacity=1.-exp(-density*dt*(.56+.88*t)*(7.8+4.*C.met.x));
   let incoming=cloudSun(p);
   let ceiling=cloudDensity(p+vec3f(0,.185,0));
   let height=smoothstep(.64,1.99,p.y);
   let ambient=C.fill.xyz*(.49+1.34*height)*(1.-.62*ceiling);
   let ground=vec3f(.061,.041,.029)*(1.-height)*(.36+.64*incoming);
   let powder=.528+.613*(1.-exp(-4.3*density));
   let bright=ambient+ground+C.beam.xyz*phase*incoming*powder;
   Li+=T*opacity*bright;moment+=dist*T*opacity;
   T*=1.-opacity;
   if(T<.006){break;}
  }
 }
 let fade=exp(-moment*.045*(.65+.6*C.met.z))*smoothstep(.026,.091,d.y);
 return mix(air,Li+air*T,fade);
}
// Sheared ice crystals in the high, optically thin layer above the thermals.
fn cirrus(d:vec3f)->f32{
 let xy=rot(d.xz/max(.075,d.y),.62);
 let bend=textureSampleLevel(cloudNoise,sm,vec3f(xy*.124,.41),0.).rg;
 let p=xy+vec2f(.35,.58)*(bend-.5);
 let wave=textureSampleLevel(cloudNoise,sm,vec3f(p*vec2f(.101,.38),.53),0.).rg;
 let filament=textureSampleLevel(cloudNoise,sm,vec3f(p*vec2f(.30,1.18),.6),0.).r;
 return smoothstep(.503,.812,.40*bend.r+.375*wave.g+.225*filament)*smoothstep(.079,.22,d.y);
}
@fragment fn skyBake(in:SkyV)->@location(0) vec4f{
 let uv=in.clip.xy/vec2f(C.info.z,C.info.w);
 let a=(uv.x-.5)*2.*PI;let h=uv.y*uv.y;
 let r=sqrt(1.-h*h);let d=vec3f(sin(a)*r,h,-cos(a)*r);
 let warm=1.-smoothstep(.24,.5,C.sun.y);
 let air=zenithColor(d)*vec3f(.462,.739,.811);
 let mu=sat(dot(d,C.sun.xyz));
 let haze=mix(vec3f(.497,.611,.751),vec3f(1.15,.54,.222),warm);
 var sky=mix(air,haze,((.58+.21*warm)*C.met.z+.38*C.met.x)*exp(-(9.-3.3*warm)*h));
 sky+=C.beam.rgb*(.20+.083*pow(mu,5.))*cirrus(d);
 let sunGlow=pow(mu,117.)*.32+pow(mu,1540.)*.62+pow(mu,26500.)*18.;
 sky+=C.beam.rgb*sunGlow;
 let cloudy=scatterDeck(vec3f(0.),d,sky);
 return vec4f(max(vec3f(.0001),cloudy),1.);
}
