// Anchors are encoded on the boat and float vertices only. The long waves
// carry the hull. A much shorter waterline lets a float follow local chop.
@vertex fn mooring(@location(0) p:vec3f,@location(1)n:vec3f,@location(2)c:vec3f,@location(3)d:vec3f)->V{
 if(abs(d.x-4.)<.01){
   let pos=p+breezeAt(p)*smoothstep(.22,7.5,p.y-d.y);
   return V(project(pos),pos,n,c,d,vec4f(p,n.y));
 }
 if(abs(d.x-3.2)<.01){
  let e=sin(2.4*C.eye.w+.3*d.z)+.32*sin(3.6*C.eye.w+p.z);
  let w=p+vec3f(.087*e,-.028*abs(e),.054*e)*sq(d.y);
  return V(project(w),w,n,c,d,vec4f(p,n.y));
 }
 if(abs(d.x-3.3)<.01){
  let time=C.eye.w;
  let phase=.269*time+.073*d.z;
  let fin=sin(14.1*time+19.6*d.y+d.z)*sq(.16-d.y)*.24;
  let axis=safeN(vec3f(2.04*cos(phase),0.,-.78*sin(phase)));
  let arm=(axis-vec3f(1.,0.,0.))*d.y;
  let w=p+arm+vec3f(2.04*sin(phase),.136*sin(1.19*time+d.z),.78*cos(phase)+fin+.26*sin(.84*time+d.z));
  return V(project(w),w,vec3f(n.x*axis.x-n.z*axis.z,n.y,n.z*axis.x+n.x*axis.z),c,d,vec4f(p,n.y));
 }
 if(d.z==0.){return V(project(p),p,n,c,d,vec4f(p,n.y));}
 let a=band(d.yz,600.,0);
 let b=band(d.yz,85.,1);
 let marker=abs(d.x-2.1)<.01;
 let h=a.x*.34+b.x*.59+select(.0,.36*band(d.yz,12.,2).x,marker);
 let slope=clamp(.28*a.yz+.117*b.yz,vec2f(-.049),vec2f(.049));
 let arm=p.xz-d.yz;
 let w=p+vec3f(-p.y*slope.x,h+dot(arm,slope),-p.y*slope.y);
 let normal=safeN(n+vec3f(-n.y*slope.x,dot(n.xz,slope),-n.y*slope.y));
 return V(project(w),w,normal,c,d,vec4f(p,n.y));
}
@vertex fn sea(@location(0) a:vec4f)->W{
 let p=vec3f(a.x,0.,a.z)+swell(a.xz,-a.y);
 return W(project(p),p,vec4f(p.y-a.y,0.,0.,0.),vec2f(0.),0.);
}
@vertex fn breaker(@location(0)a:vec4f,@location(1)b:vec4f)->W{
 let q=vec2f(a.x,a.z-.008*sq(a.x));
 let k=(1.-smoothstep(9.,12.,abs(a.x)))*smoothstep(-4.8,-3.94,a.z);
 // The same field on both sides of the wet grid edge. Counterflow carries
 // all resolved displacement in the interior, including multi-valued curls.
 let d=swell(q,max(0.,b.x-a.y))*(1.-k);
 // Perturb only the visible lip. Wind chop skews its arrival along the
 // front but vanishes in the contact film and at both grid boundaries.
 let breeze=band(q,12.,2);
 let chop=band(q,2.1,3);
 let lip=k*smoothstep(.026,.165,b.x)*(.22+.78*sat(a.w+b.w));
 let shear=clamp(.264*breeze.y+.077*chop.z,-.052,.052)*lip;
 let lift=clamp(.57*breeze.x+.85*chop.x,-.019,.019)*lip;
 let p=vec3f(q.x,a.y*k+lift,q.y+shear)+d;
 // Decode both optical thicknesses at the vertex, before interpolation.
 let stocks=u32(b.y+.5);
 let foam=vec2f(f32(stocks&255u),f32(stocks>>8u))*(k/255.);
 return W(project(p),p,vec4f(max(.0,b.x-a.y+p.y),a.w*k,foam.x,b.w*k),vec2f(k,b.z),foam.y);
}
fn viewportFade(q:vec2f)->f32{return 1.-smoothstep(.442,.499,max(abs(q.x-.5),abs(q.y-.5)));}
fn probe(p:vec3f,r:vec3f,uv:vec2f,path:f32,dist:f32,mirrorRay:bool)->vec4f{
 let count=select(3,10,C.opts.x>.5);
 let back=textureSampleLevel(bed,clampSam,uv,0.);
 var last=-100.;var before=0.;
 var fallback=back.rgb;
 var confidence=0.;
 for(var k=1;k<=count;k++){
  let u=f32(k)/f32(count);
  let t=select(path*1.18*u,34.*u*u,mirrorRay);
  let hit=p+r*t;
  let proj=C.vp*vec4f(hit,1.);
  let q=vec2f(.5,-.5)*proj.xy/max(.00001,proj.w)+.5;
  if(proj.w<=.01||any(abs(q-.5)>vec2f(.499))){break;}
  let b=textureSampleLevel(bed,clampSam,q,0.);
  let gap=length(hit-C.eye.xyz)-b.a;
  if(b.a>dist-.005&&b.a<2700.){
    let conf=viewportFade(q);
    if(!mirrorRay && gap<max(.16,.45*path)&&conf>confidence){
      fallback=mix(back.rgb,b.rgb,conf);confidence=conf;
    }
    if(gap>=-.01&&gap<max(.105,1.52*t/f32(k))&&last<0.){
      let dt=select(1.,clamp(-last/max(.001,gap-last),0.,1.),k>1);
      let len=mix(before,t,dt);
      let point=C.vp*vec4f(p+r*len,1.);
      let uvHit=point.xy/max(.0001,point.w)*vec2f(.5,-.5)+.5;
      let accurateHit=textureSampleLevel(bed,clampSam,uvHit,0.);
      let refined=select(b.rgb,accurateHit.rgb,abs(accurateHit.a-length(p+r*len-C.eye.xyz))<.09+.07*len);
      if(mirrorRay){return vec4f(refined,conf);}
      return vec4f(mix(back.rgb,refined,conf),mix(path,len,conf));
    }
  }
  last=gap;before=t;
 }
 return vec4f(fallback,-1.);
}
// Smoothly advect lace with the signed return velocity. Two phase-shifted
// coordinates reset only while their weight is zero, avoiding sheared textures.
@group(0) @binding(24) var frothBlock:texture_2d_array<f32>;
// FOM1 inverse film survival and FRT1 height, visibility and slope.
// Re-anchor at zero contribution so the current can reverse between fronts.
fn filmAt(st:vec2f,fp:f32)->vec4f{
 return textureSampleLevel(frothBlock,sm,st*.31,0,log2(max(.04,fp*79.)));
}
fn foamCover(q:vec2f,t:f32,flow:f32,gas:f32,source:f32,foot:f32)->vec2f{
 let phase=fract(t*.715);let offset=fract(phase+.5);
 let speed=vec2f(.042,flow)*.61;
 let uv=q+vec2f(.14*sin(q.y*3.87+t*.31),.086*sin(q.x*2.31-t*.63));
 let a=uv-speed*(phase-.5);let b=uv-speed*(offset-.5)+vec2f(1.24,.73);
 let blend=1.-abs(2.*phase-1.);
 let cell=mix(filmAt(b,foot),filmAt(a,foot),blend);
 let coord=q/3.2+vec2f(.016,-.035)*t+.041*cell.xy;
 let time=fract(t*.276+.06*cell.x)*16.;
 let frame=i32(time);
 let lod=log2(max(.03,foot*80.));
 let surface=mix(textureSampleLevel(frothBlock,sm,coord,frame+1,lod),
    textureSampleLevel(frothBlock,sm,coord,1+((frame+1)&15),lod),fract(time));
 let puncture=filmAt(3.48*q+surface.zw*.24+vec2f(.09,-.24)*t,foot*3.48);
 let pore=textureSampleLevel(tiles,sm,q*3.88+cell.yx*.31-t*.036,1,lod+4.64);
 let bubbles=filmAt(12.2*uv+vec2f(-.24,.41)*t+surface.zw*.136,12.2*foot);
 let capacity=.517*cell.r+.303*puncture.x+.102*pore.z+.151*(1.-surface.x)+.158*(bubbles.x-.36);
 let churn=mlNoise(uv*6.2+surface.zw*.68);
 let amt=min(.633,.076+gas*.644+source*.037+.184*(churn-.5));
 let aa=.026+.126*smoothstep(.001,.043,foot);
 let film=smoothstep(-aa,aa,amt-capacity);
 let rim=1.-smoothstep(.018,.17,abs(amt-capacity));
 let walls=clamp(.51*rim+.29*cell.w+.25*puncture.w,.0,1.);
 let grad=(surface.zw-.5)*2.;
 let N=safeN(vec3f(-grad.x,1.,-grad.y));
 let light=(.39+.53*surface.y)*(.83+.32*churn)*(.37+.41*cell.z+.35*bubbles.z)*(.56+.44*sat(dot(C.sun.xyz,N))+.18*walls+.171*surface.x);
 return vec2f(max(film,.68*walls)*smoothstep(.012,.37,gas),light);
}
@fragment fn water(in:W)->@location(0) vec4f{
 let p=in.p;let t=C.eye.w;let q=p.xz;let screen=in.clip.xy/C.opt.xy;
 let v=C.eye.xyz-p;let dist=max(.0001,length(v));let eye=v/dist;
 let h=max(0.,in.wash.x);
 let face=safeN(cross(dpdx(p),dpdy(p)));
 let foot=max(length(dpdx(q)),length(dpdy(q)));
 let matCoord=q+vec2f(.22,-.96)*p.y*in.motion.x;
 let matPixel=max(length(dpdx(matCoord)),length(dpdy(matCoord)));
 let geom=face*select(-1.,1.,dot(face,eye)>.0);
 if(h<.0019){discard;}
 let floorHit=textureLoad(bed,vec2i(in.clip.xy),0);
 if(dist>floorHit.w+.00016*dist){discard;}
 // Collapse frequencies below pixel scale into the unresolved specular lobe.
 let spectra=shoalSpectrum(q,h,foot);
 let a=spectra.a;let b=spectra.b;let c=spectra.c;let d=spectra.d;let e=spectra.e;
 let local=in.motion.x;let flow=in.motion.y;
 let surge=sat((a.w+b.w+c.w*.65)*.98);
 let roughFlow=(1.-.17*sat(in.wash.y))*(.11+.89*smoothstep(.002,.132,h));
 let ripple=(.49+.07*surge)*c.yz+.52*d.yz+.61*e.yz;
 let normalWave=(a.yz+b.yz)*.835*(1.-local)+ripple*roughFlow;
 let showerHit=shower(q,foot,t);
 let bore=rockBore(q,h,flow,t);
 let slope=bore.xy+normalWave*(1.+.41*local*sat(in.wash.y))-.245*showerHit.xy;
 let bump=vec3f(slope.x,.0,slope.y);
 let baseNormal=safeN(mix(vec3f(0,1,0),geom,.115+.885*local));
 if(C.climate.w>.0&&eye.y<.0){
  let inward=safeN(vec3f(.0,-1.,.0)+bump);
  let exit=refract(-eye,inward,1.333);
  let ray=reflect(-eye,inward);
  let valid=dot(exit,exit)>.05;
  let air=environment(select(vec3f(0.,1.,0.),exit,valid));
  let bounce=probe(p,ray,screen,6.,dist,true);
  let teal=vec3f(.021,.264,.287)*(C.fill.rgb+.38*C.beam.rgb);
  let back=mix(teal,bounce.xyz,sat(bounce.w)*.73);
  let interfaceF=select(1.,.0204+.9796*pow(1.-sat(dot(-inward,exit)),5.),valid);
  return vec4f(mix(air,back,interfaceF)+C.fill.rgb*in.wash.y*.46,dist);
 }
 let n0=safeN(baseNormal-bump+dot(bump,baseNormal)*baseNormal);
 let n=safeN(n0+eye*max(.0,.021-dot(n0,eye)));
 let cosine=sat(dot(n,eye));
 let fres=.0204+.9796*pow(1.-cosine,5.);
 let transmitted=refract(-eye,n,.750188);
 let reflectedDir=reflect(-eye,n);
 let path=max(.001,h+bore.w)/max(.24,-transmitted.y);
 let l=lightAt(p);
 let through=probe(p,transmitted,screen,path,dist,false);
 let optical=mix(path,through.a,select(.0,.73,through.a>.0));
 let grains=suspended(q+transmitted.xz*min(2.2,.54*optical)+.038*slope);
 let trans=exp(-optical*(vec3f(.94,.282,.22)+grains*vec3f(.46,.426,.61)));
 let offset=vec2f(dot(n,C.right.xyz),-dot(n,C.fwd.xyz))*.149;
 let mirrorUV=screen+offset*min(1.,.37+h)+vec2f(0,p.y*.64/max(1.,dist));
 let mirror=textureSampleLevel(reflection,clampSam,mirrorUV,0.);
 let visible=viewportFade(mirrorUV);
 let sky=environment(reflectedDir);
 let filteredHorizon=mix(sky,mirror.rgb,(1.-smoothstep(1850.,3070.,mirror.w))*visible);
 var reflected=mix(filteredHorizon,sky,.26*smoothstep(76.,194.,dist));
 if(C.opts.x>.5 && fres>.037){
  let ssr=probe(p,reflectedDir,screen,22.,dist,true);
  if(ssr.a>0.){reflected=mix(reflected,ssr.rgb,.73*ssr.a);}
  else if(reflectedDir.y>-.06&&dist<58.){
    let weight=(1.-smoothstep(38.,58.,dist))*smoothstep(-.06,.032,reflectedDir.y);
    reflected=mix(reflected,reflectedField(p,reflectedDir,reflected),weight);
  }
 }
 let clear=mix(vec3f(.009,.386,.451),vec3f(.002,.061,.149),smoothstep(1.9,9.5,h));
 let lagoon=mix(mix(clear,vec3f(.146,.352,.292),sat(.76*grains)),vec3f(.128,.24,.309),.53*max(C.climate.x,C.met.x));
 let ambient=diffuseGI(p,vec3f(0.,1.,0.));
 let lighting=C.fill.rgb*(.86+.48*ambient.w)+ambient.rgb*.46+C.beam.rgb*(l*.57+.093);
 let variance=spectra.rough;
 let gleam=min(vec3f(25.),ggx(n,eye,.104+.004*C.met.y+variance,vec3f(.0204)))*l*C.beam.rgb;
 let focusing=1.+clamp(.63*(c.w+b.w)+.22*d.w,-.18,.19)*l*smoothstep(.02,.38,h);
 let refraction=through.rgb*trans*focusing+lagoon*(1.-trans)*lighting;
 // Water 04 transport order: bubble scattering affects transmitted radiance
 // before the Fresnel split. STING gas and gas production remain distinct.
 let subAir=in.wash.y;
 let wet=in.wash.z;let drained=in.film;
 let gas=subAir+bore.z*.77*sat(subAir*7.);
 let work=(in.wash.w+.57*bore.z)*sat(5.*(wet+subAir));
 if(C.surf.x>.5){
  let waterDark=mix(vec3f(.002,.013,.024),refraction,.11);
  let field=select(select(drained,wet,C.surf.x<2.5),subAir,C.surf.x<1.5);
  let dye=select(select(vec3f(.55,.95,.87),vec3f(1.,.59,.16),C.surf.x<2.5),vec3f(.03,.67,1.),C.surf.x<1.5);
  return vec4f(mix(waterDark,dye,sqrt(sat(field))),dist);
 }
 let aeration=sat(.69*gas+.36*work);
 let tau=aeration*(1.-exp(-10.*optical))*1.38;
 let bubbleLight=vec3f(.44,.76,.78)*lighting*exp(-optical*.71);
 let body=mix(bubbleLight,refraction,exp(-tau));
 let thin=(1.-cosine)*smoothstep(.035,.23,p.y);
 let rim=pow(sat(dot(-eye,C.sun.xyz)),3.)*thin;
 let forward=pow(sat(.48+.52*dot(-eye,C.sun.xyz)),6.);
 let rimLight=rim+.62*forward*sat(.92-cosine)*smoothstep(.014,.12,p.y+gas*.09);
 let scatter=vec3f(.058,.61,.514)*C.beam.rgb*rimLight*l*(1.-exp(-optical*7.))*exp(-.56*optical);
 var col=mix(body+scatter,reflected,fres)+gleam;
 // Finite-depth spectral compression makes transient caps offshore.
 // Only the strip carries persistent, advected surface gas.
 let windy=smoothstep(6.7,16.,C.met.y)*smoothstep(.16,.42,surge)*smoothstep(.25,1.05,h)*(1.-local);
 let splash=showerHit.z*(1.-sat(wet+drained));
 let suds=sat(wet*1.19+work*.35+windy*.86);
 let whiteLight=(1.12*C.fill.rgb+.46*C.beam.rgb*l)*(.71+.29*sat(n.y));
 col+=whiteLight*splash*.86;
 if(drained>.005){
   let cells=lattice(matCoord,t,flow,matPixel,drained,wet,eye);
   let tint=mix(vec3f(.91,.982,1.)*whiteLight,col,cells.z*.76);
   let glint=cells.y*(C.fill.rgb+.57*l*C.beam.rgb);
   col=mix(col,tint+glint,sat(cells.x*.96));
 }
 if(suds>.002){
  let f=foamCover(matCoord,t,flow,suds,work,matPixel);
  let white=vec3f(.88,.965,.99)*whiteLight*(.154+.855*f.y);
  let coverage=sat(f.x*.89+.115*work+.095*suds);
  col=mix(col+vec3f(.023,.086,.071)*suds*(1.-C.climate.y),white,coverage);
 }
 return vec4f(mix(floorHit.rgb,hazePath(col,dist,-eye),smoothstep(.0019,.023,h)),dist);
}
// Ballistic droplets seeded from actual compressed fluid cells.
struct Drop{@builtin(position) clip:vec4f,@location(0) uv:vec2f,@location(1) life:f32,@location(2) distance:f32}
@vertex fn spray(@location(0)a:vec4f,@location(1)b:vec4f,@builtin(vertex_index)i:u32)->Drop{
 let t=C.eye.w-a.w;let uv=corner(i)-.5;
 let p=a.xyz+b.xyz*t-vec3f(0.,4.905*t*t,0.)+b.w*(uv.x*C.right.xyz+uv.y*C.up.xyz*1.44);
 return Drop(project(p),uv,t,length(p-C.eye.xyz));
}
@fragment fn mist(in:Drop)->@location(0) vec4f{
 if(in.distance>textureLoad(bed,vec2i(in.clip.xy),0).w||dot(in.uv,in.uv)>.25||in.life<0.||in.life>.82){discard;}
 return vec4f(C.fill.rgb*1.5+.54*C.beam.rgb,(.53-.22*in.uv.y)*(1.-smoothstep(.04,.25,dot(in.uv,in.uv))));
}
