// 25 mm across the road. The guard row is a copy of the next layer's
// first row. Address the pair by its lower index across layer boundaries.
fn gritPair(i:vec2i)->vec4f{
 let y=i.y+i32(roadOrigin())*12+48;
 let layer=clamp((y-1)>>12u,0,63);
 let st=vec2f(f32(i.x),f32(y-layer*4096))/vec2f(512,4097);
 return (textureGather(0,tracks,clampSam,st,layer)*255.-128.)/32.;
}
fn gravelCut(q:vec2f)->vec3f{
 let pos=vec2f(256.+q.x*40.,q.y*12.);
 let a=vec2i(floor(pos));let t=fract(pos);
 let lu=gritPair(a);let ru=gritPair(a+vec2i(2,0));
 let ld=gritPair(a+vec2i(0,2));let rd=gritPair(a+vec2i(2,2));
 return samplePress(lu,ru,ld,rd,t,40.,1.);
}
