// Shared numerical source for Wasm and WebGPU.
// Local coordinates are cells. Optical grain relief is excluded from the ledger.
fn int cell(float x,float z){return i32(clamp(x,0.0,191.0))+192*i32(clamp(z,0.0,191.0));}
fn int texel(float x,float z){return i32(clamp(x,0.0,767.0))+768*i32(clamp(z,0.0,767.0));}
fn float curve(float x){return x*x*(3.0-2.0*x);}
fn float fourth(float x){return square(square(x));}
fn float fleck(float x,float z){
 uint n=u32(floor(x*23.0+3904.0))*193637u+u32(floor(z*23.0+5163.0))*913033u;
 n=(n^(n>>16u))*2246822519u;n=(n^(n>>13u))*3266489917u;
 return f32(n>>8u)*0.000000059604645;
}
fn v4 grainInfo(float u,float v){
 float x=u*4.0-.5;float z=v*4.0-.5;
 float i=floor(x);float j=floor(z);float a=x-i;float b=z-j;
 return mix(mix(detail[texel(i,j)],detail[texel(i+1.0,j)],a),mix(detail[texel(i,j+1.0)],detail[texel(i+1.0,j+1.0)],a),b);
}
fn float microFade(float pack,float wet){
 return (1.0-rig.control.x*pack)*(1.0-rig.control.y*ease((wet-.68)*3.125));
}
fn float vertexH(float u,float v){
 float x=u-.5;float z=v-.5;float i=floor(x);float j=floor(z);
 float a=x-i;float b=z-j;
 v4 s=mix(mix(field[cell(i,j)].state,field[cell(i+1.0,j)].state,a),mix(field[cell(i,j+1.0)].state,field[cell(i+1.0,j+1.0)].state,a),b);
 return s.x+grainInfo(u,v).x*microFade(s.y,s.z);
}
fn v3 floorColor(float px,float py){
 float x=(px-rig.port.z)/rig.port.x;float y=(py-rig.port.w)/rig.port.y;
 float radial=sat(1.0-1.7*square(x+.13)-1.3*square(y+.28));
 v3 col=V(.057,.064,.077)+V(.099,.119,.15)*square(radial);
 float sx=(px-rig.port.z)/rig.right.w;
 float sy=(rig.port.w-py)/rig.right.w;
 v3 base=rig.right.xyz*sx+rig.up.xyz*sy;
 v3 pos=base+rig.view.xyz*((-16.0-base.y)/rig.view.y);
 float contact=max(abs(pos.x),abs(pos.z))-96.0;
 float pen=1.0-ease((contact+2.0)/29.0);
 float dark=1.0-ease(contact/4.2);
 v3 shadowPos=pos+rig.key.xyz*(19.0/max(.28,rig.key.y));
 float q=max(abs(shadowPos.x),abs(shadowPos.z))-96.0;
 return col*(1.0-.37*pen)*(1.0-.45*dark)*(1.0-.39*(1.0-ease((q+9.0)/22.0)));
}
fn v3 tintMap(float val){
 v3 c=mix(V(.068,.23,.44),V(.119,.777,.753),sat(val*2.25));
 c=mix(c,V(1.0,.85,.33),sat((val-.43)*3.1));
 return mix(c,V(1.0,.243,.128),sat((val-.74)*3.86));
}
fn v3 soil(float u,float v,float h,int side,int mode){
 float x=u-.5;float z=v-.5;float i=floor(x);float j=floor(z);
 float a=x-i;float b=z-j;int l=cell(i,j);int r=cell(i+1.0,j);
 int t=cell(i,j+1.0);int y=cell(i+1.0,j+1.0);
 v4 s=mix(mix(field[l].state,field[r].state,a),mix(field[t].state,field[y].state,a),b);
 v4 slope=mix(mix(field[l].slope,field[r].slope,a),mix(field[t].slope,field[y].slope,a),b);
 float vis=mix(mix(light[l],light[r],a),mix(light[t],light[y],a),b);
 float wet=s.z;float pack=s.y;
 float dx=slope.x;float dz=slope.y;float ao=slope.z;
 float U=u;float W=v;float dist=max(0.0,s.x-h);
 int mat=i32(rig.settings.x);
 if(side!=0){
  if(side<3){U=v;}
  W=h*1.27+77.0;
  vis=1.0;ao=.62+.29*sat(h*.061);
  pack*=sat(1.0-dist*.03);wet*=.94;
 }
 v4 g=grainInfo(U,W);
 float rnd=fleck(U,W);float salt=fleck(U*.411,W*.411);float rough=rig.color.w;
 float micro=microFade(pack,wet);float val=g.w;
 float spark=0.0;float scatter=0.0;float wetGloss=0.0;float shade=1.0;
 v3 base=rig.color.xyz;
 float fuzz=(rnd-.5)*.116+(salt-.5)*.067;
 if(mat==0){
  float grain=.74+.49*val+.153*(salt-.5)+.21*(rnd-.5);
  base*=grain;
  base=mix(base,V(.977,.898,.72),.3*ease((salt-.973)*37.0)*rnd);
  base*=1.0-.42*ease((.06-rnd)*23.0);
  spark=.20;rough=.89-.38*wet-.105*pack;
  fuzz*=1.27;
 }else if(mat==1||mat==2){
  scatter=.65-.28*pack;
  float crystal=ease((rnd-.971)*35.0);
  spark=.82;fuzz*=.58;
  base*=.94+.095*val+.044*salt+.03*crystal;
  base=mix(base,V(.595,.744,.86),.50*pack+.25*wet);
  rough=.84-.38*pack-.23*wet;
 }else if(mat==3){
  float hue=ease((val-.31)*2.04);
  base=mix(V(.212,.217,.235),V(.73,.71,.66),hue);
  base=mix(base,V(.58,.405,.28),.32*ease((g.x-.39)*3.4));
  base*=.81+.33*rnd+.12*salt;
  shade=.69+.31*sat(.56+1.48*g.x);
  rough=.82-.44*wet;fuzz*=.597;spark=.13;
 }else if(mat==4){
  base*=.44+.88*val+.23*rnd+.064*salt;
  base=mix(base,V(.67,.469,.28),ease((val-.76)*6.4)*.65);
  shade=.62+.38*sat(.71+3.14*g.x);
  rough=.94-.47*wet-.09*pack;
 }else if(mat==5){
  base*=.72+.46*val+.073*rnd;
  base*=1.0-.16*pack;
  rough=.91-.48*wet-.15*pack;
  fuzz*=.31;
 }else if(mat==6){
  float pool=ease((wet-.83)*6.9)*ease(.41-slope.w*.24+(val-.44)*.87);
  base*=.63+.71*val+.14*rnd;
  base=mix(base,V(.192,.154,.115),pool*.28);
  rough=.79-.56*pool;
  wetGloss=pool*.98;fuzz*=1.0-.86*pool;
 }else{
  base=V(.14,.156,.181)*(.37+.98*val+.30*rnd+.24*salt);
  base=mix(base,V(.46,.47,.47),.57*ease((val-.786)*6.5));
  shade=.73+.27*sat(.78+g.x*4.73);
  rough=.86-.53*wet;fuzz*=.71;spark=.10;
 }
 if(mat!=1&&mat!=2){
  base*=1.0-.31*sqrt(wet);
  wetGloss=max(wetGloss,.33*ease((wet-.71)*3.45));
 }
 base*=shade;
 if(side!=0){
  float stratum=grainInfo(U*.19,22.0+h*1.1).w;
  base*=.77+.25*stratum-.11*sat(dist*.077);
 }
 rough=clamp(rough,.14,1.0);
 float gx=micro*g.y+fuzz;float gz=micro*g.z+(salt-.5)*.109;
 v3 n=unit(V(-dx-gx,1.0,-dz-gz));
 if(side==1){n=unit(V(-1.0,-gz,-gx));}
 if(side==2){n=unit(V(1.0,-gz,-gx));}
 if(side==3){n=unit(V(-gx,-gz,-1.0));}
 if(side==4){n=unit(V(-gx,-gz,1.0));}
 if(mode==5){return base;}
 if(mode==6){return n*.5+V(.5,.5,.5);}
 if(mode==7){return V(rough,rough,rough);}
 if(mode==8){return V(ao,ao,ao);}
 if(mode==9){return V(s.x+g.x*micro,0.0,0.0);}
 if(mode==10){return V(pack,wet,sat(s.w/600.0));}
 v3 L=rig.key.xyz;v3 E=rig.view.xyz;
 float noL=dot(n,L);float lightUp=sat(n.y*.72+.28);
 float diffuse=sat((noL+.29*scatter)/(1.0+.29*scatter));
 if(mode>0){
  v3 debug=tintMap(pack);
  if(mode==11){
   float voidSpace=1.0-mix(rig.extra.x,rig.extra.y,pack)/rig.control.z;
   return tintMap(sat(voidSpace*(1.0-wet)));
  }
  if(mode==2){debug=mix(V(.205,.194,.179),V(.123,.735,1.0),wet);}
  if(mode==3){
   debug=mix(V(.24,.28,.33),V(.23,.68,1.0),sat(-slope.w/12.0));
   debug=mix(debug,V(1.0,.58,.16),sat(slope.w/12.0));
  }
  if(mode==4){debug=tintMap(sat(s.w/max(1.0,rig.control.w)));}
  return debug*(.74+.26*diffuse*vis)*(.56+.44*ao);
 }
 float key=diffuse*vis*rig.key.w;
 float facing=sat(dot(n,E));
 float fresnel=.037+.88*fourth(1.0-facing)*(1.0-facing);
 float coat=fourth(sat(dot(n,rig.halfway.xyz)));
 float window=fourth(coat);
 float alpha=square(rough);
 float shine=alpha/max(.006,1.0-coat+alpha);
 float bounced=sat(dot(n,V(.67,.55,-.50)));
 float warm=1.0-.4*lightUp;
 float sky=lightUp*.75+.25;
 v3 env=V(.203,.27,.405)*sky+V(.063,.058,.049)*warm+V(.058,.064,.077)*bounced;
 v3 irr=env*ao+V(1.0,.925,.812)*key*(.44+.56*ao)*1.21;
 irr+=V(.122,.153,.219)*scatter*(1.0-.52*vis)*(.38+ao*.62);
 v3 radiance=base*base*irr;
 radiance+=V(1.0,.975,.922)*vis*square(shine)*(.009+.195*wetGloss)*(.19+.81*diffuse);
 float glint=ease((rnd-.981)*52.0)*ease((salt-.66)*3.0);
 radiance+=V(1.0,.95,.86)*glint*spark*vis*(.17+window*1.32);
 radiance+=V(.36,.54,.79)*fresnel*(.1+wetGloss)*(.15+.85*lightUp)*ao;
 radiance+=V(.54,.67,.96)*wetGloss*square(sat(n.y))*(.047+.34*window);
 v3 c=sqrt3(radiance*rig.settings.z);
 return V(c.x/(.88+.223*c.x*c.x),c.y/(.88+.223*c.y*c.y),c.z/(.88+.223*c.z*c.z));
}
