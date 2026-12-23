struct Rig {right:vec4f,up:vec4f,view:vec4f,port:vec4f,key:vec4f,halfway:vec4f,color:vec4f,settings:vec4f,control:vec4f,extra:vec4f,spare:array<vec4f,6>}
struct Field {state:vec4f,slope:vec4f}
@group(0) @binding(0) var<uniform> rig:Rig;
@group(0) @binding(1) var<storage,read> field:array<Field>;
@group(0) @binding(2) var<storage,read> detail:array<vec4f>;
@group(0) @binding(3) var<storage,read> light:array<f32>;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn square(x:f32)->f32{return x*x;}
fn ease(x:f32)->f32{let y=sat(x);return y*y*(3.0-2.0*y);}
fn unit(a:vec3f)->vec3f{return normalize(a);}
// Shared numerical source for Wasm and WebGPU.
// Local coordinates are cells. Optical grain relief is excluded from the ledger.
fn cell(x:f32,z:f32)->i32{return i32(clamp(x,0.0,191.0))+192*i32(clamp(z,0.0,191.0));}
fn texel(x:f32,z:f32)->i32{return i32(clamp(x,0.0,767.0))+768*i32(clamp(z,0.0,767.0));}
fn curve(x:f32)->f32{return x*x*(3.0-2.0*x);}
fn fourth(x:f32)->f32{return square(square(x));}
fn fleck(x:f32,z:f32)->f32{
 var n:u32=u32(floor(x*23.0+3904.0))*193637u+u32(floor(z*23.0+5163.0))*913033u;
 n=(n^(n>>16u))*2246822519u;n=(n^(n>>13u))*3266489917u;
 return f32(n>>8u)*0.000000059604645;
}
fn grainInfo(u:f32,v:f32)->vec4f{
 var x:f32=u*4.0-.5;var z:f32=v*4.0-.5;
 var i:f32=floor(x);var j:f32=floor(z);var a:f32=x-i;var b:f32=z-j;
 return mix(mix(detail[texel(i,j)],detail[texel(i+1.0,j)],a),mix(detail[texel(i,j+1.0)],detail[texel(i+1.0,j+1.0)],a),b);
}
fn microFade(pack:f32,wet:f32)->f32{
 return (1.0-rig.control.x*pack)*(1.0-rig.control.y*ease((wet-.68)*3.125));
}
fn vertexH(u:f32,v:f32)->f32{
 var x:f32=u-.5;var z:f32=v-.5;var i:f32=floor(x);var j:f32=floor(z);
 var a:f32=x-i;var b:f32=z-j;
 var s:vec4f=mix(mix(field[cell(i,j)].state,field[cell(i+1.0,j)].state,a),mix(field[cell(i,j+1.0)].state,field[cell(i+1.0,j+1.0)].state,a),b);
 return s.x+grainInfo(u,v).x*microFade(s.y,s.z);
}
fn floorColor(px:f32,py:f32)->vec3f{
 var x:f32=(px-rig.port.z)/rig.port.x;var y:f32=(py-rig.port.w)/rig.port.y;
 var radial:f32=sat(1.0-1.7*square(x+.13)-1.3*square(y+.28));
 var col:vec3f=vec3f(.057,.064,.077)+vec3f(.099,.119,.15)*square(radial);
 var sx:f32=(px-rig.port.z)/rig.right.w;
 var sy:f32=(rig.port.w-py)/rig.right.w;
 var base:vec3f=rig.right.xyz*sx+rig.up.xyz*sy;
 var pos:vec3f=base+rig.view.xyz*((-16.0-base.y)/rig.view.y);
 var contact:f32=max(abs(pos.x),abs(pos.z))-96.0;
 var pen:f32=1.0-ease((contact+2.0)/29.0);
 var dark:f32=1.0-ease(contact/4.2);
 var shadowPos:vec3f=pos+rig.key.xyz*(19.0/max(.28,rig.key.y));
 var q:f32=max(abs(shadowPos.x),abs(shadowPos.z))-96.0;
 return col*(1.0-.37*pen)*(1.0-.45*dark)*(1.0-.39*(1.0-ease((q+9.0)/22.0)));
}
fn tintMap(val:f32)->vec3f{
 var c:vec3f=mix(vec3f(.068,.23,.44),vec3f(.119,.777,.753),sat(val*2.25));
 c=mix(c,vec3f(1.0,.85,.33),sat((val-.43)*3.1));
 return mix(c,vec3f(1.0,.243,.128),sat((val-.74)*3.86));
}
fn soil(u:f32,v:f32,h:f32,side:i32,mode:i32)->vec3f{
 var x:f32=u-.5;var z:f32=v-.5;var i:f32=floor(x);var j:f32=floor(z);
 var a:f32=x-i;var b:f32=z-j;var l:i32=cell(i,j);var r:i32=cell(i+1.0,j);
 var t:i32=cell(i,j+1.0);var y:i32=cell(i+1.0,j+1.0);
 var s:vec4f=mix(mix(field[l].state,field[r].state,a),mix(field[t].state,field[y].state,a),b);
 var slope:vec4f=mix(mix(field[l].slope,field[r].slope,a),mix(field[t].slope,field[y].slope,a),b);
 var vis:f32=mix(mix(light[l],light[r],a),mix(light[t],light[y],a),b);
 var wet:f32=s.z;var pack:f32=s.y;
 var dx:f32=slope.x;var dz:f32=slope.y;var ao:f32=slope.z;
 var U:f32=u;var W:f32=v;var dist:f32=max(0.0,s.x-h);
 var mat:i32=i32(rig.settings.x);
 if(side!=0){
  if(side<3){U=v;}
  W=h*1.27+77.0;
  vis=1.0;ao=.62+.29*sat(h*.061);
  pack*=sat(1.0-dist*.03);wet*=.94;
 }
 var g:vec4f=grainInfo(U,W);
 var rnd:f32=fleck(U,W);var salt:f32=fleck(U*.411,W*.411);var rough:f32=rig.color.w;
 var micro:f32=microFade(pack,wet);var val:f32=g.w;
 var spark:f32=0.0;var scatter:f32=0.0;var wetGloss:f32=0.0;var shade:f32=1.0;
 var base:vec3f=rig.color.xyz;
 var fuzz:f32=(rnd-.5)*.116+(salt-.5)*.067;
 if(mat==0){
  var grain:f32=.74+.49*val+.153*(salt-.5)+.21*(rnd-.5);
  base*=grain;
  base=mix(base,vec3f(.977,.898,.72),.3*ease((salt-.973)*37.0)*rnd);
  base*=1.0-.42*ease((.06-rnd)*23.0);
  spark=.20;rough=.89-.38*wet-.105*pack;
  fuzz*=1.27;
 }else if(mat==1||mat==2){
  scatter=.65-.28*pack;
  var crystal:f32=ease((rnd-.971)*35.0);
  spark=.82;fuzz*=.58;
  base*=.94+.095*val+.044*salt+.03*crystal;
  base=mix(base,vec3f(.595,.744,.86),.50*pack+.25*wet);
  rough=.84-.38*pack-.23*wet;
 }else if(mat==3){
  var hue:f32=ease((val-.31)*2.04);
  base=mix(vec3f(.212,.217,.235),vec3f(.73,.71,.66),hue);
  base=mix(base,vec3f(.58,.405,.28),.32*ease((g.x-.39)*3.4));
  base*=.81+.33*rnd+.12*salt;
  shade=.69+.31*sat(.56+1.48*g.x);
  rough=.82-.44*wet;fuzz*=.597;spark=.13;
 }else if(mat==4){
  base*=.44+.88*val+.23*rnd+.064*salt;
  base=mix(base,vec3f(.67,.469,.28),ease((val-.76)*6.4)*.65);
  shade=.62+.38*sat(.71+3.14*g.x);
  rough=.94-.47*wet-.09*pack;
 }else if(mat==5){
  base*=.72+.46*val+.073*rnd;
  base*=1.0-.16*pack;
  rough=.91-.48*wet-.15*pack;
  fuzz*=.31;
 }else if(mat==6){
  var pool:f32=ease((wet-.83)*6.9)*ease(.41-slope.w*.24+(val-.44)*.87);
  base*=.63+.71*val+.14*rnd;
  base=mix(base,vec3f(.192,.154,.115),pool*.28);
  rough=.79-.56*pool;
  wetGloss=pool*.98;fuzz*=1.0-.86*pool;
 }else{
  base=vec3f(.14,.156,.181)*(.37+.98*val+.30*rnd+.24*salt);
  base=mix(base,vec3f(.46,.47,.47),.57*ease((val-.786)*6.5));
  shade=.73+.27*sat(.78+g.x*4.73);
  rough=.86-.53*wet;fuzz*=.71;spark=.10;
 }
 if(mat!=1&&mat!=2){
  base*=1.0-.31*sqrt(wet);
  wetGloss=max(wetGloss,.33*ease((wet-.71)*3.45));
 }
 base*=shade;
 if(side!=0){
  var stratum:f32=grainInfo(U*.19,22.0+h*1.1).w;
  base*=.77+.25*stratum-.11*sat(dist*.077);
 }
 rough=clamp(rough,.14,1.0);
 var gx:f32=micro*g.y+fuzz;var gz:f32=micro*g.z+(salt-.5)*.109;
 var n:vec3f=unit(vec3f(-dx-gx,1.0,-dz-gz));
 if(side==1){n=unit(vec3f(-1.0,-gz,-gx));}
 if(side==2){n=unit(vec3f(1.0,-gz,-gx));}
 if(side==3){n=unit(vec3f(-gx,-gz,-1.0));}
 if(side==4){n=unit(vec3f(-gx,-gz,1.0));}
 if(mode==5){return base;}
 if(mode==6){return n*.5+vec3f(.5,.5,.5);}
 if(mode==7){return vec3f(rough,rough,rough);}
 if(mode==8){return vec3f(ao,ao,ao);}
 if(mode==9){return vec3f(s.x+g.x*micro,0.0,0.0);}
 if(mode==10){return vec3f(pack,wet,sat(s.w/600.0));}
 var L:vec3f=rig.key.xyz;var E:vec3f=rig.view.xyz;
 var noL:f32=dot(n,L);var lightUp:f32=sat(n.y*.72+.28);
 var diffuse:f32=sat((noL+.29*scatter)/(1.0+.29*scatter));
 if(mode>0){
  var debug:vec3f=tintMap(pack);
  if(mode==11){
   var voidSpace:f32=1.0-mix(rig.extra.x,rig.extra.y,pack)/rig.control.z;
   return tintMap(sat(voidSpace*(1.0-wet)));
  }
  if(mode==2){debug=mix(vec3f(.205,.194,.179),vec3f(.123,.735,1.0),wet);}
  if(mode==3){
   debug=mix(vec3f(.24,.28,.33),vec3f(.23,.68,1.0),sat(-slope.w/12.0));
   debug=mix(debug,vec3f(1.0,.58,.16),sat(slope.w/12.0));
  }
  if(mode==4){debug=tintMap(sat(s.w/max(1.0,rig.control.w)));}
  return debug*(.74+.26*diffuse*vis)*(.56+.44*ao);
 }
 var key:f32=diffuse*vis*rig.key.w;
 var facing:f32=sat(dot(n,E));
 var fresnel:f32=.037+.88*fourth(1.0-facing)*(1.0-facing);
 var coat:f32=fourth(sat(dot(n,rig.halfway.xyz)));
 var window:f32=fourth(coat);
 var alpha:f32=square(rough);
 var shine:f32=alpha/max(.006,1.0-coat+alpha);
 var bounced:f32=sat(dot(n,vec3f(.67,.55,-.50)));
 var warm:f32=1.0-.4*lightUp;
 var sky:f32=lightUp*.75+.25;
 var env:vec3f=vec3f(.203,.27,.405)*sky+vec3f(.063,.058,.049)*warm+vec3f(.058,.064,.077)*bounced;
 var irr:vec3f=env*ao+vec3f(1.0,.925,.812)*key*(.44+.56*ao)*1.21;
 irr+=vec3f(.122,.153,.219)*scatter*(1.0-.52*vis)*(.38+ao*.62);
 var radiance:vec3f=base*base*irr;
 radiance+=vec3f(1.0,.975,.922)*vis*square(shine)*(.009+.195*wetGloss)*(.19+.81*diffuse);
 var glint:f32=ease((rnd-.981)*52.0)*ease((salt-.66)*3.0);
 radiance+=vec3f(1.0,.95,.86)*glint*spark*vis*(.17+window*1.32);
 radiance+=vec3f(.36,.54,.79)*fresnel*(.1+wetGloss)*(.15+.85*lightUp)*ao;
 radiance+=vec3f(.54,.67,.96)*wetGloss*square(sat(n.y))*(.047+.34*window);
 var c:vec3f=sqrt(radiance*rig.settings.z);
 return vec3f(c.x/(.88+.223*c.x*c.x),c.y/(.88+.223*c.y*c.y),c.z/(.88+.223*c.z*c.z));
}

struct VS{
 @builtin(position) clip:vec4f,
 @location(0) local:vec3f,
 @location(1) @interpolate(flat) side:i32
}
@vertex fn vs(@builtin(vertex_index)id:u32)->VS{
 let n=384u;
 let cols=n+1u;
 let total=cols*cols;
 var x=f32(id%cols)*.5;
 var z=f32(id/cols)*.5;
 var side=0i;var low=false;
 if(id>=total){
  let idx=id-total;side=i32(idx/(cols*2u))+1;
  let point=f32(idx%cols)*.5;
  let edge=select(0.0,192.0,side==2||side==4);
  x=select(point,edge,side<3);
  z=select(edge,point,side<3);
  low=(idx/cols)%2u==1u;
 }
 let h=select(vertexH(x,z),0.0,low);
 let vertex=vec3f(x,h,z);
 let pos=vertex-vec3f(96,16,96);
 let offset=vec2f(rig.port.z,rig.port.y-rig.port.w);
 let screen=(vec2f(dot(pos,rig.right.xyz),dot(pos,rig.up.xyz))*rig.right.w+offset)*2.0/rig.port.xy-vec2f(1.0);
 var out:VS;out.clip=vec4f(screen,.5-dot(pos,rig.view.xyz)*.0023,1);
 out.local=vertex;out.side=side;return out;
}
@fragment fn surface(v:VS)->@location(0)vec4f{return vec4f(soil(v.local.x,v.local.z,v.local.y,v.side,i32(rig.settings.y)),1.0);}
@vertex fn bg(@builtin(vertex_index)i:u32)->@builtin(position)vec4f{
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,.999,1);
}
@fragment fn floorFrag(@builtin(position)p:vec4f)->@location(0)vec4f{return vec4f(floorColor(p.x,p.y),1);}
