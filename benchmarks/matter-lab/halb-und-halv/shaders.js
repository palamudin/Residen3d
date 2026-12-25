const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform mat4 model,VP;
uniform vec3 line;
uniform float side,blade,object,travel;
out vec3 P,N,Q;
out vec2 U;
out float plane;
void main(){
 Q=pos;U=uv;plane=dot(line.xy,pos.xz)-line.z;
 vec3 p=pos;
 if(object<-.5){
    // Chip releases are indexed by the bond sample. Travel stops at the board.
    float t=clamp((travel-.73*uv.y)*4.,0.,1.);
    p.z+=sign(pos.z)*(.09*sin(t*3.14159)-.16*(1.-t));
    p.y+=.18*4.*t*(1.-t);
    if(t==0.)p.y=-.15;
 }
 if(object==1. && side==0. && blade>=0.){
    float w=exp(-abs(plane)*29.)*smoothstep(-.085,.06,p.y-blade);
    p.y-=min(.052*w,p.y*.3);p.xz+=line.xy*.012*w*sign(plane);
 }
 P=(model*vec4(p,1.)).xyz; N=mat3(model)*normal;
 gl_Position=VP*vec4(P,1.);
}`;
const common=`#version 300 es
precision highp float;
in vec3 P,N,Q;
in vec2 U;
in float plane;
uniform float side,blade,object,mat;
void clip(){
 if(object>.5){
   if(side!=0.&&plane*side<-.00001&&mat!=14.)discard;
   if(side==0.&&blade>=0.&&abs(plane)<.010&&Q.y>blade)discard;
 }
}
`;
const depthFrag=common+`void main(){clip();}`;
const frag=common+`
precision highp sampler3D;
precision highp sampler2DShadow;
uniform sampler2D texUnder,texFill,texMask,texBench,texSkin,texCrumb,texBread;
uniform sampler2DShadow texShadow;
uniform sampler3D texVolume;
uniform vec3 line;
uniform float held,kind,lifted,spread,focus,park;
uniform vec4 footprint;
uniform float sight,pin;
uniform vec3 eye;
uniform mat4 model,lightVP;
out vec4 color;
const vec3 sun=vec3(-.531,.744,-.405);
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float noise(vec2 x){
 vec2 p=floor(x),q=fract(x);q=q*q*(3.-2.*q);
 return mix(mix(hash(p),hash(p+vec2(1,0)),q.x),mix(hash(p+vec2(0,1)),hash(p+1.),q.x),q.y);
}
vec3 atlas(sampler2D tx,vec2 uv,vec2 quadrant){
 return texture(tx,quadrant*.5+.004+.492*uv).rgb;
}
vec2 wrap(vec2 uv){return 1.-abs(mod(uv,2.)-1.);}
vec3 bump(vec3 n,float h,float factor){
 vec3 x=dFdx(P),y=dFdy(P),a=cross(y,n),b=cross(n,x);
 float d=dot(x,a);
 return normalize(abs(d)*n-factor*sign(d)*(dFdx(h)*a+dFdy(h)*b)+.000000001*n);
}
float shade(vec3 n){
 vec3 st=(lightVP*vec4(P+n*.0032,1.)).xyz*.5+.5;
 st.z-=.00036;
 if(max(abs(st.x-.5),abs(st.y-.5))>.49)return 1.;
 float t=0.,r=(mat<3.?.0052:.00132);
 vec2 q=vec2(.88,.48);
 for(int k=0;k<12;k++){
   t+=texture(texShadow,st+vec3(q*r*sqrt((float(k)+.5)/12.),0));
   q=mat2(-.7374,.6755,-.6755,-.7374)*q;
 }
 return t/12.;
}
float windowLight(vec3 R){
 vec3 a=normalize(vec3(-.62,.51,-.66)),x=normalize(cross(a,vec3(0.,1.,0.)));
 vec2 p=vec2(dot(R,x),dot(R,cross(x,a)));
 float rect=(1.-smoothstep(.39,.54,abs(p.x)))*(1.-smoothstep(.5,.66,abs(p.y)));
 return step(.0,dot(a,R))*rect*(.35+.65*smoothstep(.006,.048,abs(p.x)-.02));
}
vec3 environment(vec3 r){
 float sky=smoothstep(-.2,.08,r.y);
 float stripe=smoothstep(.66,.75,sin(10.*r.x+6.*r.y));
 return mix(vec3(.23,.155,.082),vec3(.27,.29,.33)+.19*stripe,sky)+vec3(.86,.87,.84)*windowLight(r)+vec3(.23,.25,.28)*pow(max(0.,dot(r,normalize(vec3(.75,.6,.3)))),8.);
}
vec2 food(vec3 p){return textureLod(texVolume,vec3(.5+.5*p.xz,p.y),0.).rg;}
vec2 toKnife(vec2 p){
 return mat2(footprint.z,footprint.w,-footprint.w,footprint.z)*(p-footprint.xy);
}
float contact(vec2 z,float side){
 float pivot=line.z*.5+side*.447,angle=.398*side*spread;
 vec2 p=toKnife(z)-vec2(pivot+side*.417*spread,.01*spread);
 p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p+vec2(pivot,0.);
 float border=side==0.?1.:smoothstep(-.095,.099,(p.x-line.z)*side);
 vec2 uv=mat2(line.x,line.y,-line.y,line.x)*p*.5+.5;
 return border*(.7*textureLod(texMask,uv,6.2).a+.3*textureLod(texMask,uv,7.75).a);
}
void main(){
 clip();
 vec3 n=normalize(N),v=normalize(eye-P),albedo=vec3(.5),r=reflect(-v,n);
 vec3 hn=normalize(sun+v);
 vec2 uv=Q.xz*.5+.5;
 float spec=.07,power=38.,ao=1.,wrapLight=.25,sheen=.0;
 float cavity=0.,warmth=.0,scatterLight=0.;
 if(mat==0.){
   albedo=atlas(texBench,wrap(.43+P.xz*.162),vec2(1,0));
   n=bump(n,albedo.r,.012);
   float c=distance(P.xz,vec2(2.48,-2.36));
   ao=(.5+.5*smoothstep(1.63,2.1,length(P.xz)))*(.48+.52*smoothstep(.57,.94,c));
   spec=.032;
 }else if(mat==1.){
   vec2 grainUV=mat2(.95,-.31,.31,.95)*P.xz;
   vec2 tuv=.5+.28*grainUV+vec2(0.,P.y*.18);
   albedo=atlas(texBench,tuv,vec2(0))*vec3(1.12,1.16,1.18);
   float groove=exp(-pow(abs(U.x-1.566)*32.,2.));
   float rim=smoothstep(1.70,1.751,U.x);
   ao=1.-.38*groove;
   float foot=spread==0.?contact(P.xz,0.):max(held==-1.?0.:contact(P.xz,-1.),held==1.?0.:contact(P.xz,1.));
   ao*=1.-.77*foot*(spread==0.?1.-lifted:1.);
   ao*=1.-.36*park*(1.-spread)*exp(-7.*abs(P.x-(1.69+.25*P.z)));
   float scratch=texture(texBench,tuv*.49+.004).r;
   n=bump(n,scratch,.0045);
   spec=.135;power=23.;sheen=.095;
 }else if(mat==2.){
   vec2 tc=wrap(U*vec2(1.07,2.94));
   albedo=atlas(texBench,tc,vec2(0,1))*1.27;
   n=bump(n,albedo.r,.002);
   ao=.63+.37*smoothstep(-.21,.11,P.y);spec=.027;wrapLight=.39;
 }else if(mat==3.||mat==4.){
   float brushed=noise(vec2(Q.z*9.,(Q.y+Q.x)*1420.));
   float grind=noise(vec2(Q.z*640.,Q.y*5.));
   vec3 e=environment(r);
   float shine=smoothstep(-.14,.5,r.y)*.16;
   float steel=.53+.11*brushed+.045*grind+.07*cos(Q.z*2.15)+shine;
   albedo=mix(vec3(.96,.989,1.)*steel,e,mat==4.?.54:.25);
   albedo+=mat==4.?.138:.038;
   albedo*=.82+.135*smoothstep(-.42,.63,r.x)+.043*cos(4.*Q.z+3.*Q.y);
   albedo=mix(albedo,vec3(.255,.186,.128),.091*(1.-smoothstep(.15,.385,Q.y))); 
   spec=.29;power=90.;sheen=.17;wrapLight=.75;
   ao=1.-.16*sat((.7-P.y)*3.)*exp(-pow(abs(P.z)*1.14,2.));
   if(park<.98){
     // Brushed steel. The rolled edge catches the window, while the flank
     // picks up blurred pastry and walnut colour as the wrist turns.
     float y=sat(Q.y/.548);
     vec3 ray=normalize(r+model[1].xyz*(.12*(y-.5)+.011*(brushed-.5)));
     vec3 env=environment(ray);
     if(ray.y<-.025){
       vec2 onWood=P.xz-ray.xz*P.y/ray.y;
       vec2 local=toKnife(P.xz+ray.xz*max(.0,P.y-.43)/(-ray.y));
       vec2 breadUV=mat2(line.x,line.y,-line.y,line.x)*local*.5+.5;
       vec3 wood=textureLod(texBench,clamp(.25+.136*onWood,.01,.49),5.).rgb;
       float w=(1.-smoothstep(1.57,1.76,length(onWood)));
       vec3 bounce=mix(vec3(.16,.17,.18),wood,w);
       float inBread=textureLod(texMask,clamp(breadUV,0.,1.),6.).a;
       vec3 bun=textureLod(texBread,clamp(breadUV,0.,1.),5.6).rgb;
       bounce=mix(bounce,bun,inBread*.92);
       env=mix(env,bounce,smoothstep(.03,.24,-ray.y));
     }
     float streak=dot(ray,vec3(-.41,.51,.66))+.089*Q.z+.17*y;
     float shineBand=.20*exp(-pow(abs(streak+.54)*4.25,2.))+.26*exp(-pow(abs(streak-.15)*6.,2.));
     vec3 gloss=vec3(.066,.078,.096)+.33*env+vec3(.95,.976,1.)*(shineBand+.08*y);
     albedo+=gloss*(1.-park)*(mat==3.?.63:.29);
     albedo*=1.-.09*(1.-park);
   }
 }else if(mat==5.){
   float grainU=U.y*44.+1.6*noise(vec2(Q.z*1.7,U.y*18.));
   float wood=.48*noise(vec2(Q.z*1.36,grainU))+.40*noise(vec2(Q.z*7.,grainU*4.))+.12*noise(vec2(Q.z*9.,grainU*17.));
   albedo=mix(vec3(.165,.07,.033),vec3(.68,.35,.132),wood);spec=.22;power=50.;sheen=.15;
 }else if(mat==6.){
   albedo=vec3(.87,.58,.24);spec=.68;power=95.;sheen=.26;
 }else if(mat<11.){
   float pores=noise((Q.xz+Q.y)*257.);
   if(mat==7.){albedo=vec3(.132,.271,.257)*(.935+.14*pores)*(.89+.11*smoothstep(.05,.22,pores));spec=.32;power=94.;sheen=.31;}
   if(mat==8.){albedo=vec3(.89,.81,.68);sheen=.28;}
   if(mat==9.){albedo=vec3(.136,.060,.025)+.09*noise(Q.xz*8.);spec=.21;power=132.;sheen=.32;}
   if(mat==10.){albedo=vec3(.75,.49,.28)*(.74+.34*pores);spec=.28;power=100.;}
   ao=.6+.4*smoothstep(0.,.24,Q.y);
 }else if(mat==11.){
   vec3 a=texture(texBread,uv).rgb;
   bool flake=kind==1.||kind==2.||kind==6.||kind==7.;
   vec2 wall=vec2(atan(Q.x,Q.z)*.63,Q.y*1.4+sin(Q.z*7.+Q.x*4.)*.05);
   vec3 crust=atlas(texSkin,wrap(wall+vec2(.41,.84)),vec2(flake?1:0,0));
   vec2 bottomMap=kind==0.?vec2(0,0):flake?vec2(1,0):kind==5.?vec2(0,1):vec2(1);
   vec3 base=atlas(texUnder,uv,bottomMap);
   float toast=noise(Q.xz*18.)+.26*noise(Q.xz*71.);
   base*=mix(vec3(.807,.754,.683),vec3(1.12,1.115,1.1),sat(toast));
   float t=smoothstep(.06,.83,U.x);
   float inside=smoothstep(.2,.35,Q.y);
   float mantle=kind==5.?smoothstep(-.06,.47,U.x):mix(t*.24,t,inside);
   crust*=mix(vec3(.685,.54,.465),vec3(.979,.941,.92),smoothstep(.022,.24,Q.y));
   albedo=mix(crust,a,mantle);
   if(kind==5.)albedo=mix(albedo,vec3(.48,.199,.08),.13);
   float underside=(1.-smoothstep(-1.,-.02,U.x));
   float crevice=(kind==5.||kind==7.)?underside*smoothstep(.013,.108,Q.y):0.;
   base*=mix(vec3(1.),vec3(.58,.423,.35),crevice);
   albedo=mix(base,albedo,smoothstep(.009,.121,Q.y)*(1.-.84*crevice));
   float pool=kind==1.||kind==4.?smoothstep(.21,.75,U.y):0.;
   float glaze=smoothstep(.5,.94,a.b);
   float height=dot(albedo,vec3(.36,.5,.14));
   float micro=noise((Q.xz+Q.y*.32)*430.);
   n=bump(n,height+.06*micro,mix(.0045,.013,mantle)*(1.-pool*.31));
   ao=mix(.53+.47*smoothstep(0.,.195,Q.y),1.,lifted)*(1.-.13*U.y*(1.-pool));
   if(blade>=0.&&side==0.)ao*=1.-.54*exp(-abs(plane)*18.)*smoothstep(-.08,.05,Q.y-blade);
   spec=mix(.048,mix(flake?.085:.153,.48,pool)+glaze*.095,smoothstep(.012,.124,Q.y));power=mix(47.,155.,pool);
   sheen=.049+.25*pool;wrapLight=.43;
   albedo*=vec3(.995,.99,.985);
 }else if(mat==12.){
   if(U.x<.5)albedo=mix(vec3(.81,.76,.68),vec3(1.,.996,.968),U.y);
   else if(U.x<1.5)albedo=vec3(.275,.16,.08)*(.56+U.y);
   else if(U.x<2.5)albedo=mix(vec3(.55,.24,.051),vec3(1.,.72,.346),U.y);
   else if(U.x<3.5)albedo=vec3(.99,.97,.94)*(.85+U.y*.2);
   else if(U.x<4.5)albedo=vec3(.138,.12,.155)*(.54+U.y);
   else if(U.x<5.5)albedo=mix(vec3(.57,.266,.067),vec3(1.,.83,.55),U.y);
   else albedo=vec3(.63,.035,.066)*(.76+U.y*.32);
   spec=U.x==6.?.48:.109;power=49.;wrapLight=.62;
 }else{
   // Coordinates stay fixed in the pastry even after cutting and picking it up.
   vec3 localV=v*mat3(model);
   vec3 dir=-normalize(localV);
   vec3 outward=-sign(side)*normalize(vec3(dot(N,model[0].xyz),0.,dot(N,model[2].xyz)));
   n=normalize(-N*side);
   if(dot(n,v)<.0)discard;
   vec3 p=Q-dir*.0005;
   p+=.0031*(vec3(noise(Q.xz*119.+Q.y*73.),noise(Q.zx*111.-Q.y*118.),noise(vec2(Q.x+Q.z,Q.y)*131.))-.5);
   float e=.00335;
   vec2 f=food(p);
   float nearwall=f.r,travel=0.;
   for(int i=0;i<32;i++){
     if(f.r>.475)break;
     float stepLen=e*(i<12?1.:1.84);travel+=stepLen;p+=dir*stepLen;f=food(p);
   }
   vec3 d=vec3(e,0,0);
   vec3 grad=vec3(food(p-d.xyy).r-food(p+d.xyy).r,food(p-d.yxy).r-food(p+d.yxy).r,food(p-d.yyx).r-food(p+d.yyx).r);
   float edge=smoothstep(.04,.41,length(grad));
   // Resolve the actual arrival at the far wall. Interior rays sample
   // blockage toward the window, accumulating warm colour from nearby walls.
   vec3 cutN=n;
   float open=1.-smoothstep(.45,.72,nearwall);
   vec3 wallN=normalize(mat3(model)*grad+.0001*cutN);
   n=normalize(mix(cutN,wallN,edge*open*.92));
   if(open>.01){
     vec3 beam=normalize(sun+cutN*(1.28-dot(cutN,sun)));
     float run=travel*max(.06,dot(cutN,v))/dot(cutN,beam);
     vec3 lightRay=beam*mat3(model);
     float occlusion=0.;
     for(int h=0;h<6;h++){
       float u=(float(h)+.61)/6.;
       occlusion+=food(p+lightRay*run*u).r*(1.2-.55*u);
     }
     cavity=open*(1.-exp(-.85*occlusion))*smoothstep(.001,.017,travel);
     warmth=open*min(1.,.16+travel*8.);
   }
   bool layer=kind==7.||kind==1.||kind==6.||kind==2.;
   vec2 st=vec2(dot(p.xz,vec2(-outward.z,outward.x)),p.y);
   vec3 detail=atlas(texCrumb,wrap(st*1.17+.57),vec2(layer?1.:0.,0));
   float fiber=noise(518.*st+7.*sin(st.yx*8.));
   float tiny=noise(st*vec2(143.,244.)+1.5*sin(st.yx*51.));
   vec3 dough=atlas(texFill,wrap(st*1.94+.315),vec2(0,1));
   float tone=mix(detail.g-.78,dough.g-.731,layer?.25:.68);
   albedo=(layer?vec3(.99,.813,.49):vec3(.967,.838,.637))*(.969+.756*tone+.075*(fiber-.5)+.085*(tiny-.5));
   vec3 fill=atlas(texFill,wrap(st*3.2+.64),vec2(1))*vec3(.79,.73,.61)*(.83+.35*tiny);
   if(kind==1.)fill=p.y<.159?vec3(.819,.497,.221)*(.82+.29*fiber):atlas(texFill,wrap(st*1.87+.41),vec2(1,0))*vec3(1.16,.84,.91);
   if(kind==4.)fill=atlas(texFill,wrap(st*1.49+.363),vec2(0))*vec3(1.,.99,.828);
   if(kind==6.)fill=vec3(.788,.461,.19)*(.83+.28*fiber);
   if(kind==5.)fill=vec3(.92,.87,.72);
   float j=smoothstep(.012,.975,f.g+(fiber-.5)*.17+(tiny-.5)*.19);
   if(kind==1.&&p.y>.16){
      float stain=max(max(food(p+vec3(.014,.024,.0)).g,food(p+vec3(-.017,.028,.0)).g),max(food(p+vec3(0.,.021,.022)).g,food(p+vec3(0.,.009,-.021)).g));
      albedo*=mix(vec3(1.),vec3(.95,.51,.49),stain*(.17+.53*tiny));
   }
   albedo=mix(albedo,fill,j);
   scatterLight=(1.-j)*(1.-smoothstep(.72,.97,nearwall))*(layer?.089:mix(.208,.356,noise(st*6.4))); 
   albedo*=mix(vec3(1.),vec3(1.132,1.046,.886),warmth);
   albedo*=mix(vec3(1.),vec3(.938,.834,.689),cavity*(layer?.86:.635));
   float rim=1.-smoothstep(.002,.023+.012*tiny,min(U.x,U.y));
   albedo=mix(albedo,vec3(.63,.31,.095)*(.69+.48*fiber),rim*(1.-j));
   ao=(.924+.076*smoothstep(.02,.84,nearwall))*mix(layer?.62:.802,1.,exp(-travel*22.))*(1.-.086*edge*(1.-nearwall));
   ao*=mix(.7,1.,smoothstep(0.,.1,P.y)+lifted*(1.-smoothstep(0.,.1,P.y)));
   spec=.027+j*((kind==1.||kind==4.)?.39:.105);power=57.+64.*j;
   sheen=.02+.12*j;wrapLight=layer?.405:.64;
   n=bump(n,mix(tone+.1*fiber+.07*tiny,fill.g+.15*fill.r,j),mix(.00265,.015,j));
   if(kind==4.||kind==1.){spec+=.25*j;sheen+=.19*j;}
 }
 float sh=shade(n)*(1.-.72*cavity),face=max(0.,dot(v,n));
 float k=sat((dot(n,sun)+wrapLight)/(1.+wrapLight));
 float bounce=sat(dot(n,vec3(.26,.63,.66)));
 float top=sat(n.y);
 float fres=pow(1.-face,4.);
 float sunlit=1.;
 if(object<.5&&mat<3.)sunlit=.72+.28*smoothstep(-.81,.02,sin(6.4*P.z-2.3*P.x+.7));
 vec3 ambient=mix(vec3(.521,.453,.410),vec3(.644,.641,.667),.51+.49*n.y);
 ambient+=.185*bounce;
 vec3 light=ambient+vec3(.487,.464,.427)*k*sh*sunlit;
 vec3 outc=albedo*light*ao;
 float reflection=pow(max(0.,dot(n,hn)),power);
 outc+=spec*sh*sunlit*reflection;
 outc+=sheen*environment(reflect(-v,n))*(.17+.73*fres);
 // A fine sight line lies directly below the raised edge. No mass information.
 if(sight>0. && (mat==1.||mat==11.||mat==12.)){
   vec2 q=toKnife(P.xz);
   float x=abs(q.x-line.z),w=clamp(fwidth(q.x),.001,.018);
   float span=1.-smoothstep(1.17,1.21,abs(q.y));
   float tip=length(vec2(x,abs(q.y)-1.18));
   float pivot=length(vec2(x,q.y-pin));
   float width=max(.0026,w*.61);
   float mark=min(min(x-width,tip-.014),abs(pivot-.029)-width);
   float guide=1.-smoothstep(-w*.44,w*.55,mark);
   float rim=1.-smoothstep(w*.4,.004+w*1.35,mark);
   outc=mix(outc,vec3(.115,.045,.009),.75*rim*sight*span);
   outc=mix(outc,vec3(1.,.867,.545),guide*span*sight*(mat==1.?.96:.87));
 }
 outc+=.04*fres*sh;
 outc=outc*(1.055-.07*max(outc-.46,vec3(0.)))-.02;
 float z=1./gl_FragCoord.w;
 float blur=lifted>.5?(object>.5&&side==held?0.:1.):smoothstep(.72,2.42,abs(z-focus))*.47;
 if(mat>=3.&&mat<=6.&&lifted<.5)blur*=mix(.42,1.,park);
 color=vec4(mix(outc,vec3(.965,.85,.665),scatterLight),blur);
}`;
const screenVS=`#version 300 es
out vec2 uv;
void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const screenFS=`#version 300 es
precision highp float;
uniform sampler2D texFrame;
uniform float lifted;
in vec2 uv;
out vec4 o;
void main(){
 vec4 a=texture(texFrame,uv);
 float blur=a.a;
 vec3 c=a.rgb;
 if(blur>.92){ vec2 d=vec2(6.1)/vec2(textureSize(texFrame,0));c=.155*(textureLod(texFrame,uv+d,3.82).rgb+textureLod(texFrame,uv-d,3.82).rgb+textureLod(texFrame,uv+vec2(d.x,-d.y),3.82).rgb+textureLod(texFrame,uv+vec2(-d.x,d.y),3.82).rgb); }else if(blur>.04){
   vec2 px=1./vec2(textureSize(texFrame,0));
   float w=1.;
   vec2 q=vec2(1,0);
   for(int i=0;i<16;i++){
     q=mat2(-.7374,.6755,-.6755,-.7374)*q;
     vec4 s=texture(texFrame,uv+px*q*sqrt(float(i)+1.)*blur*3.1);
     float b=smoothstep(.001,.06,s.a);c+=s.rgb*b;w+=b;
   }
   c/=w;c*=1.-.44*lifted;
 }
 if(blur>.92)c=mix(a.rgb,c,lifted);
 float vignette=dot(uv-.5,uv-.5);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 o=vec4(c*(1.032-.37*vignette)+.012*(grain-.5),1.);
}`;
