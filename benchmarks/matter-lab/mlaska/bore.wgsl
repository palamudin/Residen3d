// Rollover Rig View rock/bore response table. The live solver supplies
// the water column and incoming/outgoing momentum. No scene frame is played.
// R/G are response slopes across/down the incoming flow, B is aeration,
// A is the relative free surface offset. The 192 tiles share a single atlas.
@group(0) @binding(26) var boreMap:texture_2d<f32>;
fn boreSlice(base:vec2f,f:vec2f)->vec4f{
 let texel=vec2f(1./384.,1./1536.);
 let u=vec2f(96.,0.);
 let v=vec2f(0.,32.);
 let l=mix(textureSampleLevel(boreMap,clampSam,base*texel,0.),textureSampleLevel(boreMap,clampSam,(base+u)*texel,0.),f.x);
 let h=mix(textureSampleLevel(boreMap,clampSam,(base+v)*texel,0.),textureSampleLevel(boreMap,clampSam,(base+u+v)*texel,0.),f.x);
 return mix(l,h,f.y);
}
fn boreKnots(x:f32,knots:vec4f)->f32{
 let w=clamp((vec3f(x)-knots.xyz)/(knots.yzw-knots.xyz),vec3f(0.),vec3f(1.));
 return dot(w,vec3f(1.));
}
fn rockBore(q:vec2f,depth:f32,flow:f32,t:f32)->vec4f{
 if(depth<.006||depth>.95||abs(flow)<.05||q.y>1.7||q.y< -4.2||q.x< -9.3||q.x>6.86){return vec4f(0.);}
 // All five footprints are disjoint in the cross-shore chart. One
 // candidate per sample and early exits keep open water texture-free.
 var stone=vec4f(-8.,.043,-1.52,.18);
 if(q.x> -6.){stone=vec4f(-4.,.036,-.77,.145);}
 if(q.x> -2.5){stone=vec4f(-1.,.049,-1.184,.20);}
 if(q.x>.3){stone=vec4f(1.6,.033,-.66,.124);}
 if(q.x>3.65){stone=vec4f(5.7,.044,-1.21,.174);}
 let s=sign(flow);
 let diameter=2.*stone.w;
 let along=normalize(vec2f(.016*stone.x,1.))*s;
 let lateral=vec2f(along.y,-along.x);
 let d=(q-stone.xz)/diameter;
 let a=dot(d,lateral);
 let b=dot(d,along);
 if(abs(a)>=2.88||b<= -1.8||b>=7.){return vec4f(0.);}
 let exposure=stone.w*.83+stone.y;
 let ratio=.5*depth*(1./diameter+.55/max(.05,exposure));
 let fr=abs(flow)*inverseSqrt(9.81*max(.004,depth));
 let strength=smoothstep(.05,.58,abs(flow))*smoothstep(.006,.036,depth)*(1.-smoothstep(1.22,2.34,ratio));
 if(strength<.002){return vec4f(0.);}
 let fade=(1.-smoothstep(2.18,2.88,abs(a)))*smoothstep(-1.8,-1.29,b)*(1.-smoothstep(4.74,7.,b));
 let rangeF=boreKnots(fr,vec4f(.313,.612,.996,1.559));
 let rangeH=boreKnots(ratio,vec4f(.12,.28,.6,1.2));
 let axes=vec2f(rangeF,rangeH);
 let i=min(floor(axes),vec2f(2.));
 // A local proxy for the rig's explicit front age in diameters. Discharge
 // selects how far the wake has developed. Time advects a small side shear
 // only behind the obstacle. A reversing current turns the response around.
 let age=7.5*sat(.44*ratio+.54*sat(fr/1.68)+.13*sat(b/4.))*smoothstep(.047,.53,abs(flow));
 let early=boreKnots(age,vec4f(0.,.12,.3,.55));
 let middle=boreKnots(age,vec4f(.55,.85,1.2,1.7));
 let late=boreKnots(age,vec4f(1.7,2.3,3.1,4.2));
 let moment=early+middle+late+sat((age-4.2)/1.4)+sat((age-5.6)/1.9);
 let j=min(10.,floor(moment));
 let side=a+.041*smoothstep(.6,1.87,b)*sin(b*3.11-4.2*t+stone.z);
 let p=clamp(vec2f((b+1.8)*(96./8.8),abs(side)*(32./2.88)),vec2f(.5),vec2f(95.5,31.5));
 let base=p+i*vec2f(96.,32.)+vec2f(0.,128.*j);
 let sampleValue=mix(boreSlice(base,axes-i),boreSlice(base+vec2f(0.,128.),axes-i),moment-j);
 let residual=(sampleValue.xyw*255.-128.)/vec3f(127.,127.,64.);
 let w=strength*fade;
 let slope=(along*residual.y+lateral*sign(side)*residual.x)*.68;
 let aeration=sampleValue.z*smoothstep(.2,.85,abs(flow));
 let uplift=clamp(depth*residual.z,-min(.041,depth*.63),.061);
 return vec4f(slope,aeration,uplift)*w;
}
