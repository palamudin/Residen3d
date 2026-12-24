// Distances in metres. Far-field volumes are signed and clipped at 31.75 voxels.
@group(0) @binding(14) var nearSdf:texture_3d<f32>;
@group(0) @binding(15) var farSdf:texture_3d<f32>;
@group(0) @binding(21) var islandSdf:texture_3d<f32>;
fn islandUV(p:vec3f)->vec3f{return (p+vec3f(256.,12.,256.))/vec3f(512.,144.,512.);}
fn outer(p:vec3f)->bool{return any(abs(globalUV(p)-.5)>vec3f(.48));}
fn cellSize(p:vec3f)->f32{return select(select(.625,2.,outer(p)),.16,isNear(p));}
fn localUV(p:vec3f)->vec3f{return (p+vec3f(15.36,2.56,11.52))/vec3f(30.72,10.24,23.04);}
fn globalUV(p:vec3f)->vec3f{return (p+vec3f(80.,10.,112.))/vec3f(160.,50.,160.);}
fn isNear(p:vec3f)->bool{return all(abs(localUV(p)-.5)<vec3f(.48));}
fn mapScene(p:vec3f)->f32{
 if(isNear(p)){return (textureSampleLevel(nearSdf,clampSam,localUV(p),0.).a*255.-128.)*.04;}
 if(outer(p)){return (textureSampleLevel(islandSdf,clampSam,islandUV(p),0.).a*255.-128.)*.5;}
 return (textureSampleLevel(farSdf,clampSam,globalUV(p),0.).a*255.-128.)*.15625;
}
fn sdfColor(p:vec3f)->vec3f{
 if(isNear(p)){return textureSampleLevel(nearSdf,clampSam,localUV(p),0.).rgb;}
 if(outer(p)){return textureSampleLevel(islandSdf,clampSam,islandUV(p),0.).rgb;}
 return textureSampleLevel(farSdf,clampSam,globalUV(p),0.).rgb;
}
fn safeN(v:vec3f)->vec3f{return v*inverseSqrt(max(dot(v,v),1e-10));}
fn gradient(p:vec3f)->vec3f{
 let e=vec3f(cellSize(p)*.535,0.,0.);
 return safeN(vec3f(mapScene(p+e)-mapScene(p-e),mapScene(p+e.yxz)-mapScene(p-e.yxz),mapScene(p+e.yzx)-mapScene(p-e.yzx)));
}
fn shoot(p:vec3f,r:vec3f,limit:f32)->f32{
 var t=cellSize(p)*.74;
 for(var i=0;i<42;i++){
   let q=p+t*r;
   if(t>limit||any(abs(islandUV(q)-.5)>vec3f(.498))){break;}
   let d=mapScene(q);
   let tolerance=cellSize(q)*.18;
   if(d<tolerance){return t;}
   t+=max(tolerance,d*.79);
 }
 return -1.;
}
fn reflectedField(p:vec3f,d:vec3f,fallback:vec3f)->vec3f{
 let origin=p+vec3f(0,.12,0);
 let t=shoot(origin,d,70.);
 if(t<0.){return fallback;}
 let q=origin+t*d;let n=gradient(q);
 let c=sdfColor(q-n*cellSize(q)*.83);
 let color=c*c*(C.fill.rgb+C.beam.rgb*sat(dot(n,C.sun.xyz))*lightAt(q+n*.22));
 return mix(fallback,color,.39*smoothstep(.05,.44,-dot(n,d))*smoothstep(.5,3.,t)*(1.-smoothstep(32.,70.,t)));
}
