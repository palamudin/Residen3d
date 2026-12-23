// AllWeatherJS multiple-scattering LUT and Cloudsurf-inspired two-deck volume.
// Distances in the cloud functions are kilometres. Scene positions are metres.
@group(0) @binding(10) var atmosphere:texture_3d<f32>;
@group(0) @binding(11) var cloudNoise:texture_3d<f32>;
@group(0) @binding(12) var dome:texture_2d<f32>;
const PI=3.141592654;
// One cached HDR dome. The first eighth holds four range profiles
// and clear air, the rest premultiplied cloud light and coverage.
// Longitude wraps. Latitude samples end exactly on texel centres so
// filtering at the horizon and poles cannot pull in the other layer.
fn domeUV(d:vec3f,clouds:bool)->vec2f{
 let radius=length(d.xz);
 let az=atan2(d.x,select(-d.z,1.,radius<.000001));
 let h=(2.*d.y+1.-radius)/3.;
 let strip=C.info.w*.125;
 let row=select(4.,strip,clouds);
 let rows=select(strip-4.,C.info.w-strip,clouds);
 return vec2f(.5+az/(2.*PI),(.5+row+sat(h)*(rows-1.))/C.info.w);
}
fn domeDirection(u:f32,v:f32)->vec3f{
 // Inverse of (2 sin(elevation) + 1 - cos(elevation)) / 3.
 let a=(u-.5)*2.*PI;
 let q=3.*v-1.;
 let h=(2.*q+sqrt(5.-q*q))*.2;
 let r=2.*h-q;
 return vec3f(sin(a)*r,h,-cos(a)*r);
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
 let xz=pos.xz+vec2f(4.54,11.4);
 // Shear the tall condensate downwind while the base stays level.
 let shear=.154*(h-.54);
 let p=vec3f(xz.x+shear,h,xz.y+.46*shear);
 let weather=textureSampleLevel(cloudNoise,sm,p*vec3f(.037,.006,.037),0.).rg;
 let bank=textureSampleLevel(cloudNoise,sm,p*vec3f(.094,.066,.094)+.073*weather.y,0.).rg;
 // Flat-bottomed shallow cells and deeper towers occupy the same
 // condensation layer. Vary lifting strength on the scale of a valley.
 let lift=smoothstep(.24,.78,weather.y*.75+bank.y*.25);
 let cap=1.63+.90*lift;
 let altitude=h+.088*(bank.y-.5);
 // Thin the remote banks so the long slant rays still see blue gaps.
 let dry=.032*smoothstep(3.5,12.,length(pos.xz));
 let base=.45*weather.x+.55*bank.x-.59+(C.sun.w-.75)-dry
     -.54*(1.-smoothstep(.555,.79,altitude))-.49*smoothstep(.87+.28*lift,cap,altitude);
 if(base<-.30){return 0.;}
 let roll=textureSampleLevel(cloudNoise,sm,p*.235+.052*vec3f(bank,.5),0.).rg;
 let puff=base+.328*(roll.r-.5);
 if(puff<-.155){return 0.;}
 let erosion=textureSampleLevel(cloudNoise,sm,p*.67+.116*vec3f(roll,.0),0.).rg;
 let tuft=textureSampleLevel(cloudNoise,sm,p*1.57+.12*erosion.g,0.).r;
 let shape=puff+.13*(erosion.g-.5)+.05*(tuft-.5);
 return smoothstep(-.055,.129,shape);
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
fn scatterDeck(d:vec3f)->vec4f{
 let mu=sat(dot(d,C.sun.xyz));
 let start=.54/max(.006,d.y);
 let end=min(38.,2.46/max(.006,d.y));
 if(end<=start){return vec4f(0.);}
 // Spend extra samples on the long slant paths visible from the road.
 let count=i32(mix(C.detail.z,C.detail.w,smoothstep(.24,.83,d.y)));
 let dt=(end-start)/f32(count);
 var T=1.;var Li=vec3f(0.);var moment=0.;
 let phase=forwardLobe(mu);
 // Continuous along the 360 degree join and at the zenith. Keep
 // jitter inside a sample's central region to preserve soft edges.
 let jitter=noise(d.xz*227.+d.y*93.);
 for(var j=0;j<count;j++){
  // Quadratic spacing concentrates probes at the leading edge of the bank.
  let t=(f32(j)+.30+.40*fract(jitter+.61803*f32(j)))/f32(count);
  let dist=start+(end-start)*t*(.56+.44*t);
  let p=d*dist;
  let density=cloudDensity(p);
  if(density>.002){
   let opacity=1.-exp(-density*dt*(.56+.88*t)*(7.8+4.*C.met.x));
   let incoming=cloudSun(p);
   let ceiling=cloudDensity(p+vec3f(0,.185,0));
   let height=smoothstep(.64,1.99,p.y);
   let ambient=C.fill.xyz*(.55+1.20*height)*(1.-.58*ceiling);
   let ground=vec3f(.061,.041,.029)*(1.-height)*(.36+.64*incoming);
   let powder=.528+.613*(1.-exp(-4.3*density));
   let bright=ambient+ground+C.beam.xyz*phase*incoming*powder;
   Li+=T*opacity*bright;moment+=dist*T*opacity;
   T*=1.-opacity;
   if(T<.006){break;}
  }
 }
 let distance=moment/max(.0001,1.-T);
 let fade=exp(-distance*.032*(.65+.6*C.met.z))*smoothstep(.014,.066,d.y);
 return vec4f(Li,1.-T)*fade;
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
// Beyond the DEM, low foothills descend east into the plains. Shape
// these silhouettes on circles rather than unwrapped angles so the
// ridge, sunlight and erosion all meet at the back of the panorama.
const rangeRadius=vec4f(63.,32.,17.,10.);
fn rangeProfile(u:f32,i:i32)->vec4f{
 let a=(u-.5)*2.*PI;
 let az=vec2f(sin(a),-cos(a));
 let side=vec2f(-az.y,az.x);
 let k=f32(i);
 let p=az*(3.9+1.35*k)+vec2f(14.74*k,43.72*k);
 let spine=noise(p*.66);
 let basin=noise(p*1.81+vec2f(17.8,1.37));
 let detail=abs(noise(p*4.16+spine)*2.-1.);
 let crags=noise(p*11.37+detail*.43);
 let plains=smoothstep(.16,.89,az.x+.26*(basin-.5));
 let crest=(spine-.5)*1.08+(basin-.5)*.46+(.41-detail)*.18+(crags-.5)*.076
       +(noise(p*19.4)-.5)*.029+(noise(p*48.1)-.5)*.014;
 let ridge=vec4f(3.71,3.45,3.04,2.86)[i]+crest;
 let low=vec4f(1.70,1.89,2.12,2.29)[i]+(.012+.13*k)*crest;
 let elevation=mix(ridge,low,plains);
 let radius=rangeRadius[i]*(.85+.33*noise(p*.74+4.4));
 let lit=sat(.48+dot(side,C.sun.xz)*(crags-.5)*1.3-.28*detail);
 return vec4f(elevation,1./radius,lit,basin);
}
@fragment fn skyBake(in:SkyV)->@location(0) vec4f{
 if(in.clip.y<4.){return rangeProfile(in.clip.x/C.info.z,i32(in.clip.y));}
 let strip=C.info.w*.125;
 let clouds=in.clip.y>strip;
 let row=select(4.,strip,clouds);
 let rows=select(strip-4.,C.info.w-strip,clouds);
 let d=domeDirection(in.clip.x/C.info.z,(in.clip.y-.5-row)/(rows-1.));
 let mu=sat(dot(d,C.sun.xyz));
 if(clouds){
  let layer=scatterDeck(d);
  let ice=cirrus(d)*(.18+.09*pow(mu,5.));
  return layer+(1.-layer.a)*vec4f(C.beam.rgb,.45)*ice;
 }
 let warm=1.-smoothstep(.24,.5,C.sun.y);
 let air=zenithColor(d)*vec3f(.462,.739,.811);
 let haze=mix(vec3f(.497,.611,.751),vec3f(1.15,.54,.222),warm);
 let sky=mix(air,haze,((.58+.21*warm)*C.met.z+.38*C.met.x)*exp(-(9.-3.3*warm)*d.y));
 return vec4f(sky+C.beam.rgb*(pow(mu,117.)*.32),1.);
}
