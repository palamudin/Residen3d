// Shared numerical source for Wasm and WebGPU.
// Local coordinates are cells. Optical grain relief is excluded from the ledger.
static inline int cell(float x,float z){return i32(clamp(x,0.0f,191.0f))+192*i32(clamp(z,0.0f,191.0f));}
static inline int texel(float x,float z){return i32(clamp(x,0.0f,767.0f))+768*i32(clamp(z,0.0f,767.0f));}
static inline float curve(float x){return x*x*(3.0f-2.0f*x);}
static inline float fourth(float x){return square(square(x));}
static inline float fleck(float x,float z){
 uint n=u32(floor(x*23.0f+3904.0f))*193637u+u32(floor(z*23.0f+5163.0f))*913033u;
 n=(n^(n>>16u))*2246822519u;n=(n^(n>>13u))*3266489917u;
 return f32(n>>8u)*0.000000059604645f;
}
static inline v4 grainInfo(float u,float v){
 float x=u*4.0f-.5f;float z=v*4.0f-.5f;
 float i=floor(x);float j=floor(z);float a=x-i;float b=z-j;
 return mix(mix(detail[texel(i,j)],detail[texel(i+1.0f,j)],a),mix(detail[texel(i,j+1.0f)],detail[texel(i+1.0f,j+1.0f)],a),b);
}
static inline float microFade(float pack,float wet){
 return (1.0f-rig.control.x*pack)*(1.0f-rig.control.y*ease((wet-.68f)*3.125f));
}
static inline float vertexH(float u,float v){
 float x=u-.5f;float z=v-.5f;float i=floor(x);float j=floor(z);
 float a=x-i;float b=z-j;
 v4 s=mix(mix(field[cell(i,j)].state,field[cell(i+1.0f,j)].state,a),mix(field[cell(i,j+1.0f)].state,field[cell(i+1.0f,j+1.0f)].state,a),b);
 return s.x+grainInfo(u,v).x*microFade(s.y,s.z);
}
static inline v3 floorColor(float px,float py){
 float x=(px-rig.port.z)/rig.port.x;float y=(py-rig.port.w)/rig.port.y;
 float radial=sat(1.0f-1.7f*square(x+.13f)-1.3f*square(y+.28f));
 v3 col=V(.057f,.064f,.077f)+V(.099f,.119f,.15f)*square(radial);
 float sx=(px-rig.port.z)/rig.right.w;
 float sy=(rig.port.w-py)/rig.right.w;
 v3 base=rig.right.xyz*sx+rig.up.xyz*sy;
 v3 pos=base+rig.view.xyz*((-16.0f-base.y)/rig.view.y);
 float contact=max(abs(pos.x),abs(pos.z))-96.0f;
 float pen=1.0f-ease((contact+2.0f)/29.0f);
 float dark=1.0f-ease(contact/4.2f);
 v3 shadowPos=pos+rig.key.xyz*(19.0f/max(.28f,rig.key.y));
 float q=max(abs(shadowPos.x),abs(shadowPos.z))-96.0f;
 return col*(1.0f-.37f*pen)*(1.0f-.45f*dark)*(1.0f-.39f*(1.0f-ease((q+9.0f)/22.0f)));
}
static inline v3 tintMap(float val){
 v3 c=mix(V(.068f,.23f,.44f),V(.119f,.777f,.753f),sat(val*2.25f));
 c=mix(c,V(1.0f,.85f,.33f),sat((val-.43f)*3.1f));
 return mix(c,V(1.0f,.243f,.128f),sat((val-.74f)*3.86f));
}
static inline v3 soil(float u,float v,float h,int side,int mode){
 float x=u-.5f;float z=v-.5f;float i=floor(x);float j=floor(z);
 float a=x-i;float b=z-j;int l=cell(i,j);int r=cell(i+1.0f,j);
 int t=cell(i,j+1.0f);int y=cell(i+1.0f,j+1.0f);
 v4 s=mix(mix(field[l].state,field[r].state,a),mix(field[t].state,field[y].state,a),b);
 v4 slope=mix(mix(field[l].slope,field[r].slope,a),mix(field[t].slope,field[y].slope,a),b);
 float vis=mix(mix(light[l],light[r],a),mix(light[t],light[y],a),b);
 float wet=s.z;float pack=s.y;
 float dx=slope.x;float dz=slope.y;float ao=slope.z;
 float U=u;float W=v;float dist=max(0.0f,s.x-h);
 int mat=i32(rig.settings.x);
 if(side!=0){
  if(side<3){U=v;}
  W=h*1.27f+77.0f;
  vis=1.0f;ao=.62f+.29f*sat(h*.061f);
  pack*=sat(1.0f-dist*.03f);wet*=.94f;
 }
 v4 g=grainInfo(U,W);
 float rnd=fleck(U,W);float salt=fleck(U*.411f,W*.411f);float rough=rig.color.w;
 float micro=microFade(pack,wet);float val=g.w;
 float spark=0.0f;float scatter=0.0f;float wetGloss=0.0f;float shade=1.0f;
 v3 base=rig.color.xyz;
 float fuzz=(rnd-.5f)*.116f+(salt-.5f)*.067f;
 if(mat==0){
  float grain=.74f+.49f*val+.153f*(salt-.5f)+.21f*(rnd-.5f);
  base*=grain;
  base=mix(base,V(.977f,.898f,.72f),.3f*ease((salt-.973f)*37.0f)*rnd);
  base*=1.0f-.42f*ease((.06f-rnd)*23.0f);
  spark=.20f;rough=.89f-.38f*wet-.105f*pack;
  fuzz*=1.27f;
 }else if(mat==1||mat==2){
  scatter=.65f-.28f*pack;
  float crystal=ease((rnd-.971f)*35.0f);
  spark=.82f;fuzz*=.58f;
  base*=.94f+.095f*val+.044f*salt+.03f*crystal;
  base=mix(base,V(.595f,.744f,.86f),.50f*pack+.25f*wet);
  rough=.84f-.38f*pack-.23f*wet;
 }else if(mat==3){
  float hue=ease((val-.31f)*2.04f);
  base=mix(V(.212f,.217f,.235f),V(.73f,.71f,.66f),hue);
  base=mix(base,V(.58f,.405f,.28f),.32f*ease((g.x-.39f)*3.4f));
  base*=.81f+.33f*rnd+.12f*salt;
  shade=.69f+.31f*sat(.56f+1.48f*g.x);
  rough=.82f-.44f*wet;fuzz*=.597f;spark=.13f;
 }else if(mat==4){
  base*=.44f+.88f*val+.23f*rnd+.064f*salt;
  base=mix(base,V(.67f,.469f,.28f),ease((val-.76f)*6.4f)*.65f);
  shade=.62f+.38f*sat(.71f+3.14f*g.x);
  rough=.94f-.47f*wet-.09f*pack;
 }else if(mat==5){
  base*=.72f+.46f*val+.073f*rnd;
  base*=1.0f-.16f*pack;
  rough=.91f-.48f*wet-.15f*pack;
  fuzz*=.31f;
 }else if(mat==6){
  float pool=ease((wet-.83f)*6.9f)*ease(.41f-slope.w*.24f+(val-.44f)*.87f);
  base*=.63f+.71f*val+.14f*rnd;
  base=mix(base,V(.192f,.154f,.115f),pool*.28f);
  rough=.79f-.56f*pool;
  wetGloss=pool*.98f;fuzz*=1.0f-.86f*pool;
 }else{
  base=V(.14f,.156f,.181f)*(.37f+.98f*val+.30f*rnd+.24f*salt);
  base=mix(base,V(.46f,.47f,.47f),.57f*ease((val-.786f)*6.5f));
  shade=.73f+.27f*sat(.78f+g.x*4.73f);
  rough=.86f-.53f*wet;fuzz*=.71f;spark=.10f;
 }
 if(mat!=1&&mat!=2){
  base*=1.0f-.31f*sqrt(wet);
  wetGloss=max(wetGloss,.33f*ease((wet-.71f)*3.45f));
 }
 base*=shade;
 if(side!=0){
  float stratum=grainInfo(U*.19f,22.0f+h*1.1f).w;
  base*=.77f+.25f*stratum-.11f*sat(dist*.077f);
 }
 rough=clamp(rough,.14f,1.0f);
 float gx=micro*g.y+fuzz;float gz=micro*g.z+(salt-.5f)*.109f;
 v3 n=unit(V(-dx-gx,1.0f,-dz-gz));
 if(side==1){n=unit(V(-1.0f,-gz,-gx));}
 if(side==2){n=unit(V(1.0f,-gz,-gx));}
 if(side==3){n=unit(V(-gx,-gz,-1.0f));}
 if(side==4){n=unit(V(-gx,-gz,1.0f));}
 if(mode==5){return base;}
 if(mode==6){return n*.5f+V(.5f,.5f,.5f);}
 if(mode==7){return V(rough,rough,rough);}
 if(mode==8){return V(ao,ao,ao);}
 if(mode==9){return V(s.x+g.x*micro,0.0f,0.0f);}
 if(mode==10){return V(pack,wet,sat(s.w/600.0f));}
 v3 L=rig.key.xyz;v3 E=rig.view.xyz;
 float noL=dot(n,L);float lightUp=sat(n.y*.72f+.28f);
 float diffuse=sat((noL+.29f*scatter)/(1.0f+.29f*scatter));
 if(mode>0){
  v3 debug=tintMap(pack);
  if(mode==11){
   float voidSpace=1.0f-mix(rig.extra.x,rig.extra.y,pack)/rig.control.z;
   return tintMap(sat(voidSpace*(1.0f-wet)));
  }
  if(mode==2){debug=mix(V(.205f,.194f,.179f),V(.123f,.735f,1.0f),wet);}
  if(mode==3){
   debug=mix(V(.24f,.28f,.33f),V(.23f,.68f,1.0f),sat(-slope.w/12.0f));
   debug=mix(debug,V(1.0f,.58f,.16f),sat(slope.w/12.0f));
  }
  if(mode==4){debug=tintMap(sat(s.w/max(1.0f,rig.control.w)));}
  return debug*(.74f+.26f*diffuse*vis)*(.56f+.44f*ao);
 }
 float key=diffuse*vis*rig.key.w;
 float facing=sat(dot(n,E));
 float fresnel=.037f+.88f*fourth(1.0f-facing)*(1.0f-facing);
 float coat=fourth(sat(dot(n,rig.halfway.xyz)));
 float window=fourth(coat);
 float alpha=square(rough);
 float shine=alpha/max(.006f,1.0f-coat+alpha);
 float bounced=sat(dot(n,V(.67f,.55f,-.50f)));
 float warm=1.0f-.4f*lightUp;
 float sky=lightUp*.75f+.25f;
 v3 env=V(.203f,.27f,.405f)*sky+V(.063f,.058f,.049f)*warm+V(.058f,.064f,.077f)*bounced;
 v3 irr=env*ao+V(1.0f,.925f,.812f)*key*(.44f+.56f*ao)*1.21f;
 irr+=V(.122f,.153f,.219f)*scatter*(1.0f-.52f*vis)*(.38f+ao*.62f);
 v3 radiance=base*base*irr;
 radiance+=V(1.0f,.975f,.922f)*vis*square(shine)*(.009f+.195f*wetGloss)*(.19f+.81f*diffuse);
 float glint=ease((rnd-.981f)*52.0f)*ease((salt-.66f)*3.0f);
 radiance+=V(1.0f,.95f,.86f)*glint*spark*vis*(.17f+window*1.32f);
 radiance+=V(.36f,.54f,.79f)*fresnel*(.1f+wetGloss)*(.15f+.85f*lightUp)*ao;
 radiance+=V(.54f,.67f,.96f)*wetGloss*square(sat(n.y))*(.047f+.34f*window);
 v3 c=sqrt3(radiance*rig.settings.z);
 return V(c.x/(.88f+.223f*c.x*c.x),c.y/(.88f+.223f*c.y*c.y),c.z/(.88f+.223f*c.z*c.z));
}
