// SLT1. New layers 17..20 of frothBlock contain 32 periodic 64² slices.
// Only LOD zero has the one-texel wrap gutters needed by the linear sampler.
fn siltSlice(f:u32, uv:vec2f)->vec3f{
 let i=f&31u;
 let cell=vec2f(f32(i%3u),f32((i%9u)/3u));
 let st=(cell*66.+1.+64.*uv)/256.;
 return textureSampleLevel(frothBlock,sm,st,17+i32(i/9u),0.).rgb;
}
// Input is a parcel position in metres and a time in seconds. The returned
// channels are normalized bed uptake and horizontal displacement in metres.
fn siltSwirl(p:vec2f,t:f32)->vec3f{
 let uv=fract(p/16.);
 let phase=fract(t/16.)*32.;
 let frame=u32(phase);
 let field=mix(siltSlice(frame,uv),siltSlice(frame+1u,uv),fract(phase));
 return vec3f((field.r-.627897)*6.076317,(field.gb*255.-128.)*(1.5/127.));
}
