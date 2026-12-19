// Shared material-space shader for triangle fragments on WebGPU and SIMD Wasm.
fn float noiseAt(v3 p){
 int x=i32(floor(p.x))&63;int y=i32(floor(p.y))&63;int z=i32(floor(p.z))&63;
 return grainVolume[x+64*y+4096*z];
}
fn float softNoise(v3 p){
 v3 t=floor3(p);
 v3 a=p-t;
 v3 X=V(1.0,0.0,0.0);v3 Y=V(0.0,1.0,0.0);v3 Z=V(0.0,0.0,1.0);
 float l=mix(mix(noiseAt(t),noiseAt(t+X),a.x),mix(noiseAt(t+Y),noiseAt(t+Y+X),a.x),a.y);
 float b=mix(mix(noiseAt(t+Z),noiseAt(t+Z+X),a.x),mix(noiseAt(t+Z+Y),noiseAt(t+Z+Y+X),a.x),a.y);
 return mix(l,b,a.z);
}
fn float four(float a){return a*a*a*a;}
fn float frac1(float a){return a-floor(a);}
fn v3 environment(float px,float py){
 float x=(px-eye.viewport.z)/eye.viewport.x;float y=(py-eye.viewport.w)/eye.viewport.y;
 float glow=sat(1.0-(x+0.10)*(x+0.10)*1.6-(y+0.30)*(y+0.30)*2.3);
 v3 canvas=V(0.061,0.067,0.077)+V(0.096,0.113,0.144)*glow*glow;
 float sx=(px-eye.viewport.z)/eye.right.w;
 float sy=(eye.viewport.w-py)/eye.right.w;
 v3 p=eye.right.xyz*sx+eye.up.xyz*sy;
 p+=eye.view.xyz*((eye.up.w-p.y)/eye.view.y);
 float u=p.x*eye.view.w+127.5;float v=p.z*eye.view.w+127.5;
 if(u>0.0&&u<254.99&&v>0.0&&v<254.99){
   int i=i32(u)+256*i32(v);
   float sh=mix(mix(shadows[i],shadows[i+1],frac1(u)),mix(shadows[i+256],shadows[i+257],frac1(u)),frac1(v));
   float fade=sat((127.5-max(abs(u-127.5),abs(v-127.5)))*.052);
   canvas*=1.0-0.86*sat(sh)*easeOut(fade);
 }
 return canvas;
}
fn v3 optics(v3 pos,v3 n,v4 field,float tint,float facet){
 float grain=noiseAt(pos*39.0);
 float coarse=softNoise(pos*1.2);
 float keyLight=sat(0.24+0.76*dot(n,eye.light.xyz));
 float fill=sat(dot(n,V(0.76,0.16,-0.62)));
 float ndv=sat(dot(n,eye.view.xyz));
 float rim=four(1.0-ndv);
 float shine=four(four(sat(dot(n,eye.halfDir.xyz))));
 float side=abs(n.x)*0.18+abs(n.z)*0.27;
 float damage=field.z;
 int mode=i32(eye.options.x);
 int mat=i32(eye.options.y);
 if(facet< -2.5){
   float bright=0.26+keyLight*0.46+side*0.19+shine*.24;
   float streak=four(sat(0.32+0.40*softNoise(V(pos.x*0.26,pos.y*0.34,pos.z*.31))+0.35*side));
   v3 steel=V(0.44,0.51,0.60)*(bright+streak+rim*0.25+grain*0.09);
   if(facet< -3.5){return V(0.64,0.91,0.36)*(0.66+0.36*keyLight);}
   return steel;
 }
 if(mode>0){
   v3 color=V(0.13,0.24,0.32);
   float scale=field.y;
   if(mode==1){
     color=mix(V(0.075,0.15,0.27),V(0.09,0.84,0.78),sat(scale*1.8));
     color=mix(color,V(1.0,0.82,0.16),sat((scale-.5)*3.0));
     color=mix(color,V(0.99,0.12,0.04),sat((scale-.83)*3.8));
   }
   if(mode==2){
     float t=(field.x-20.0)/170.0;
     color=mix(V(.36,.42,.46),V(.16,.65,1.0),sat(-t*1.7));
     color=mix(color,V(.84,.95,1.0),sat((-t-.60)*2.0));
     color=mix(color,V(1.0,.23,.06),sat(t*1.4));
     color=mix(color,V(1.0,.96,.51),sat((t-.7)*3.2));
   }
   if(mode==3){
     color=mix(V(0.13,0.18,0.23),V(.87,.31,.08),sat(damage*1.58));
     color=mix(color,V(1.0,.89,.5),sat((damage-.58)*2.3));
   }
   if(mode==4){
     color=mix(V(.48,.52,.56),V(.16,.53,1.0),sat(-field.w*6.67));
     color=mix(color,V(.99,.44,.15),sat(field.w*6.67));
   }
   return color*(.67+.24*keyLight+.14*tint);
 }
 float m=softNoise(pos*6.8);
 v3 base=V(0.44,0.45,0.48);
 float gloss=.19;
 if(mat==0){
   float knot=pos.y-.59+.39*coarse;
   float rad=root((knot+2.1)*(knot+2.1)+(pos.z+.81)*(pos.z+.81));
   float g=softNoise(V(pos.x*.21,pos.y*6.0,pos.z*5.2));
   float ring=frac1(rad*2.65+0.26*g+.04*grain);
   float fine=noiseAt(V(pos.x*1.75,pos.y*44.0,pos.z*39.0));
   float line=four(sat(ring));
   float l=.60-.27*line+.12*g+.09*grain+.125*fine+.16*coarse;
   base=V(1.12,.69,.34)*l+V(.02,.017,.01);
   base=mix(base,V(.76,.88,.95)*(.65+.47*m),sat((field.w-.24)*(.19+grain*.32+line*.34)));
   gloss=.16+.17*field.w;
 }
 if(mat==1){
   float grains=noiseAt(pos*3.9);
   float l=.185+.11*grain+.07*coarse+.12*m+.18*four(grains);
   l*=1.0-.57*easeOut((m-.72)*5.0);
   base=V(.88,.96,1.08)*l;
   gloss=.21;
 }
 if(mat==2){
   float bands=softNoise(V(pos.x*.21,pos.y*10.8,pos.z*.22));
   base=V(.61,.70,.78)*(.73+.16*coarse+.07*grain+.08*bands);
   gloss=.77;
   shine+=.36*four(sat(dot(n,V(-.35,.18,.916))));
 }
 if(mat==3){
   base=V(.91,.63,.42)*(.78+.15*coarse+.09*grain+.12*m);
   gloss=.38;
 }
 float fresh=0.0;
 if(facet>=0.0){fresh=1.0;base*=.53+.35*tint+.27*grain;gloss*=.49;}
 if(facet< -1.5){base*=.39;}
 float brightness=.76+.24*tint;
 v3 rgb=base*(V(.27,.32,.42)+V(.97,.91,.84)*keyLight+V(.3,.49,.73)*fill)*brightness;
 rgb+=V(1.0,.95,.88)*shine*gloss*(.5+.5*grain)+V(.5,.74,1.0)*rim*(.18+.21*gloss);
 float heat=sat((field.x-60.0)/140.0);
 rgb+=V(.29,.055,.012)*heat*(.8+.4*fresh);
 return rgb;
}
