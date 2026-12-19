// Common numeric kernel for C/SIMD128 and WebGPU compute. Units = lattice pitch.
// x/y are slab-local coordinates. z is up. Views and lights are unit vectors.
fn float sat1(float x){return min(1.0,max(x,0.0));}
fn float smooth01(float x){float a=sat1(x);return a*a*(3.0-2.0*a);}
fn float square(float x){return x*x;}
fn float fifth(float x){return x*x*x*x*x;}
fn v3 norm(v3 x){return x*inversesqrt(max(0.000001,dot(x,x)));}
fn int span(int f){if(f==0){return 256;}return 64;}
fn int indexOf(int x,int y,int f){
 int row=0;
 if(f>0){row=192+64*f;}
 if(f>0){return (x&255)+(row+i32(clamp1(f32(y),0.0,63.0)))*256;}
 return (x&255)+((row+(y&255))*256);
}
fn int rockID(float x,float y,int f){
 int row=0;
 int mask=1023;
 if(f>0){row=768+256*f;mask=255;}
 return (i32(floor(x*6.4))&1023)+((row+(i32(floor(y*6.4))&mask))*1024);
}
fn v3 localV(v3 dir,int f){
 if(f==1){return V(dir.x,-dir.z,dir.y*cmd.pose.y);}
 if(f==2){return V(dir.y,-dir.z,dir.x*cmd.pose.x);}
 return dir;
}
fn v3 fireColor(float t){
 float red=t*(2.1+6.6*t);
 return V(red,red*(0.023+t*t*0.325),red*(0.001+0.043*fifth(t)));
}
fn int fluidID(int x,int y){return ((x+160)%160)+((y+160)%160)*160;}
fn v4 waterAt(int x,int y){
 v4 a=filmData[fluidID(x,y)];
 float c=floor(a.w*0.000244140625);
 return Q(a.y,a.z,c/4095.0,(a.w-c*4096.0)/4095.0);
}
fn void gather(int i){
 int x=i&255;
 int y=i>>8;
 int f=0;
 if(y>=256){f=1+(y-256)/64;y=y&63;}
 float X=(f32(x)+0.5)*0.625;
 float Y=(f32(y)+0.5)*0.625;
 int m=rockID(X,Y,f);
 Rock a=rock[m];
 v4 color=unpack4x8unorm(a.color);
 v4 extras=unpack4x8unorm(a.aux);
 v3 rho=color.xyz*color.xyz;
 v2 nn=unpack2x16snorm(a.slope)*3.0;
 float z=a.z;
 float hot=0.0;
 float glass=0.0;
 float offset=0.0;
 float heat=0.0;
 float fluid=0.0;
 if(cmd.frame.w>0.5){
   float u=X-0.5;
   float v=Y-0.5;
   if(f==1){v=-0.5;}
   if(f==2){u=-0.5;v=X-0.5;}
   int ix=i32(floor(u));int iy=i32(floor(v));
   float fx=u-f32(ix);float fy=v-f32(iy);
   v4 w=mix(mix(waterAt(ix,iy),waterAt(ix+1,iy),fx),mix(waterAt(ix,iy+1),waterAt(ix+1,iy+1),fx),fy);
   float h=mix(mix(filmData[fluidID(ix,iy)].x,filmData[fluidID(ix+1,iy)].x,fx),mix(filmData[fluidID(ix,iy+1)].x,filmData[fluidID(ix+1,iy+1)].x,fx),fy);
   float core=w.x;float skin=w.y;float crack=w.z;glass=w.w;
   if(f>0){
     float mid=sat1(Y*0.13);
     float weak=sat1((z+0.13)*0.63+extras.y*0.33);
     skin=mix(skin,core*(0.50+weak*0.16),mid);
     crack=mix(crack,sat1(crack*0.72+weak*0.49-0.24),mid);
     glass*=1.0-0.2*sat1(Y*0.21);
   }
   crack=sat1(crack+extras.y*0.126*(crack+0.16)*glass);
   float gap=sat1((crack-0.36)*1.48);
   heat=mix(skin,core,gap)+0.012*extras.y*glass;
   hot=sat1((heat-0.535)*2.21);
   fluid=smooth01((heat-0.688)*3.6);
   offset=((h-1.0)*1.82+0.55*(1.0-crack)-0.52*gap)*glass;
   z=z*(1.0-glass*(0.28+0.55*fluid))+offset;
   rho=mix(rho,V(0.029,0.027,0.029),glass);
 }
 Cell rec;
 rec.rho=Q(rho.x,rho.y,rho.z,z);
 rec.state=Q(hot,glass,offset,heat);
 rec.slopes=Q(nn.x,nn.y,extras.x,fluid);
 cells[i]=rec;
}
fn v3 normalCell(int x,int y,int f,int i){
 v4 n=cells[i].slopes;
 float du=cells[indexOf(x-1,y,f)].rho.w-cells[indexOf(x+1,y,f)].rho.w;
 float dv=cells[indexOf(x,y-1,f)].rho.w-cells[indexOf(x,y+1,f)].rho.w;
 return norm(V(du*0.57+n.x*0.32,dv*0.57+n.y*0.32,1.0));
}
fn float visibleKey(int x,int y,int f,float z,v3 l){
 if(l.z<0.001){return 0.0;}
 float occlusion=0.0;
 float dist=1.0;
 for(int j=0;j<8;j++){
   int sx=x+i32(round(l.x*dist));int sy=y+i32(round(l.y*dist));
   if(cmd.frame.z<0.5&&(sx<0||sx>=256||sy<0||sy>=span(f))){break;}
   float dz=cells[indexOf(sx,sy,f)].rho.w-z-0.056;
   float slope=dz*1.6/dist-l.z;
   occlusion=max(occlusion,0.53+slope/(0.06+cmd.key.w*1.8));
   dist*=1.56;
 }
 return 1.0-smooth01(occlusion);
}
fn float wrap(float d,float radius){return sat1((d+radius)/(1.0+radius));}
fn v3 irradiance(v3 n,v3 k,v3 f,v3 r,float shadow,float ao){
 float kd=wrap(dot(n,k),cmd.key.w*0.60)*shadow*cmd.power.x;
 float fd=wrap(dot(n,f),0.28)*cmd.power.y;
 float rd=wrap(dot(n,r),0.13)*cmd.power.z;
 return (cmd.warm.xyz*kd+cmd.cool.xyz*fd+cmd.edge.xyz*rd+cmd.sky.xyz)*ao;
}
fn void lightCell(int i){
 int x=i&255;int y=i>>8;int face=0;
 if(y>=256){face=1+(y-256)/64;y=y&63;}
 v3 n=normalCell(x,y,face,i);
 normals[i]=Q(n.x,n.y,n.z,0.0);
 v3 k=localV(cmd.key.xyz,face);
 v3 fill=localV(cmd.fill.xyz,face);
 v3 rim=localV(cmd.rim.xyz,face);
 Cell c=cells[i];
 float vis=visibleKey(x,y,face,c.rho.w,k);
 float ao=c.slopes.z;
 v3 e=irradiance(n,k,fill,rim,vis,ao);
 v3 lit=e*c.rho.xyz+fireColor(c.state.x)*cmd.optic.z;
 direct[i]=Q(lit.x,lit.y,lit.z,vis);
}
// Transfer coefficients are tabulated for a fixed microgeometry. The first
// bounce creates the table while reading light. Bounce two and subsequent
// changes to the rig just look up the sixteen stored weights per patch.
fn void scatter(int i,int passNum){
 int x=i&255;int y=i>>8;int f=0;
 if(y>=256){f=1+(y-256)/64;y=y&63;}
 v3 sum=V(0.0,0.0,0.0);
 float weight=0.0;
 int tableBase=98304+4*i;
 for(int row=0;row<4;row++){
   v4 coeff=Q(0.0,0.0,0.0,0.0);
   int fresh=0;
   if(passNum==1&&cmd.sampleInfo.w>0.5){fresh=1;}
   if(fresh==0){coeff=normals[tableBase+row];}
   for(int k=0;k<4;k++){
     int u=1;int v=0;
     if((k&1)==1){u=0;v=1;}
     if((k&2)==2){u=-u;v=-v;}
     if((row&1)==1){int b=u+v;v=u-v;u=b;}
     if(row>=2){u*=5;v*=5;}
     int t=indexOf(x+u,y+v,f);
     if(fresh==1){
       if(cmd.frame.z<0.5&&(x+u<0||x+u>=256||y+v<0||y+v>=span(f))){continue;}
       v3 line=V(0.625*f32(u),0.625*f32(v),cells[t].rho.w-cells[i].rho.w);
       v3 d=norm(line);
       float facing=wrap(dot(normals[i].xyz,d),0.38)*wrap(-dot(normals[t].xyz,d),0.38);
       float visible=1.0;
       if(row>=2){
         float mid=cells[indexOf(x+u/2,y+v/2,f)].rho.w;
         visible=0.67*(1.0-smooth01((mid-0.5*(cells[i].rho.w+cells[t].rho.w)-0.05)*2.6));
       }
       coeff[k]=visible*(facing+0.020)*0.144;
     }
     v3 light=V(0.0,0.0,0.0);
     if(passNum==1){light=direct[t].xyz;}else{light=bounce[t].xyz*cells[t].rho.xyz;}
     sum+=coeff[k]*light;
   }
   if(fresh==1){normals[tableBase+row]=coeff;}
   weight+=coeff.x+coeff.y+coeff.z+coeff.w;
 }
 sum*=min(1.0,0.81/max(0.01,weight));
 if(passNum==1){bounce[i]=Q(sum.x,sum.y,sum.z,weight);}
 else{
   sum+=bounce[i].xyz;
   indirect[i]=Q(sum.x,sum.y,sum.z,direct[i].w);
 }
}
// Two further area scales. RGB is outgoing diffuse radiance. Alpha is
// emission power, independent of the studio lamps.
fn void reduceLight(int i,int level){
 int width=64;
 if(level==2){width=16;}
 int origin=4*(i%width)+16*width*(i/width);
 v4 total=Q(0.0,0.0,0.0,0.0);
 for(int j=0;j<16;j++){
   int p=origin+(j&3)+(j>>2)*width*4;
   if(level==1){
     v3 a=direct[p].xyz;
     total+=Q(a.x,a.y,a.z,square(cells[p].state.x));
   }else{total+=normals[491520+p];}
 }
 int dest=491520+i;
 if(level==2){dest+=6144;}
 normals[dest]=total*0.0625;
}
fn v4 filteredLight(float x,float y,int f,int level){
 int base=491520;int w=64;
 if(level==2){base+=6144;w=16;}
 int h=w;
 if(f>0){base+=w*w+(f-1)*w*w/4;h=w/4;}
 float u=x*(f32(w)/160.0)-0.5;
 float v=y*(f32(w)/160.0)-0.5;
 if(cmd.frame.z<0.5){
   u=clamp1(u,0.0,f32(w)-1.001);v=clamp1(v,0.0,f32(h)-1.001);
 }
 int a=i32(floor(u));int b=i32(floor(v));
 float du=u-f32(a);float dv=v-f32(b);
 int l=a&(w-1);int r=(a+1)&(w-1);
 int t=base+(b&(h-1))*w;int bot=base+((b+1)&(h-1))*w;
 return mix(mix(normals[t+l],normals[t+r],du),mix(normals[bot+l],normals[bot+r],du),dv);
}
fn v4 stateAt(float x,float y,int face){
 float u=x*1.6-0.5;float v=y*1.6-0.5;
 int a=i32(floor(u));int b=i32(floor(v));
 float du=u-f32(a);float dv=v-f32(b);
 if(cmd.frame.z<0.5){
   if(a<0){a=0;du=0.0;}if(a>254){a=254;du=1.0;}
   if(b<0){b=0;dv=0.0;}if(b>=span(face)-1){b=span(face)-2;dv=1.0;}
 }
 return mix(mix(cells[indexOf(a,b,face)].state,cells[indexOf(a+1,b,face)].state,du),mix(cells[indexOf(a,b+1,face)].state,cells[indexOf(a+1,b+1,face)].state,du),dv);
}
fn v4 giAt(float x,float y,int face){
 float u=x*1.6-0.5;float v=y*1.6-0.5;
 int a=i32(floor(u));int b=i32(floor(v));
 float du=u-f32(a);float dv=v-f32(b);
 if(cmd.frame.z<0.5){
   if(a<0){a=0;du=0.0;}if(a>254){a=254;du=1.0;}
   if(b<0){b=0;dv=0.0;}if(b>=span(face)-1){b=span(face)-2;dv=1.0;}
 }
 return mix(mix(indirect[indexOf(a,b,face)],indirect[indexOf(a+1,b,face)],du),mix(indirect[indexOf(a,b+1,face)],indirect[indexOf(a+1,b+1,face)],du),dv);
}
fn float relief(float x,float y){
 float z=rock[rockID(x,y,0)].z;
 if(cmd.frame.w>0.5){
   int i=indexOf(i32(floor(x*1.6)),i32(floor(y*1.6)),0);
   z=z*(1.0-cells[i].state.y*(0.28+0.55*cells[i].slopes.w))+cells[i].state.z;
 }
 return z;
}
fn float specular(v3 n,v3 v,v3 l,float rough,float size){
 v3 h=norm(l+v);
 float nh=sat1(dot(n,h));float nl=wrap(dot(n,l),size*0.45);
 float nv=max(0.08,dot(n,v));
 float alpha=square(rough*rough)+square(size*0.67)+0.0016;
 float den=1.0+(alpha-1.0)*nh*nh;
 float D=alpha/(den*den);
 float fres=0.038+0.962*fifth(1.0-sat1(dot(v,h)));
 float mask=nl/(nl*(1.0-rough*0.38)+rough*0.38+0.0005);
 return D*fres*mask*0.25/(nv*(1.0-rough*0.38)+rough*0.38);
}
fn v3 toneMap(v3 a){
 v3 rgb=a*cmd.power.w;
 // Filmic shoulder per colour channel.
 v3 out0=rgb*(rgb*2.51+V(0.03,0.03,0.03))/(rgb*(rgb*2.43+V(0.59,0.59,0.59))+V(0.14,0.14,0.14));
 return sqrt3(out0);
}
fn v3 shade(float x,float y,int face,v3 view,int viewMode){
 int j=rockID(x,y,face);
 Rock a=rock[j];
 v4 mat=unpack4x8unorm(a.color);v4 auxData=unpack4x8unorm(a.aux);
 v2 grad=unpack2x16snorm(a.slope)*3.0;
 float blem=auxData.y;
 float rough=mat.w;
 float h=a.z;
 float ao=auxData.x;
 float hot=0.0;
 float heat=0.0;
 v3 base=mat.xyz;
 int sx=i32(floor(x*1.6));int sy=i32(floor(y*1.6));
 int i=indexOf(sx,sy,face);
 if(cmd.frame.w>0.5){
   float grain=auxData.w-0.5;
   v4 state=stateAt(x+grain*0.55,y+grain*0.38,face);
   float g=state.y;
   float soft=cells[i].slopes.w;
   float wear=1.0-g*(0.28+0.55*soft);
   float dx=cells[indexOf(sx-1,sy,face)].state.z-cells[indexOf(sx+1,sy,face)].state.z;
   float dy=cells[indexOf(sx,sy-1,face)].state.z-cells[indexOf(sx,sy+1,face)].state.z;
   grad=grad*wear+P(dx,dy)*0.58;
   h=h*wear+state.z;
   heat=sat1(state.w+grain*0.053*g);
   hot=sat1((heat-0.535)*2.21);
   base=mix(base,V(0.173,0.165,0.169)*(0.94+grain*0.67+blem*0.17),g);
   rough=mix(rough,0.569-0.42*soft+0.208*grain,g);
 }
 if(viewMode==1){return base;}
 if(viewMode==2){return gray(0.5+h/6.0);}
 if(viewMode==3){return norm(V(grad.x,-grad.y,1.0))*0.5+gray(0.5);}
 if(viewMode==4){return gray(rough);}
 if(viewMode==5){return V(min(1.0,2.412*hot),0.737*hot*hot*(1.32-0.32*hot),0.243*square(square(hot)));}
 if(viewMode==6){return palette(i32(round(auxData.z*255.0)))*(1.0-a.hole);}
 if(viewMode==7){return V(0.075+1.4*blem,0.09+0.84*blem,0.106+0.22*blem);}
 if(viewMode==8){return V(0.055+1.31*heat,0.09+heat*heat*heat*0.88,0.17+0.45*heat);}
 if(viewMode==9){return gray(ao);}
 if(viewMode==10){return gray(a.hole);}
 v4 bounceLight=giAt(x,y,face);
 v3 k=localV(cmd.key.xyz,face);v3 f=localV(cmd.fill.xyz,face);v3 r=localV(cmd.rim.xyz,face);
 v3 v=localV(view,face);
 float gx=grad.x;float gy=grad.y;
 float bevel=0.0;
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
 v3 n=norm(V(gx*0.89,gy*0.89,1.0));
 float shadow=bounceLight.w;
 float sh=mix(0.035,1.0,shadow);
 // Three near-field blockers, sampled at mineral resolution.
 if(k.z>0.0&&cells[i].state.y<0.025){
   float horizon=0.0;
   for(int q=1;q<=3;q++){
     float r0=f32(q)*0.164;
     float tx=x+r0*k.x;float ty=y+r0*k.y;
     if(cmd.frame.z<0.5&&(tx<0.0||tx>=160.0||ty<0.0||ty>=f32(span(face))*0.625)){break;}
     float dz=rock[rockID(tx,ty,face)].z-h-0.016;
     horizon=max(horizon,(dz/r0-k.z)/(0.15+cmd.key.w)+0.5);
   }
   sh*=1.0-0.84*smooth01(horizon);
 }
 v3 albedo=base*base;
 v3 lighting=irradiance(n,k,f,r,sh,ao);
 v3 refl=cmd.warm.xyz*(cmd.power.x*sh*specular(n,v,k,rough,cmd.key.w));
 refl+=cmd.cool.xyz*(cmd.power.y*specular(n,v,f,rough,0.6));
 refl+=cmd.edge.xyz*(cmd.power.z*specular(n,v,r,rough,0.17));
 float facing=sat1(dot(v,n));
 v3 back=cmd.cool.xyz*0.006*(1.0-rough)*square(1.0-facing);
 float floorWeight=0.0;
 if(face>0){floorWeight=sat1(0.23+0.58*bevel-0.4*n.y);}
 v3 gi=(bounceLight.xyz*(albedo+gray(0.032))+cmd.sky.xyz*albedo*(0.21+floorWeight))*cmd.optic.x*ao;
 v3 emission=fireColor(hot)*cmd.optic.z;
 float dark=1.0-0.72*bevel*bevel*bevel;
 v3 hdr=(albedo*lighting+(refl+back)*ao+gi)*dark;
 // Scatter a small amount of radiance through the hot edge of the crust.
 if(cmd.frame.w>0.5){
   float nearGlow=filteredLight(x,y,face,1).w;
   float broadGlow=filteredLight(x,y,face,2).w;
   float intensity=(0.31*nearGlow+0.18*broadGlow)*cmd.optic.y*cmd.optic.z;
   hdr+=V(1.0,0.074,0.004)*intensity;
 }
 if(viewMode==11){return toneMap(gi*3.0);}
 return toneMap(hdr+emission);
}
fn float sdRect(float x,float y){
 float dx=abs(x)-80.0;float dy=abs(y)-80.0;
 return min(max(dx,dy),0.0)+sqrt1(square(max(dx,0.0))+square(max(dy,0.0)));
}
fn v3 ground(float x,float y,float u,float v,float dep,float edgeY,float arc,int side){
 float d=max(0.0,sdRect(x,y));
 v3 key=cmd.key.xyz;
 float foot=40.0/max(0.12,key.z);
 // Project a 40-unit slab along the light. Its planar shadow is the Minkowski
 // sum of the footprint and a segment, with three separating axes.
 float ux=key.x*foot*0.5;float uy=key.y*foot*0.5;
 float strip=abs(x*key.y-y*key.x)-80.0*(abs(key.x)+abs(key.y));
 float dist=max(strip*inversesqrt(0.0001+key.x*key.x+key.y*key.y),max(abs(x+ux)-80.0-abs(ux),abs(y+uy)-80.0-abs(uy)));
 float pen=1.1+cmd.key.w*min(foot,2.1*d+2.0)*1.28;
 float cover=smooth01(0.50+0.53*dist/pen);
 float contact=0.23+0.77*d/(d+4.0);
 float spread=1.0/(1.0+square((u+29.0)/152.0)+square((v+87.0)/105.0));
 float vign=spread*spread;
 v3 floorCol=cmd.backdrop.xyz*(0.23+1.07*vign+0.14*cover)*(0.58+0.42*cover)*contact;
 floorCol+=cmd.warm.xyz*(cover*vign*cmd.power.x*0.009)*contact;
 if(d<90.0&&side>0&&cmd.frame.y!=11.0&&cmd.optic.w>0.0){
   float distY=v-edgeY;
   float z=40.0-distY/max(0.08,cmd.rot.w);
   if(z>0.0&&z<40.0){
     float b=sat1(1.0-distY/41.0)*smooth01(z/12.0);
     float width=1.0+0.38*distY;
     b*=smooth01((90.0-d)/46.0)*smooth01(min(arc,160.0-arc)/width);
     v3 detail=filteredLight(arc,z,side,1).xyz;
     v3 wide=filteredLight(arc,z,side,2).xyz;
     v3 rad=mix(detail,wide,smooth01(distY/27.0));
     floorCol+=rad*(cmd.optic.w*0.133*b*b);
   }
 }
 if(cmd.frame.y==11.0){floorCol=V(0.0,0.0,0.0);}
 if(d<86.0&&cmd.optic.x>0.0){
   // Two perpendicular walls exchange light with the floor. A wall's
   // apparent area vanishes at grazing angles outside its endpoints.
   float dx=max(abs(x)-80.0,0.0);float dy=max(abs(y)-80.0,0.0);
   float coverageX=smooth01(dx*0.5)*(dx+0.3)/(dx+dy+0.3);
   float coverageY=smooth01(dy*0.5)*(dy+0.3)/(dx+dy+0.3);
   float depth=34.5-19.0*d/(d+13.0);
   v3 flux=V(0.0,0.0,0.0);
   if(coverageY>0.0){flux+=filteredLight(x+80.0,depth,1,2).xyz*coverageY;}
   if(coverageX>0.0){flux+=filteredLight(y+80.0,depth,2,2).xyz*coverageX;}
   floorCol+=flux*(cmd.optic.x*0.082*contact*square(1.0-d/86.0)/(1.0+d*0.092));
 }
 if(cmd.frame.y==11.0){return toneMap(floorCol*3.0);}
 // Out-of-focus light from emissive seams just beyond the silhouette.
 if(cmd.frame.w>0.5&&cmd.frame.y==0.0&&cmd.optic.y>0.0){
   float lift=40.0*cmd.rot.w/cmd.rot.z;
   float tx=x+lift*cmd.rot.y;float ty=y+lift*cmd.rot.x;
   float distTop=max(0.0,sdRect(tx,ty));
   if(distTop<26.0){
     float heat=filteredLight(tx+80.0,ty+80.0,0,2).w;
     floorCol+=V(0.35,0.036,0.003)*heat*cmd.optic.y*square(1.0-distTop/26.0)/(1.0+distTop*0.42);
   }
 }
 return toneMap(floorCol);
}
fn v3 scene(float px,float py){
 float u=(px-cmd.view.x)*cmd.view.z;
 float v=(py-cmd.view.y)*cmd.view.z;
 int channel=i32(cmd.frame.y);
 float c=cmd.rot.x;float s=cmd.rot.y;float se=cmd.rot.z;float ce=cmd.rot.w;
 v3 view=V(s*ce,c*ce,se);
 if(cmd.frame.z>0.5){
   if(abs(u)<cmd.frame.z*80.0&&abs(v)<cmd.frame.z*80.0){
     return shade(u+80.0-floor((u+80.0)/160.0)*160.0,v+80.0-floor((v+80.0)/160.0)*160.0,0,view,channel);
   }
   return V(0.092,0.098,0.11);
 }
 float xx=u*c;float yy=-u*s;
 float ex=(cmd.pose.x*80.0-xx)/s;float ey=(cmd.pose.y*80.0-yy)/c;
 float nearD=min(ex,ey);
 float farD=max((-cmd.pose.x*80.0-xx)/s,(-cmd.pose.y*80.0-yy)/c);
 float base=nearD*se+40.0*ce;
 int side=0;float arc=0.0;
 if(nearD>farD){
   side=1;arc=80.0+xx+s*nearD;
   if(ex<ey){side=2;arc=80.0+yy+c*nearD;}
   arc=clamp1(arc,0.0,159.999);
   if(v<base&&v>farD*se-4.2*ce){
     float d=min(nearD,(v+4.2*ce)/se);
     float high=d;
     float delta=0.0;
     float z=0.0;
     float x=0.0;float y=0.0;
     for(int a=0;a<18;a++){
       x=clamp1(80.0+xx+s*d,0.0,159.999);y=clamp1(80.0+yy+c*d,0.0,159.999);
       z=relief(x,y);
       delta=d*se-v-z*ce;
       if(delta<=0.0){
         if(a==0&&d>=nearD-0.0001){
           float depth=(v-nearD*se)/ce;
           return shade(arc,clamp1((depth+z)*40.0/(40.0+z),0.0,39.999),side,view,channel);
         }
         for(int b=0;b<2;b++){
            float mid=(high+d)*0.5;
            float mx=clamp1(80.0+xx+s*mid,0.0,159.999);float my=clamp1(80.0+yy+c*mid,0.0,159.999);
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
 float t=(v-40.0*ce)/se;
 return ground(xx+t*s,yy+t*c,u,v,t,base,arc,side);
}

