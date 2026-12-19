struct Rock {color:u32,slope:u32,z:f32,aux:u32,hole:f32}
struct Cell {rho:vec4f,state:vec4f,slopes:vec4f}
struct Packet {
 view:vec4f,rot:vec4f,pose:vec4f,frame:vec4f,key:vec4f,fill:vec4f,rim:vec4f,power:vec4f,
 warm:vec4f,cool:vec4f,edge:vec4f,sky:vec4f,backdrop:vec4f,optic:vec4f,sampleInfo:vec4f,extra:vec4f
}
@group(0) @binding(0) var<uniform> cmd:Packet;
@group(0) @binding(1) var<storage,read> rock:array<Rock>;
@group(0) @binding(2) var<storage,read> filmData:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> cells:array<Cell>;
@group(0) @binding(4) var<storage,read_write> direct:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> bounce:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> indirect:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> frameBuffer:array<u32>;
fn gray(x:f32)->vec3f{return vec3f(x);}
fn palette(i:i32)->vec3f{
 let colors=array<vec3f,6>(vec3f(103,132,163),vec3f(177,213,235),vec3f(241,193,121),vec3f(106,89,147),vec3f(128,157,93),vec3f(213,107,60));
 return colors[i]/255.0;
}
@group(0) @binding(8) var<storage,read_write> normals:array<vec4f>;

// Common numeric kernel for C/SIMD128 and WebGPU compute. Units = lattice pitch.
// x/y are slab-local coordinates. z is up. Views and lights are unit vectors.
fn sat1(x:f32)->f32{return min(1.0,max(x,0.0));}
fn smooth01(x:f32)->f32{var a:f32=sat1(x);return a*a*(3.0-2.0*a);}
fn square(x:f32)->f32{return x*x;}
fn fifth(x:f32)->f32{return x*x*x*x*x;}
fn norm(x:vec3f)->vec3f{return x*inverseSqrt(max(0.000001,dot(x,x)));}
fn span(f:i32)->i32{if(f==0){return 256;}return 64;}
fn indexOf(x:i32,y:i32,f:i32)->i32{
 var row:i32=0;
 if(f>0){row=192+64*f;}
 if(f>0){return (x&255)+(row+i32(clamp(f32(y),0.0,63.0)))*256;}
 return (x&255)+((row+(y&255))*256);
}
fn rockID(x:f32,y:f32,f:i32)->i32{
 var row:i32=0;
 var mask:i32=1023;
 if(f>0){row=768+256*f;mask=255;}
 return (i32(floor(x*6.4))&1023)+((row+(i32(floor(y*6.4))&mask))*1024);
}
fn localV(dir:vec3f,f:i32)->vec3f{
 if(f==1){return vec3f(dir.x,-dir.z,dir.y*cmd.pose.y);}
 if(f==2){return vec3f(dir.y,-dir.z,dir.x*cmd.pose.x);}
 return dir;
}
fn fireColor(t:f32)->vec3f{
 var red:f32=t*(2.1+6.6*t);
 return vec3f(red,red*(0.023+t*t*0.325),red*(0.001+0.043*fifth(t)));
}
fn fluidID(x:i32,y:i32)->i32{return ((x+160)%160)+((y+160)%160)*160;}
fn waterAt(x:i32,y:i32)->vec4f{
 var a:vec4f=filmData[fluidID(x,y)];
 var c:f32=floor(a.w*0.000244140625);
 return vec4f(a.y,a.z,c/4095.0,(a.w-c*4096.0)/4095.0);
}
fn gather(i:i32){
 var x:i32=i&255;
 var y:i32=i>>8;
 var f:i32=0;
 if(y>=256){f=1+(y-256)/64;y=y&63;}
 var X:f32=(f32(x)+0.5)*0.625;
 var Y:f32=(f32(y)+0.5)*0.625;
 var m:i32=rockID(X,Y,f);
 var a:Rock=rock[m];
 var color:vec4f=unpack4x8unorm(a.color);
 var extras:vec4f=unpack4x8unorm(a.aux);
 var rho:vec3f=color.xyz*color.xyz;
 var nn:vec2f=unpack2x16snorm(a.slope)*3.0;
 var z:f32=a.z;
 var hot:f32=0.0;
 var glass:f32=0.0;
 var offset:f32=0.0;
 var heat:f32=0.0;
 var fluid:f32=0.0;
 if(cmd.frame.w>0.5){
   var u:f32=X-0.5;
   var v:f32=Y-0.5;
   if(f==1){v=-0.5;}
   if(f==2){u=-0.5;v=X-0.5;}
   var ix:i32=i32(floor(u));var iy:i32=i32(floor(v));
   var fx:f32=u-f32(ix);var fy:f32=v-f32(iy);
   var w:vec4f=mix(mix(waterAt(ix,iy),waterAt(ix+1,iy),fx),mix(waterAt(ix,iy+1),waterAt(ix+1,iy+1),fx),fy);
   var h:f32=mix(mix(filmData[fluidID(ix,iy)].x,filmData[fluidID(ix+1,iy)].x,fx),mix(filmData[fluidID(ix,iy+1)].x,filmData[fluidID(ix+1,iy+1)].x,fx),fy);
   var core:f32=w.x;var skin:f32=w.y;var crack:f32=w.z;glass=w.w;
   if(f>0){
     var mid:f32=sat1(Y*0.13);
     var weak:f32=sat1((z+0.13)*0.63+extras.y*0.33);
     skin=mix(skin,core*(0.50+weak*0.16),mid);
     crack=mix(crack,sat1(crack*0.72+weak*0.49-0.24),mid);
     glass*=1.0-0.2*sat1(Y*0.21);
   }
   crack=sat1(crack+extras.y*0.126*(crack+0.16)*glass);
   var gap:f32=sat1((crack-0.36)*1.48);
   heat=mix(skin,core,gap)+0.012*extras.y*glass;
   hot=sat1((heat-0.535)*2.21);
   fluid=smooth01((heat-0.688)*3.6);
   offset=((h-1.0)*1.82+0.55*(1.0-crack)-0.52*gap)*glass;
   z=z*(1.0-glass*(0.28+0.55*fluid))+offset;
   rho=mix(rho,vec3f(0.029,0.027,0.029),glass);
 }
 var rec:Cell;
 rec.rho=vec4f(rho.x,rho.y,rho.z,z);
 rec.state=vec4f(hot,glass,offset,heat);
 rec.slopes=vec4f(nn.x,nn.y,extras.x,fluid);
 cells[i]=rec;
}
fn normalCell(x:i32,y:i32,f:i32,i:i32)->vec3f{
 var n:vec4f=cells[i].slopes;
 var du:f32=cells[indexOf(x-1,y,f)].rho.w-cells[indexOf(x+1,y,f)].rho.w;
 var dv:f32=cells[indexOf(x,y-1,f)].rho.w-cells[indexOf(x,y+1,f)].rho.w;
 return norm(vec3f(du*0.57+n.x*0.32,dv*0.57+n.y*0.32,1.0));
}
fn visibleKey(x:i32,y:i32,f:i32,z:f32,l:vec3f)->f32{
 if(l.z<0.001){return 0.0;}
 var occlusion:f32=0.0;
 var dist:f32=1.0;
 for(var j:i32=0;j<8;j++){
   var sx:i32=x+i32(round(l.x*dist));var sy:i32=y+i32(round(l.y*dist));
   if(cmd.frame.z<0.5&&(sx<0||sx>=256||sy<0||sy>=span(f))){break;}
   var dz:f32=cells[indexOf(sx,sy,f)].rho.w-z-0.056;
   var slope:f32=dz*1.6/dist-l.z;
   occlusion=max(occlusion,0.53+slope/(0.06+cmd.key.w*1.8));
   dist*=1.56;
 }
 return 1.0-smooth01(occlusion);
}
fn wrap(d:f32,radius:f32)->f32{return sat1((d+radius)/(1.0+radius));}
fn irradiance(n:vec3f,k:vec3f,f:vec3f,r:vec3f,shadow:f32,ao:f32)->vec3f{
 var kd:f32=wrap(dot(n,k),cmd.key.w*0.60)*shadow*cmd.power.x;
 var fd:f32=wrap(dot(n,f),0.28)*cmd.power.y;
 var rd:f32=wrap(dot(n,r),0.13)*cmd.power.z;
 return (cmd.warm.xyz*kd+cmd.cool.xyz*fd+cmd.edge.xyz*rd+cmd.sky.xyz)*ao;
}
fn lightCell(i:i32){
 var x:i32=i&255;var y:i32=i>>8;var face:i32=0;
 if(y>=256){face=1+(y-256)/64;y=y&63;}
 var n:vec3f=normalCell(x,y,face,i);
 normals[i]=vec4f(n.x,n.y,n.z,0.0);
 var k:vec3f=localV(cmd.key.xyz,face);
 var fill:vec3f=localV(cmd.fill.xyz,face);
 var rim:vec3f=localV(cmd.rim.xyz,face);
 var c:Cell=cells[i];
 var vis:f32=visibleKey(x,y,face,c.rho.w,k);
 var ao:f32=c.slopes.z;
 var e:vec3f=irradiance(n,k,fill,rim,vis,ao);
 var lit:vec3f=e*c.rho.xyz+fireColor(c.state.x)*cmd.optic.z;
 direct[i]=vec4f(lit.x,lit.y,lit.z,vis);
}
// Transfer coefficients are tabulated for a fixed microgeometry. The first
// bounce creates the table while reading light. Bounce two and subsequent
// changes to the rig just look up the sixteen stored weights per patch.
fn scatter(i:i32,passNum:i32){
 var x:i32=i&255;var y:i32=i>>8;var f:i32=0;
 if(y>=256){f=1+(y-256)/64;y=y&63;}
 var sum:vec3f=vec3f(0.0,0.0,0.0);
 var weight:f32=0.0;
 var tableBase:i32=98304+4*i;
 for(var row:i32=0;row<4;row++){
   var coeff:vec4f=vec4f(0.0,0.0,0.0,0.0);
   var fresh:i32=0;
   if(passNum==1&&cmd.sampleInfo.w>0.5){fresh=1;}
   if(fresh==0){coeff=normals[tableBase+row];}
   for(var k:i32=0;k<4;k++){
     var u:i32=1;var v:i32=0;
     if((k&1)==1){u=0;v=1;}
     if((k&2)==2){u=-u;v=-v;}
     if((row&1)==1){var b:i32=u+v;v=u-v;u=b;}
     if(row>=2){u*=5;v*=5;}
     var t:i32=indexOf(x+u,y+v,f);
     if(fresh==1){
       if(cmd.frame.z<0.5&&(x+u<0||x+u>=256||y+v<0||y+v>=span(f))){continue;}
       var line:vec3f=vec3f(0.625*f32(u),0.625*f32(v),cells[t].rho.w-cells[i].rho.w);
       var d:vec3f=norm(line);
       var facing:f32=wrap(dot(normals[i].xyz,d),0.38)*wrap(-dot(normals[t].xyz,d),0.38);
       var visible:f32=1.0;
       if(row>=2){
         var mid:f32=cells[indexOf(x+u/2,y+v/2,f)].rho.w;
         visible=0.67*(1.0-smooth01((mid-0.5*(cells[i].rho.w+cells[t].rho.w)-0.05)*2.6));
       }
       coeff[k]=visible*(facing+0.020)*0.144;
     }
     var light:vec3f=vec3f(0.0,0.0,0.0);
     if(passNum==1){light=direct[t].xyz;}else{light=bounce[t].xyz*cells[t].rho.xyz;}
     sum+=coeff[k]*light;
   }
   if(fresh==1){normals[tableBase+row]=coeff;}
   weight+=coeff.x+coeff.y+coeff.z+coeff.w;
 }
 sum*=min(1.0,0.81/max(0.01,weight));
 if(passNum==1){bounce[i]=vec4f(sum.x,sum.y,sum.z,weight);}
 else{
   sum+=bounce[i].xyz;
   indirect[i]=vec4f(sum.x,sum.y,sum.z,direct[i].w);
 }
}
// Two further area scales. RGB is outgoing diffuse radiance. Alpha is
// emission power, independent of the studio lamps.
fn reduceLight(i:i32,level:i32){
 var width:i32=64;
 if(level==2){width=16;}
 var origin:i32=4*(i%width)+16*width*(i/width);
 var total:vec4f=vec4f(0.0,0.0,0.0,0.0);
 for(var j:i32=0;j<16;j++){
   var p:i32=origin+(j&3)+(j>>2)*width*4;
   if(level==1){
     var a:vec3f=direct[p].xyz;
     total+=vec4f(a.x,a.y,a.z,square(cells[p].state.x));
   }else{total+=normals[491520+p];}
 }
 var dest:i32=491520+i;
 if(level==2){dest+=6144;}
 normals[dest]=total*0.0625;
}
fn filteredLight(x:f32,y:f32,f:i32,level:i32)->vec4f{
 var base:i32=491520;var w:i32=64;
 if(level==2){base+=6144;w=16;}
 var h:i32=w;
 if(f>0){base+=w*w+(f-1)*w*w/4;h=w/4;}
 var u:f32=x*(f32(w)/160.0)-0.5;
 var v:f32=y*(f32(w)/160.0)-0.5;
 if(cmd.frame.z<0.5){
   u=clamp(u,0.0,f32(w)-1.001);v=clamp(v,0.0,f32(h)-1.001);
 }
 var a:i32=i32(floor(u));var b:i32=i32(floor(v));
 var du:f32=u-f32(a);var dv:f32=v-f32(b);
 var l:i32=a&(w-1);var r:i32=(a+1)&(w-1);
 var t:i32=base+(b&(h-1))*w;var bot:i32=base+((b+1)&(h-1))*w;
 return mix(mix(normals[t+l],normals[t+r],du),mix(normals[bot+l],normals[bot+r],du),dv);
}
fn stateAt(x:f32,y:f32,face:i32)->vec4f{
 var u:f32=x*1.6-0.5;var v:f32=y*1.6-0.5;
 var a:i32=i32(floor(u));var b:i32=i32(floor(v));
 var du:f32=u-f32(a);var dv:f32=v-f32(b);
 if(cmd.frame.z<0.5){
   if(a<0){a=0;du=0.0;}if(a>254){a=254;du=1.0;}
   if(b<0){b=0;dv=0.0;}if(b>=span(face)-1){b=span(face)-2;dv=1.0;}
 }
 return mix(mix(cells[indexOf(a,b,face)].state,cells[indexOf(a+1,b,face)].state,du),mix(cells[indexOf(a,b+1,face)].state,cells[indexOf(a+1,b+1,face)].state,du),dv);
}
fn giAt(x:f32,y:f32,face:i32)->vec4f{
 var u:f32=x*1.6-0.5;var v:f32=y*1.6-0.5;
 var a:i32=i32(floor(u));var b:i32=i32(floor(v));
 var du:f32=u-f32(a);var dv:f32=v-f32(b);
 if(cmd.frame.z<0.5){
   if(a<0){a=0;du=0.0;}if(a>254){a=254;du=1.0;}
   if(b<0){b=0;dv=0.0;}if(b>=span(face)-1){b=span(face)-2;dv=1.0;}
 }
 return mix(mix(indirect[indexOf(a,b,face)],indirect[indexOf(a+1,b,face)],du),mix(indirect[indexOf(a,b+1,face)],indirect[indexOf(a+1,b+1,face)],du),dv);
}
fn relief(x:f32,y:f32)->f32{
 var z:f32=rock[rockID(x,y,0)].z;
 if(cmd.frame.w>0.5){
   var i:i32=indexOf(i32(floor(x*1.6)),i32(floor(y*1.6)),0);
   z=z*(1.0-cells[i].state.y*(0.28+0.55*cells[i].slopes.w))+cells[i].state.z;
 }
 return z;
}
fn specular(n:vec3f,v:vec3f,l:vec3f,rough:f32,size:f32)->f32{
 var h:vec3f=norm(l+v);
 var nh:f32=sat1(dot(n,h));var nl:f32=wrap(dot(n,l),size*0.45);
 var nv:f32=max(0.08,dot(n,v));
 var alpha:f32=square(rough*rough)+square(size*0.67)+0.0016;
 var den:f32=1.0+(alpha-1.0)*nh*nh;
 var D:f32=alpha/(den*den);
 var fres:f32=0.038+0.962*fifth(1.0-sat1(dot(v,h)));
 var mask:f32=nl/(nl*(1.0-rough*0.38)+rough*0.38+0.0005);
 return D*fres*mask*0.25/(nv*(1.0-rough*0.38)+rough*0.38);
}
fn toneMap(a:vec3f)->vec3f{
 var rgb:vec3f=a*cmd.power.w;
 // Filmic shoulder per colour channel.
 var out0:vec3f=rgb*(rgb*2.51+vec3f(0.03,0.03,0.03))/(rgb*(rgb*2.43+vec3f(0.59,0.59,0.59))+vec3f(0.14,0.14,0.14));
 return sqrt(out0);
}
fn shade(x:f32,y:f32,face:i32,view:vec3f,viewMode:i32)->vec3f{
 var j:i32=rockID(x,y,face);
 var a:Rock=rock[j];
 var mat:vec4f=unpack4x8unorm(a.color);var auxData:vec4f=unpack4x8unorm(a.aux);
 var grad:vec2f=unpack2x16snorm(a.slope)*3.0;
 var blem:f32=auxData.y;
 var rough:f32=mat.w;
 var h:f32=a.z;
 var ao:f32=auxData.x;
 var hot:f32=0.0;
 var heat:f32=0.0;
 var base:vec3f=mat.xyz;
 var sx:i32=i32(floor(x*1.6));var sy:i32=i32(floor(y*1.6));
 var i:i32=indexOf(sx,sy,face);
 if(cmd.frame.w>0.5){
   var grain:f32=auxData.w-0.5;
   var state:vec4f=stateAt(x+grain*0.55,y+grain*0.38,face);
   var g:f32=state.y;
   var soft:f32=cells[i].slopes.w;
   var wear:f32=1.0-g*(0.28+0.55*soft);
   var dx:f32=cells[indexOf(sx-1,sy,face)].state.z-cells[indexOf(sx+1,sy,face)].state.z;
   var dy:f32=cells[indexOf(sx,sy-1,face)].state.z-cells[indexOf(sx,sy+1,face)].state.z;
   grad=grad*wear+vec2f(dx,dy)*0.58;
   h=h*wear+state.z;
   heat=sat1(state.w+grain*0.053*g);
   hot=sat1((heat-0.535)*2.21);
   base=mix(base,vec3f(0.173,0.165,0.169)*(0.94+grain*0.67+blem*0.17),g);
   rough=mix(rough,0.569-0.42*soft+0.208*grain,g);
 }
 if(viewMode==1){return base;}
 if(viewMode==2){return gray(0.5+h/6.0);}
 if(viewMode==3){return norm(vec3f(grad.x,-grad.y,1.0))*0.5+gray(0.5);}
 if(viewMode==4){return gray(rough);}
 if(viewMode==5){return vec3f(min(1.0,2.412*hot),0.737*hot*hot*(1.32-0.32*hot),0.243*square(square(hot)));}
 if(viewMode==6){return palette(i32(round(auxData.z*255.0)))*(1.0-a.hole);}
 if(viewMode==7){return vec3f(0.075+1.4*blem,0.09+0.84*blem,0.106+0.22*blem);}
 if(viewMode==8){return vec3f(0.055+1.31*heat,0.09+heat*heat*heat*0.88,0.17+0.45*heat);}
 if(viewMode==9){return gray(ao);}
 if(viewMode==10){return gray(a.hole);}
 var bounceLight:vec4f=giAt(x,y,face);
 var k:vec3f=localV(cmd.key.xyz,face);var f:vec3f=localV(cmd.fill.xyz,face);var r:vec3f=localV(cmd.rim.xyz,face);
 var v:vec3f=localV(view,face);
 var gx:f32=grad.x;var gy:f32=grad.y;
 var bevel:f32=0.0;
 if(cmd.frame.z<0.5){
   if(face==0){
    gx+=0.67*(smooth01((x-158.5)/1.5)-smooth01(1.0-x/1.5));
    gy+=0.67*(smooth01((y-158.5)/1.5)-smooth01(1.0-y/1.5));
   }else{
    gy-=0.66*smooth01(1.0-y/1.6);
    gx+=0.59*(smooth01((x-158.5)/1.5)-smooth01(1.0-x/1.5));
    bevel=sat1(y/40.0);
   }
 }
 var n:vec3f=norm(vec3f(gx*0.89,gy*0.89,1.0));
 var shadow:f32=bounceLight.w;
 var sh:f32=mix(0.035,1.0,shadow);
 // Three near-field blockers, sampled at mineral resolution.
 if(k.z>0.0&&cells[i].state.y<0.025){
   var horizon:f32=0.0;
   for(var q:i32=1;q<=3;q++){
     var r0:f32=f32(q)*0.164;
     var tx:f32=x+r0*k.x;var ty:f32=y+r0*k.y;
     if(cmd.frame.z<0.5&&(tx<0.0||tx>=160.0||ty<0.0||ty>=f32(span(face))*0.625)){break;}
     var dz:f32=rock[rockID(tx,ty,face)].z-h-0.016;
     horizon=max(horizon,(dz/r0-k.z)/(0.15+cmd.key.w)+0.5);
   }
   sh*=1.0-0.84*smooth01(horizon);
 }
 var albedo:vec3f=base*base;
 var lighting:vec3f=irradiance(n,k,f,r,sh,ao);
 var refl:vec3f=cmd.warm.xyz*(cmd.power.x*sh*specular(n,v,k,rough,cmd.key.w));
 refl+=cmd.cool.xyz*(cmd.power.y*specular(n,v,f,rough,0.6));
 refl+=cmd.edge.xyz*(cmd.power.z*specular(n,v,r,rough,0.17));
 var facing:f32=sat1(dot(v,n));
 var back:vec3f=cmd.cool.xyz*0.006*(1.0-rough)*square(1.0-facing);
 var floorWeight:f32=0.0;
 if(face>0){floorWeight=sat1(0.23+0.58*bevel-0.4*n.y);}
 var gi:vec3f=(bounceLight.xyz*(albedo+gray(0.032))+cmd.sky.xyz*albedo*(0.21+floorWeight))*cmd.optic.x*ao;
 var emission:vec3f=fireColor(hot)*cmd.optic.z;
 var dark:f32=1.0-0.72*bevel*bevel*bevel;
 var hdr:vec3f=(albedo*lighting+(refl+back)*ao+gi)*dark;
 // Scatter a small amount of radiance through the hot edge of the crust.
 if(cmd.frame.w>0.5){
   var nearGlow:f32=filteredLight(x,y,face,1).w;
   var broadGlow:f32=filteredLight(x,y,face,2).w;
   var intensity:f32=(0.31*nearGlow+0.18*broadGlow)*cmd.optic.y*cmd.optic.z;
   hdr+=vec3f(1.0,0.074,0.004)*intensity;
 }
 if(viewMode==11){return toneMap(gi*3.0);}
 return toneMap(hdr+emission);
}
fn sdRect(x:f32,y:f32)->f32{
 var dx:f32=abs(x)-80.0;var dy:f32=abs(y)-80.0;
 return min(max(dx,dy),0.0)+sqrt(square(max(dx,0.0))+square(max(dy,0.0)));
}
fn ground(x:f32,y:f32,u:f32,v:f32,dep:f32,edgeY:f32,arc:f32,side:i32)->vec3f{
 var d:f32=max(0.0,sdRect(x,y));
 var key:vec3f=cmd.key.xyz;
 var foot:f32=40.0/max(0.12,key.z);
 // Project a 40-unit slab along the light. Its planar shadow is the Minkowski
 // sum of the footprint and a segment, with three separating axes.
 var ux:f32=key.x*foot*0.5;var uy:f32=key.y*foot*0.5;
 var strip:f32=abs(x*key.y-y*key.x)-80.0*(abs(key.x)+abs(key.y));
 var dist:f32=max(strip*inverseSqrt(0.0001+key.x*key.x+key.y*key.y),max(abs(x+ux)-80.0-abs(ux),abs(y+uy)-80.0-abs(uy)));
 var pen:f32=1.1+cmd.key.w*min(foot,2.1*d+2.0)*1.28;
 var cover:f32=smooth01(0.50+0.53*dist/pen);
 var contact:f32=0.23+0.77*d/(d+4.0);
 var spread:f32=1.0/(1.0+square((u+29.0)/152.0)+square((v+87.0)/105.0));
 var vign:f32=spread*spread;
 var floorCol:vec3f=cmd.backdrop.xyz*(0.23+1.07*vign+0.14*cover)*(0.58+0.42*cover)*contact;
 floorCol+=cmd.warm.xyz*(cover*vign*cmd.power.x*0.009)*contact;
 if(d<90.0&&side>0&&cmd.frame.y!=11.0&&cmd.optic.w>0.0){
   var distY:f32=v-edgeY;
   var z:f32=40.0-distY/max(0.08,cmd.rot.w);
   if(z>0.0&&z<40.0){
     var b:f32=sat1(1.0-distY/41.0)*smooth01(z/12.0);
     var width:f32=1.0+0.38*distY;
     b*=smooth01((90.0-d)/46.0)*smooth01(min(arc,160.0-arc)/width);
     var detail:vec3f=filteredLight(arc,z,side,1).xyz;
     var wide:vec3f=filteredLight(arc,z,side,2).xyz;
     var rad:vec3f=mix(detail,wide,smooth01(distY/27.0));
     floorCol+=rad*(cmd.optic.w*0.133*b*b);
   }
 }
 if(cmd.frame.y==11.0){floorCol=vec3f(0.0,0.0,0.0);}
 if(d<86.0&&cmd.optic.x>0.0){
   // Two perpendicular walls exchange light with the floor. A wall's
   // apparent area vanishes at grazing angles outside its endpoints.
   var dx:f32=max(abs(x)-80.0,0.0);var dy:f32=max(abs(y)-80.0,0.0);
   var coverageX:f32=smooth01(dx*0.5)*(dx+0.3)/(dx+dy+0.3);
   var coverageY:f32=smooth01(dy*0.5)*(dy+0.3)/(dx+dy+0.3);
   var depth:f32=34.5-19.0*d/(d+13.0);
   var flux:vec3f=vec3f(0.0,0.0,0.0);
   if(coverageY>0.0){flux+=filteredLight(x+80.0,depth,1,2).xyz*coverageY;}
   if(coverageX>0.0){flux+=filteredLight(y+80.0,depth,2,2).xyz*coverageX;}
   floorCol+=flux*(cmd.optic.x*0.082*contact*square(1.0-d/86.0)/(1.0+d*0.092));
 }
 if(cmd.frame.y==11.0){return toneMap(floorCol*3.0);}
 // Out-of-focus light from emissive seams just beyond the silhouette.
 if(cmd.frame.w>0.5&&cmd.frame.y==0.0&&cmd.optic.y>0.0){
   var lift:f32=40.0*cmd.rot.w/cmd.rot.z;
   var tx:f32=x+lift*cmd.rot.y;var ty:f32=y+lift*cmd.rot.x;
   var distTop:f32=max(0.0,sdRect(tx,ty));
   if(distTop<26.0){
     var heat:f32=filteredLight(tx+80.0,ty+80.0,0,2).w;
     floorCol+=vec3f(0.35,0.036,0.003)*heat*cmd.optic.y*square(1.0-distTop/26.0)/(1.0+distTop*0.42);
   }
 }
 return toneMap(floorCol);
}
fn scene(px:f32,py:f32)->vec3f{
 var u:f32=(px-cmd.view.x)*cmd.view.z;
 var v:f32=(py-cmd.view.y)*cmd.view.z;
 var channel:i32=i32(cmd.frame.y);
 var c:f32=cmd.rot.x;var s:f32=cmd.rot.y;var se:f32=cmd.rot.z;var ce:f32=cmd.rot.w;
 var view:vec3f=vec3f(s*ce,c*ce,se);
 if(cmd.frame.z>0.5){
   if(abs(u)<cmd.frame.z*80.0&&abs(v)<cmd.frame.z*80.0){
     return shade(u+80.0-floor((u+80.0)/160.0)*160.0,v+80.0-floor((v+80.0)/160.0)*160.0,0,view,channel);
   }
   return vec3f(0.092,0.098,0.11);
 }
 var xx:f32=u*c;var yy:f32=-u*s;
 var ex:f32=(cmd.pose.x*80.0-xx)/s;var ey:f32=(cmd.pose.y*80.0-yy)/c;
 var nearD:f32=min(ex,ey);
 var farD:f32=max((-cmd.pose.x*80.0-xx)/s,(-cmd.pose.y*80.0-yy)/c);
 var base:f32=nearD*se+40.0*ce;
 var side:i32=0;var arc:f32=0.0;
 if(nearD>farD){
   side=1;arc=80.0+xx+s*nearD;
   if(ex<ey){side=2;arc=80.0+yy+c*nearD;}
   arc=clamp(arc,0.0,159.999);
   if(v<base&&v>farD*se-4.2*ce){
     var d:f32=min(nearD,(v+4.2*ce)/se);
     var high:f32=d;
     var delta:f32=0.0;
     var z:f32=0.0;
     var x:f32=0.0;var y:f32=0.0;
     for(var a:i32=0;a<18;a++){
       x=clamp(80.0+xx+s*d,0.0,159.999);y=clamp(80.0+yy+c*d,0.0,159.999);
       z=relief(x,y);
       delta=d*se-v-z*ce;
       if(delta<=0.0){
         if(a==0&&d>=nearD-0.0001){
           var depth:f32=(v-nearD*se)/ce;
           return shade(arc,clamp((depth+z)*40.0/(40.0+z),0.0,39.999),side,view,channel);
         }
         for(var b:i32=0;b<2;b++){
            var mid:f32=(high+d)*0.5;
            var mx:f32=clamp(80.0+xx+s*mid,0.0,159.999);var my:f32=clamp(80.0+yy+c*mid,0.0,159.999);
            if(mid*se-v>relief(mx,my)*ce){high=mid;}else{d=mid;x=mx;y=my;}
         }
         return shade(x,y,0,view,channel);
       }
       high=d;
       d-=max(0.135,delta/(se+0.55*ce));
       if(d<farD){break;}
     }
   }
 }
 var t:f32=(v-40.0*ce)/se;
 return ground(xx+t*s,yy+t*c,u,v,t,base,arc,side);
}


@compute @workgroup_size(128) fn materialPass(@builtin(global_invocation_id) id:vec3u){gather(i32(id.x));}
@compute @workgroup_size(128) fn lightingPass(@builtin(global_invocation_id) id:vec3u){lightCell(i32(id.x));}
@compute @workgroup_size(128) fn bounceOne(@builtin(global_invocation_id) id:vec3u){scatter(i32(id.x),1);}
@compute @workgroup_size(128) fn bounceTwo(@builtin(global_invocation_id) id:vec3u){scatter(i32(id.x),2);}
@compute @workgroup_size(8,8) fn rasterPass(@builtin(global_invocation_id) id:vec3u){
 let w=u32(cmd.frame.x);
 if(id.x>=w||id.y>=u32(cmd.view.w)){return;}
 let pixel=id.x+id.y*w;
 var rgb=scene(f32(id.x)+cmd.sampleInfo.x,f32(id.y)+cmd.sampleInfo.y);
 if(cmd.sampleInfo.z>1.0){
    let old=unpack4x8unorm(frameBuffer[pixel]).xyz;
    rgb=mix(old,clamp(rgb,vec3f(0.0),vec3f(1.0)),1.0/cmd.sampleInfo.z);
 }
 frameBuffer[pixel]=pack4x8unorm(vec4f(rgb,1.0));
}
@compute @workgroup_size(128) fn quarterPass(@builtin(global_invocation_id) id:vec3u){reduceLight(i32(id.x),1);}
@compute @workgroup_size(128) fn widePass(@builtin(global_invocation_id) id:vec3u){reduceLight(i32(id.x),2);}
