struct Camera { right:vec4f, up:vec4f, view:vec4f, viewport:vec4f, options:vec4f, light:vec4f, halfDir:vec4f, spare:vec4f }
struct Body { p:vec4f,q:vec4f,info:vec4f,restCoord:vec4f }
@group(0) @binding(0) var<uniform> eye:Camera;
@group(0) @binding(1) var<storage,read> bodies:array<Body>;
@group(0) @binding(2) var<storage,read> grainVolume:array<f32>;
@group(0) @binding(3) var<storage,read> shadows:array<f32>;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn easeOut(x:f32)->f32{return smoothstep(0.0,1.0,x);}
fn rotate(q:vec4f,v:vec3f)->vec3f{let t=2.0*cross(q.xyz,v);return v+t*q.w+cross(q.xyz,t);}
struct Varyings{
 @builtin(position) p:vec4f,
 @location(0) restCoord:vec3f,
 @location(1) n:vec4f,
 @location(2) info:vec4f,
 @location(3) tint:f32
}
@vertex fn mesh(@location(0) point:vec4f,@location(1) normal:vec4f)->Varyings{
 let id=u32(point.w);
 let b=bodies[id];
 let P=rotate(b.q,point.xyz)*b.p.w+b.p.xyz;
 let off=vec2f(eye.viewport.z,eye.viewport.y-eye.viewport.w);
 let screen=(vec2f(dot(P,eye.right.xyz),dot(P,eye.up.xyz))*eye.right.w+off)*2.0/eye.viewport.xy-vec2f(1);
 var o:Varyings;
 o.p=vec4f(screen,.5-dot(P,eye.view.xyz)*.003,1);
 if((eye.options.z>0&&normal.w> -2.5&&b.restCoord.z>0)||(eye.options.w>0&&normal.w< -2.5)){o.p=vec4f(0,0,3,1);}
 o.restCoord=b.restCoord.xyz+point.xyz;o.n=vec4f(rotate(b.q,normal.xyz),normal.w);o.tint=b.restCoord.w;o.info=b.info;
 if(eye.options.x==4){o.info.w=b.p.w*b.p.w*b.p.w-1.0;}
 return o;
}
@vertex fn quad(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,.999,1.0);
}
// Shared material-space shader for triangle fragments on WebGPU and SIMD Wasm.
fn noiseAt(p:vec3f)->f32{
 var x:i32=i32(floor(p.x))&63;var y:i32=i32(floor(p.y))&63;var z:i32=i32(floor(p.z))&63;
 return grainVolume[x+64*y+4096*z];
}
fn softNoise(p:vec3f)->f32{
 var t:vec3f=floor(p);
 var a:vec3f=p-t;
 var X:vec3f=vec3f(1.0,0.0,0.0);var Y:vec3f=vec3f(0.0,1.0,0.0);var Z:vec3f=vec3f(0.0,0.0,1.0);
 var l:f32=mix(mix(noiseAt(t),noiseAt(t+X),a.x),mix(noiseAt(t+Y),noiseAt(t+Y+X),a.x),a.y);
 var b:f32=mix(mix(noiseAt(t+Z),noiseAt(t+Z+X),a.x),mix(noiseAt(t+Z+Y),noiseAt(t+Z+Y+X),a.x),a.y);
 return mix(l,b,a.z);
}
fn four(a:f32)->f32{return a*a*a*a;}
fn frac1(a:f32)->f32{return a-floor(a);}
fn environment(px:f32,py:f32)->vec3f{
 var x:f32=(px-eye.viewport.z)/eye.viewport.x;var y:f32=(py-eye.viewport.w)/eye.viewport.y;
 var glow:f32=sat(1.0-(x+0.10)*(x+0.10)*1.6-(y+0.30)*(y+0.30)*2.3);
 var canvas:vec3f=vec3f(0.061,0.067,0.077)+vec3f(0.096,0.113,0.144)*glow*glow;
 var sx:f32=(px-eye.viewport.z)/eye.right.w;
 var sy:f32=(eye.viewport.w-py)/eye.right.w;
 var p:vec3f=eye.right.xyz*sx+eye.up.xyz*sy;
 p+=eye.view.xyz*((eye.up.w-p.y)/eye.view.y);
 var u:f32=p.x*eye.view.w+127.5;var v:f32=p.z*eye.view.w+127.5;
 if(u>0.0&&u<254.99&&v>0.0&&v<254.99){
   var i:i32=i32(u)+256*i32(v);
   var sh:f32=mix(mix(shadows[i],shadows[i+1],frac1(u)),mix(shadows[i+256],shadows[i+257],frac1(u)),frac1(v));
   var fade:f32=sat((127.5-max(abs(u-127.5),abs(v-127.5)))*.052);
   canvas*=1.0-0.86*sat(sh)*easeOut(fade);
 }
 return canvas;
}
fn optics(pos:vec3f,n:vec3f,field:vec4f,tint:f32,facet:f32)->vec3f{
 var grain:f32=noiseAt(pos*39.0);
 var coarse:f32=softNoise(pos*1.2);
 var keyLight:f32=sat(0.24+0.76*dot(n,eye.light.xyz));
 var fill:f32=sat(dot(n,vec3f(0.76,0.16,-0.62)));
 var ndv:f32=sat(dot(n,eye.view.xyz));
 var rim:f32=four(1.0-ndv);
 var shine:f32=four(four(sat(dot(n,eye.halfDir.xyz))));
 var side:f32=abs(n.x)*0.18+abs(n.z)*0.27;
 var damage:f32=field.z;
 var mode:i32=i32(eye.options.x);
 var mat:i32=i32(eye.options.y);
 if(facet< -2.5){
   var bright:f32=0.26+keyLight*0.46+side*0.19+shine*.24;
   var streak:f32=four(sat(0.32+0.40*softNoise(vec3f(pos.x*0.26,pos.y*0.34,pos.z*.31))+0.35*side));
   var steel:vec3f=vec3f(0.44,0.51,0.60)*(bright+streak+rim*0.25+grain*0.09);
   if(facet< -3.5){return vec3f(0.64,0.91,0.36)*(0.66+0.36*keyLight);}
   return steel;
 }
 if(mode>0){
   var color:vec3f=vec3f(0.13,0.24,0.32);
   var scale:f32=field.y;
   if(mode==1){
     color=mix(vec3f(0.075,0.15,0.27),vec3f(0.09,0.84,0.78),sat(scale*1.8));
     color=mix(color,vec3f(1.0,0.82,0.16),sat((scale-.5)*3.0));
     color=mix(color,vec3f(0.99,0.12,0.04),sat((scale-.83)*3.8));
   }
   if(mode==2){
     var t:f32=(field.x-20.0)/170.0;
     color=mix(vec3f(.36,.42,.46),vec3f(.16,.65,1.0),sat(-t*1.7));
     color=mix(color,vec3f(.84,.95,1.0),sat((-t-.60)*2.0));
     color=mix(color,vec3f(1.0,.23,.06),sat(t*1.4));
     color=mix(color,vec3f(1.0,.96,.51),sat((t-.7)*3.2));
   }
   if(mode==3){
     color=mix(vec3f(0.13,0.18,0.23),vec3f(.87,.31,.08),sat(damage*1.58));
     color=mix(color,vec3f(1.0,.89,.5),sat((damage-.58)*2.3));
   }
   if(mode==4){
     color=mix(vec3f(.48,.52,.56),vec3f(.16,.53,1.0),sat(-field.w*6.67));
     color=mix(color,vec3f(.99,.44,.15),sat(field.w*6.67));
   }
   return color*(.67+.24*keyLight+.14*tint);
 }
 var m:f32=softNoise(pos*6.8);
 var base:vec3f=vec3f(0.44,0.45,0.48);
 var gloss:f32=.19;
 if(mat==0){
   var knot:f32=pos.y-.59+.39*coarse;
   var rad:f32=sqrt((knot+2.1)*(knot+2.1)+(pos.z+.81)*(pos.z+.81));
   var g:f32=softNoise(vec3f(pos.x*.21,pos.y*6.0,pos.z*5.2));
   var ring:f32=frac1(rad*2.65+0.26*g+.04*grain);
   var fine:f32=noiseAt(vec3f(pos.x*1.75,pos.y*44.0,pos.z*39.0));
   var line:f32=four(sat(ring));
   var l:f32=.60-.27*line+.12*g+.09*grain+.125*fine+.16*coarse;
   base=vec3f(1.12,.69,.34)*l+vec3f(.02,.017,.01);
   base=mix(base,vec3f(.76,.88,.95)*(.65+.47*m),sat((field.w-.24)*(.19+grain*.32+line*.34)));
   gloss=.16+.17*field.w;
 }
 if(mat==1){
   var grains:f32=noiseAt(pos*3.9);
   var l:f32=.185+.11*grain+.07*coarse+.12*m+.18*four(grains);
   l*=1.0-.57*easeOut((m-.72)*5.0);
   base=vec3f(.88,.96,1.08)*l;
   gloss=.21;
 }
 if(mat==2){
   var bands:f32=softNoise(vec3f(pos.x*.21,pos.y*10.8,pos.z*.22));
   base=vec3f(.61,.70,.78)*(.73+.16*coarse+.07*grain+.08*bands);
   gloss=.77;
   shine+=.36*four(sat(dot(n,vec3f(-.35,.18,.916))));
 }
 if(mat==3){
   base=vec3f(.91,.63,.42)*(.78+.15*coarse+.09*grain+.12*m);
   gloss=.38;
 }
 var fresh:f32=0.0;
 if(facet>=0.0){fresh=1.0;base*=.53+.35*tint+.27*grain;gloss*=.49;}
 if(facet< -1.5){base*=.39;}
 var brightness:f32=.76+.24*tint;
 var rgb:vec3f=base*(vec3f(.27,.32,.42)+vec3f(.97,.91,.84)*keyLight+vec3f(.3,.49,.73)*fill)*brightness;
 rgb+=vec3f(1.0,.95,.88)*shine*gloss*(.5+.5*grain)+vec3f(.5,.74,1.0)*rim*(.18+.21*gloss);
 var heat:f32=sat((field.x-60.0)/140.0);
 rgb+=vec3f(.29,.055,.012)*heat*(.8+.4*fresh);
 return rgb;
}

@fragment fn solid(i:Varyings)->@location(0) vec4f{return vec4f(optics(i.restCoord,i.n.xyz,i.info,i.tint,i.n.w),1.0);}
@fragment fn floorFrag(@builtin(position)p:vec4f)->@location(0) vec4f{return vec4f(environment(p.x,p.y),1.0);}
