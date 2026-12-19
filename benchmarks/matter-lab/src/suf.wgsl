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
