 @group(0) @binding(6) var<storage,read> splitIndex:array<u32>;
 @group(0) @binding(7) var<storage,read> transforms:array<mat4x4f>;
 @group(0) @binding(8) var<storage,read_write> released:array<f32>;
 @compute @workgroup_size(128)
 fn moveParts(@builtin(global_invocation_id) tid:vec3u){
  let i=tid.x;if(i>=arrayLength(&splitIndex)){return;}
  let key=splitIndex[i];let m=transforms[key>>24u];let mode=m[3].w;
  if(mode==0.){return;}
  let o=(key&0xffffffu)*10u;
  if(mode==3.){posed[o]=0.;posed[o+1u]=0.;posed[o+2u]=0.;return;}
  let b=i*6u;
  if(mode==1.){for(var k=0u;k<6u;k++){released[b+k]=posed[o+k];}}
  for(var k=0u;k<6u;k+=3u){
   var q=vec3f(released[b+k],released[b+k+1u],released[b+k+2u]);
   if(mode==4.){q=vec3f(posed[o+k],posed[o+k+1u],posed[o+k+2u]);}
   let v=(m*vec4f(q,select(0.,1.,k==0u))).xyz;
   posed[o+k]=v.x;posed[o+k+1u]=v.y;posed[o+k+2u]=v.z;
  }
 }
