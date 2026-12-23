// Relief 01. Field knots correspond to centres of 5 mm Ground columns.
// The material is fixed in the face frame. Only the viewing ray changes.
@group(0) @binding(4) var<storage,read> quads:array<vec4f>;
@group(0) @binding(5) var<storage,read> tops:array<f32>;

struct Hit { t:f32, side:i32, tests:u32 }
struct Pixel { @location(0) color:vec4f, @builtin(frag_depth) z:f32 }
const miss=Hit(1e6,0,0u);
fn screenBase(px:vec2f)->vec3f{
 let a=(px-rig.port.zw)*vec2f(1,-1)/rig.right.w;
 return rig.right.xyz*a.x+rig.up.xyz*a.y;
}
fn height(h:vec4f,p:vec2f)->f32{
 if(p.x+p.y<=1.0){return h.x+dot(h.yz-h.xx,p);}
 return h.w+dot(h.zy-h.ww,vec2f(1)-p);
}
// Intersect each linear piece algebraically within the current cell interval.
// Check BOTH pieces. A peak on the diagonal can be higher than both ray endpoints.
fn solve(h:vec4f,u:vec2f,y:f32,d:vec3f,span:f32)->f32{
 let a=h.yz-h.xx;
 let b=h.ww-h.zy;
 let den=vec2f(dot(d.xz,a),dot(d.xz,b))-vec2f(d.y);
 let dist=(vec2f(y)-vec2f(h.x+dot(u,a),h.w+dot(u-vec2f(1),b)))/max(vec2f(1e-10),den);
 let split=u.x+u.y+dist*(d.x+d.z);
 let ok=(den>vec2f(0)) & (dist>=vec2f(-.0001)) & (dist<=vec2f(span+.0001)) & vec2<bool>(split.x<=1.00002,split.y>=.99998);
 let z=select(vec2f(1e6),dist,ok);
 return max(0.0,min(z.x,z.y));
}
fn first(base:vec3f,d:vec3f,flat:bool)->Hit{
 let ro=base+vec3f(95.5,16,95.5);
 let limit=select(rig.spare[0].x+.001,28.0,flat);
 let walk=select(vec2f(-1),vec2f(1),d.xz>=vec2f(0));
 let inv=walk/max(abs(d.xz),vec2f(1e-9));
 let t0=(vec2f(-95.5)-base.xz)*inv;
 let t1=(vec2f(95.5)-base.xz)*inv;
 let near=min(t0,t1);
 let far=max(t0,t1);
 let wall=max(near.x,near.y);
 var t=max(wall,(limit-ro.y)/d.y);
 let end=min(min(far.x,far.y),-ro.y/d.y);
 if(end<t){return miss;}
 if(t==wall){
  let side=select(select(4,3,d.z>0),select(2,1,d.x>0),near.x>=near.y);
  let p=ro+d*t;
  let c=clamp(floor(p.xz),vec2f(0),vec2f(190));
  let k=i32(c.x)+192*i32(c.y);
  if(flat || p.y<=height(quads[k],clamp(p.xz-c,vec2f(0),vec2f(1)))){return Hit(t,side,0u);}
 }
 if(flat){return Hit(t,0,0u);}
 let forward=step(vec2f(0),d.xz);
 var tested=0u;
 // A segment crosses at most 47 tiles and 381 cells. No angle-dependent flat fallback.
 var tile=clamp(floor((ro.xz+t*d.xz+walk*.00003)/8.0),vec2f(0),vec2f(23));
 for(var j=0;j<50;j++){
  let ends=((tile+forward)*8.0-ro.xz)*inv;
  let next=min(end,min(ends.x,ends.y));
  let ceiling=tops[i32(tile.x)+24*i32(tile.y)];
  // Jump to this tile's upper bound or skip the entire tile.
  var entry=max(t,(ceiling-ro.y)/d.y);
  if(entry<=next){
   let lo=tile*8.0;
   var c=clamp(floor(ro.xz+d.xz*entry+walk*.00002),lo,min(lo+vec2f(7),vec2f(190)));
   for(var i=0;i<17;i++){
    let stop=(c+forward-ro.xz)*inv;
    let outT=min(next,min(stop.x,stop.y));
    let p=ro+entry*d;
    let h=quads[i32(c.x)+192*i32(c.y)];
    tested++;
    if(ro.y+outT*d.y<=max(max(h.x,h.y),max(h.z,h.w))+.00005){
     let hit=solve(h,p.xz-c,p.y,d,outT-entry);
     if(hit<1e5){return Hit(hit+entry,0,tested);}
    }
    if(outT>=next){break;}
    c+=walk*select(vec2f(0),vec2f(1),stop<=vec2f(outT));
    entry=outT;
   }
  }
  if(next>=end){break;}
  tile+=walk*select(vec2f(0),vec2f(1),ends<=vec2f(next));
  t=next;
 }
 return miss;
}
@vertex fn fullscreen(@builtin(vertex_index)i:u32)->@builtin(position)vec4f{
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,.999,1);
}
fn colorAt(p:vec3f,side:i32)->vec4f{
 let v=soil(p.x,p.z,p.y,side,i32(rig.settings.y));
 return vec4f(v,1.0);
}
@fragment fn trace(@builtin(position) f:vec4f)->Pixel{
 let origin=screenBase(f.xy);
 let d=-rig.view.xyz;
 let flat=f.x<rig.spare[0].y;
 let hit=first(origin,d,flat);
 if(hit.t>1e5){return Pixel(vec4f(floorColor(f.x,f.y),1),1.0);}
 let p=origin+d*hit.t+vec3f(96,16,96);
 var color=colorAt(p,hit.side);
 if(rig.spare[0].w>0.5){color=vec4f(tintMap(f32(hit.tests)/12.0),1);}
 return Pixel(color,.5+hit.t*.0023);
}

// Separate depth-tested strip at a constant physical height.
@vertex fn bar(@builtin(vertex_index) i:u32)->@builtin(position)vec4f{
 let x=select(-101.0,101.0,i==1u||i==2u||i==4u);
 let z=select(-1.45,1.45,i==2u||i==4u||i==5u);
 let pos=vec3f(x,rig.spare[0].z-16.0,z);
 let px=rig.port.zw+vec2f(dot(pos,rig.right.xyz),-dot(pos,rig.up.xyz))*rig.right.w;
 return vec4f(px*vec2f(2,-2)/rig.port.xy+vec2f(-1,1),.5-dot(pos,rig.view.xyz)*.0023,1);
}
@fragment fn stripe(@builtin(position) pos:vec4f)->@location(0)vec4f{
 return vec4f(mix(vec3f(.96,.34,.035),vec3f(1,.91,.62),step(.78,fract((pos.x+.6*pos.y)/16.))),1);
}

// Matching indexed reference for device measurements, generated only on demand.
struct Ref { @builtin(position) pos:vec4f,@location(0) mat:vec3f,@location(1) @interpolate(flat) side:i32 }
@vertex fn reference(@builtin(vertex_index) id:u32)->Ref{
 var x=id%192u;var z=id/192u;
 var bottom=false;var side=0i;
 if(id>=36864u){
  let j=id-36864u;
  side=1+i32(j/384u);
  let edge=select(0u,191u,side==2||side==4);
  x=select(j%192u,edge,side<=2);
  z=select(edge,j%192u,side<=2);
  bottom=(j/192u)%2u==1u;
 }
 let p=vec3f(f32(x)+.5,select(field[x+192u*z].state.x,0.0,bottom),f32(z)+.5);
 let pos=p-vec3f(96,16,96);
 let px=rig.port.zw+vec2f(dot(pos,rig.right.xyz),-dot(pos,rig.up.xyz))*rig.right.w;
 return Ref(vec4f(px*vec2f(2,-2)/rig.port.xy+vec2f(-1,1),.5-dot(pos,rig.view.xyz)*.0023,1),p,side);
}
@fragment fn dense(a:Ref)->@location(0)vec4f{return colorAt(a.mat,a.side);}
@fragment fn background(@builtin(position) p:vec4f)->@location(0)vec4f{return vec4f(floorColor(p.x,p.y),1);}
