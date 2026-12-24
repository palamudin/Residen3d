// Horizontal maps follow the swim zone. Red stores transported bather plumes,
// green stores actual bed pickup. Outside the patch only weather haze remains.
@group(0) @binding(30) var sedimentMap:texture_2d<f32>;
fn suspended(p:vec2f)->f32{
 let uv=(p+vec2f(32,54))/64.;
 let rim=max(abs(uv.x-.5),abs(uv.y-.5));
 let cloud=textureSampleLevel(sedimentMap,clampSam,uv,0.).rg*(1.-smoothstep(.418,.499,rim));
 let hour=C.climate.z;
 let busy=smoothstep(7.3,11.2,hour)*(1.-smoothstep(15.7,19.16,hour))*(1.-C.climate.x)*(1.-.77*C.met.x);
 return min(1.22,.032+.12*smoothstep(4.,13.,C.met.y)+.19*C.met.x+
                 busy*cloud.r*.77+cloud.g*(.96+.37*smoothstep(1.,9.,C.met.y)));
}
// Stable equilateral simplex corners. Each corner chooses a rigid rotation,
// two offsets and its own drift direction. Neither endpoint is time-reseeded.
fn lensPatch(cell:vec2f,p:vec2f,t:f32,lod:f32)->f32{
 var key=fract(vec3f(cell.xyx)*vec3f(.1031,.11369,.13787));
 key+=dot(key,key.yzx+19.19);
 let rand=fract((key.xxy+key.yzz)*key.zyx);
 let angle=6.283185*rand.z;
 let base=vec2f(cos(angle),sin(angle));
 let scale=.260+.136*rand.x;
 let uv=seaRotate(p,base)*scale+rand.xy+t*vec2f(-.032,.024);
 let lens=textureSampleLevel(tiles,sm,uv,18,lod+log2(scale));
 let a=select(lens.x,lens.y,rand.y>.52);
 // Recover the relative photon count from the square-root encoded splat.
 return a*a*5.669-.98;
}
// Reverse Snell to the mean interface. Continue in the refracted
// direction below the depth at which the wave spread saturates.
fn sunShear()->vec2f{
 let sunRay=refract(-C.sun.xyz,vec3f(0,1,0),.750188);
 return sunRay.xz/min(-.42,sunRay.y);
}
fn entryFocus(top:vec2f,depth:f32,lod:f32,w:vec4f,small:vec4f)->f32{
 let t=C.eye.w;
 let d=min(5.2,depth);
 let offset=(.55*w.yz+.224*small.yz)*(.36+d*.45);
 let q=top+offset;
 let u=vec2f(q.x-.57735027*q.y,1.15470054*q.y)*.392;
 let cell=floor(u);
 let f=fract(u);
 let flip=f.x+f.y>1.;
 let rel=select(f,1.-f,flip);
 let corner=select(cell,cell+1.,flip);
 let weights=vec3f(max(.0,1.-rel.x-rel.y),rel.x,rel.y);
 let blend=weights*weights*(3.-2.*weights);
 let splat=vec3f(lensPatch(corner,q,t,lod),
    lensPatch(cell+vec2f(1,0),q,t,lod),
    lensPatch(cell+vec2f(0,1),q,t,lod));
 // In the upper triangle the x and y adjacent corners exchange places.
 let density=dot(normalize(blend),select(splat,splat.xzy,flip));
 let focus=.18*w.w+.13*small.w;
 let atten=(1.-smoothstep(5.35,7.4,lod))*(1.-smoothstep(6.,15.,depth));
 return clamp(.49*density+focus,-.48,1.65)*atten;
}
fn focusedSun(pos:vec2f,depth:f32,lod:f32)->f32{
 if(lod>7.4||depth>15.){return .0;}
 let top=pos+sunShear()*depth;
 return entryFocus(top,depth,lod,band(top,12.,2),band(top,2.1,3));
}
