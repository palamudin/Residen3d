// Signed distances to two successive pickups in the same world coordinates.
// Newest wins only where it has arrived.
struct Climate { wx:vec4f, g:f32, band:f32, edge:f32 }
fn ringDistance(p:vec3f,r:vec4f)->f32{
 return r.w-length((p-r.xyz)*vec3f(1.,.8,1.));
}
fn frontAt(p:vec3f,detail:bool)->Climate{
 if(C.waveA.w<=0.){return Climate(C.wx,C.up.w,0.,100.);}
 var a=ringDistance(p,C.waveA);
 var b=select(1e5,ringDistance(p,C.waveB),C.waveB.w>0.);
 if(detail&&min(abs(a),abs(b))<5.){
  let q=p.xz+p.y*vec2f(.19,-.21);
  let f=1.04*(noise(q*1.34)-.5)+.28*(noise(q*9.4)-.5);
  a+=f;b+=f;
 }
 if(a>=0.){return Climate(C.wx,C.up.w,0.,a);}
 if(b>=0.){return Climate(C.beforeA,C.waveData.x,1.,select(a,b,abs(b)< -a));}
 return Climate(C.beforeB,C.waveData.y,2.,max(a,b));
}
fn crestInk(w:vec4f,g:f32)->vec3f{
 var k=select(vec3f(.36,.81,1.),vec3f(1.,.49,.096),g>.5);
 if(w.x==1.){k=vec3f(.12,.49,1.);}
 if(w.x==2.){k=vec3f(.48,.55,1.);}
 if(w.x==3.){k=vec3f(.7,.924,1.);}
 if(w.x==4.){k=vec3f(1.,.43,.12);}
 return k;
}
fn crestTint(c:vec3f,q:Climate,gain:f32)->vec3f{
 if(C.waveA.w<=0.||abs(q.edge)>4.){return c;}
 let a=q.edge;
 let hit=1.-smoothstep(.035,.258,abs(a));
 let trail=smoothstep(-.3,.21,a)*exp(-1.82*abs(a));
 let echo=1.-smoothstep(.0,.112,abs(a-.77));
 let tint=crestInk(C.wx,C.up.w);
 return c+gain*(tint*(.71*hit+.38*trail+.083*echo)+vec3f(.50*hit*hit));
}
fn treeSkin(c:vec3f,p:vec3f,up:f32,grain:f32,lit:f32)->vec3f{
 if(C.waveA.w<=0.&&C.wx.x<.5){return c;}
 let front=frontAt(p,true);
 var w=front.wx;
 if(C.waveA.w>0.&&abs(front.edge)<1.75){
  let older=C.waveB.w>0.&&abs(ringDistance(p,C.waveB))<2.3&&ringDistance(p,C.waveA)< -1.75;
  w=mix(select(C.beforeA,C.beforeB,older),select(C.wx,C.beforeA,older),smoothstep(-1.42,1.42,front.edge));
 }
 let fresh=sat(smoothstep(.24,.82,up+.42*(grain-.57))*w.w);
 let snow=vec3f(.636,.74,.88)*(.33+.56*lit)*(.79+.24*grain);
 return crestTint(mix(c*(1.-.13*w.z),snow,.87*fresh),front,.32);
}
