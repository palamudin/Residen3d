// Shared Ridge solid/water depth input, original fire optics, and a first
// world-facing composition. No Studio burner, global Dream/bloom or hardware
// performance eligibility is implied by this integration trial.
const passWgsl=`
struct Frame { clip:mat4x4f, rays:mat4x4f, eye:vec3f, seconds:f32, size:vec2f, exposure:f32, focalScale:f32 };
struct FireWorld { anchorA:vec3f, timeA:f32, anchorB:vec3f, timeB:f32 };
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<uniform> fire:FireWorld;
@group(0) @binding(2) var baseColor:texture_2d<f32>;
@group(0) @binding(3) var sceneDepth:texture_depth_multisampled_2d;
@group(0) @binding(4) var<storage,read> stateA:array<vec4f>;
@group(0) @binding(5) var<storage,read> velocityA:array<vec4f>;
@group(0) @binding(6) var<storage,read> stateB:array<vec4f>;
@group(0) @binding(7) var<storage,read> velocityB:array<vec4f>;
fn entry(eye:vec3f,rd:vec3f)->f32 {
  let inv=1./rd;
  let a=(vec3f(-1.5,0.,-1.5)-eye)*inv;
  let b=(vec3f(1.5,6.,1.5)-eye)*inv;
  let low=min(a,b);
  return max(max(low.x,low.y),max(low.z,0.));
}
@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
}
@fragment fn pixel(@builtin(position) p:vec4f)->@location(0) vec4f {
  let xy=vec2i(p.xy);
  let base=textureLoad(baseColor,xy,0);
  let uv=p.xy/frame.size;
  let ndc=vec2f(uv.x*2.-1.,1.-uv.y*2.);
  let h=frame.rays*vec4f(ndc,1.,1.);
  let rd=normalize(h.xyz/h.w);
  let eyeA=frame.eye-fire.anchorA;
  let eyeB=frame.eye-fire.anchorB;
  // Resolve by nearest covered sample to stop smoke exactly before solid foreground
  // and water. The original Ridge depth remains untouched.
  var d=1.;
  for(var i=0;i<4;i++){d=min(d,textureLoad(sceneDepth,xy,i));}
  let hit=frame.rays*vec4f(ndc,d,1.);
  let far=select(length(hit.xyz/hit.w),100000.,d>=1.);
  let a=residentFire(uv,eyeA,rd,&stateA,&velocityA,fire.timeA,0.,far);
  let b=residentFire(uv,eyeB,rd,&stateB,&velocityB,fire.timeB,0.,far);
  // The two authored domains do not overlap. Choose optical order per ray,
  // not by emitter ID or projected center; empty/missed volumes are identity.
  let emission=select(b.xyz+b.w*a.xyz,a.xyz+a.w*b.xyz,entry(eyeA,rd)<=entry(eyeB,rd));
  let volume=vec4f(emission,a.w*b.w);
  if (volume.w==1. && all(volume.xyz==vec3f(0.))) { return base; }
  // Ridge scene color is display-space. The first integrated convention decodes
  // the background to approximate linear response and re-encodes once; preserves
  // source emission through an HDR intermediate rather than an opaque orange sprite.
  let radiance=base.rgb*base.rgb*volume.w + volume.rgb*.85*frame.exposure;
  return vec4f(sqrt(max(radiance,vec3f(0.))),base.a);
}
`;
const withSurface=shader=>shader
  .replace('fn entry(',`@group(0) @binding(8) var<storage,read> mudColor:array<u32>;
@group(0) @binding(9) var<storage,read> mudDepth:array<f32>;
fn entry(`)
  .replace('let base=textureLoad(baseColor,xy,0);','var base=textureLoad(baseColor,xy,0);')
  .replace('let far=select(length(hit.xyz/hit.w),100000.,d>=1.);',`var far=select(length(hit.xyz/hit.w),100000.,d>=1.);
  let i=u32(xy.x)+u32(xy.y)*u32(frame.size.x);
  if(mudDepth[i]<far){
    far=mudDepth[i];
    base=unpack4x8unorm(mudColor[i]);
  }`)
export async function createWorldFireCompositor({device,wgsl,anchors,surface=false}){
  const module=device.createShaderModule({label:'Original RealFire High optics + Ridge depth',code:wgsl+'\n'+(surface?withSurface(passWgsl):passWgsl)})
  const info=await module.getCompilationInfo()
  const errors=info.messages.filter(m=>m.type==='error')
  if(errors.length)throw Error(errors.map(m=>m.message).join('\n'))
  const pipeline=await device.createRenderPipelineAsync({
    label:'Ridge + RealFire experimental world pass',layout:'auto',
    vertex:{module,entryPoint:'vertex'},
    fragment:{module,entryPoint:'pixel',targets:[{format:'rgba16float'}]}
  })
  const uniform=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  let target=null
  return {
    resize(w,h){
      target?.destroy()
      target=device.createTexture({label:'World fire HDR',format:'rgba16float',size:[w,h],
        usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    },
    encode({encoder,frame,color,depth,fields,surfaceFields}){
      if(!target)throw Error('World fire compositor needs canvas dimensions')
      const [a,b]=fields
      if(surface!==Boolean(surfaceFields))throw Error('Original Mud color and depth must be paired')
      if(!a||!b||anchors.length!==2)throw Error('Missing both original fire fields')
      device.queue.writeBuffer(uniform,0,new Float32Array([...anchors[0],a.time,...anchors[1],b.time]))
      const binding=device.createBindGroup({
        layout:pipeline.getBindGroupLayout(0),
        entries:[frame,uniform,color,depth,a.state,a.velocity,b.state,b.velocity,...(surface?[surfaceFields.color,surfaceFields.depth]:[])].map((r,binding)=>({
          binding,resource:binding===2||binding===3?r:{buffer:r}
        }))
      })
      const pass=encoder.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store'}]})
      pass.setPipeline(pipeline);pass.setBindGroup(0,binding);pass.draw(3);pass.end()
      return target.createView()
    },
    dispose(){target?.destroy();uniform.destroy()}
  }
}
