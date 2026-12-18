import {HEAT,createHeatField} from './heat-field.mjs'
const rgb=a=>'vec3f('+a.slice(1).map(x=>Number(x).toFixed(3)).join(',')+')'
const palette='fn thermalPalette(value:f32)->vec3f{ var color='+rgb(HEAT.bands[0])+';'+
  HEAT.bands.slice(1).map((band,i)=>'color=mix(color,'+rgb(band)+',smoothstep('+HEAT.bands[i][0]+'.0,'+band[0]+'.0,value));').join('')+
  'return color;}'
export const heatPresent=`
struct ThermalVisual { low:vec4f, invSize:vec4f, enabled:f32, ready:f32 }
@group(1) @binding(5) var<uniform> thermalVisual:ThermalVisual;
@group(1) @binding(6) var heatVolume:texture_3d<f32>;
`+palette+`
fn displayThermals(color:vec3f,hit:vec4f,depth:f32)->vec3f{
  if thermalVisual.enabled<.5 {return color;}
  let mono=dot(color,vec3f(.2126,.7152,.0722));
  let muted=mix(color,vec3f(mono),.92);
  if thermalVisual.ready<.5 {return muted;}
  let ray=normalize(hit.xyz);
  // Post-weather MSAA depth includes the opaque land, foliage and sea.
  // Resolve uses the nearest sample so thin silhouettes don't get a halo.
  let distance=min(2650.,select(2650.,length(hit.xyz/max(hit.w,.000001))-.7,depth<.99999));
  let march=distance/19.;
  var optical=0.;
  var signal=0.;
  for(var i=0;i<19;i++){
    let d=(f32(i)+.5)*march;
    let p=frame.eye+ray*d;
    let uv=(p-thermalVisual.low.xyz)*thermalVisual.invSize.xyz;
    if(any(uv<=vec3f(0.))||any(uv>=vec3f(1.))){continue;}
    let edge=min(uv.x,min(uv.z,min(1.-uv.x,1.-uv.z)));
    let flow=textureSampleLevel(heatVolume,linearRepeat,clamp(uv,vec3f(.02),vec3f(.98)),0.).r*64.;
    let w=smoothstep(4.,40.,flow)*smoothstep(.012,.12,edge)*(1.-smoothstep(1850.,2650.,d));
    optical+=w*march*.0023;
    signal=max(signal,flow*sqrt(w));
  }
  return mix(muted,thermalPalette(signal),min(.63,1.-exp(-optical)));
}
`
export const moteShader=`
@group(1) @binding(0) var terrainDepth:texture_depth_multisampled_2d;
struct Mote {
 @builtin(position) position:vec4f,
 @location(0) local:vec2f,
 @location(1) color:vec4f,
}
`+palette+`
@vertex fn streakVertex(@builtin(vertex_index) i:u32,@location(0) point:vec4f,@location(1) draw:vec4f)->Mote{
  let uv=array<vec2f,6>(vec2f(-1.,0.),vec2f(1.,0.),vec2f(1.,1.),vec2f(-1.,0.),vec2f(1.,1.),vec2f(-1.,1.))[i];
  let p=point.xyz+vec3f(0.,(uv.y-.8)*draw.x,0.);
  var clip=frame.clip*vec4f(p,1.);
  clip.x+=uv.x*draw.y*2./frame.size.x*clip.w;
  let range=distance(frame.eye,p);
  let visible=smoothstep(8.,32.,range)*(1.-smoothstep(1450.,2450.,range));
  return Mote(clip,uv,vec4f(thermalPalette(point.w),draw.z*visible));
}
@fragment fn streakPixel(mote:Mote)->@location(0) vec4f{
  var depth=1.;
  for(var i=0;i<4;i++){depth=min(depth,textureLoad(terrainDepth,vec2i(mote.position.xy),i));}
  if(mote.position.z>=depth-.0000004){discard;}
  let edge=1.-smoothstep(.06,1.,abs(mote.local.x));
  let streak=smoothstep(.0,.72,mote.local.y)*(1.-smoothstep(.78,1.,mote.local.y));
  return vec4f(mote.color.rgb,mote.color.a*edge*streak*.87);
}`
export async function createHeatPresenter({device,format,shared,uniformLayout}){
  const usage=GPUBufferUsage,texUsage=GPUTextureUsage,field=createHeatField()
  const volume=device.createTexture({label:'Pilot vertical wind volume',size:[HEAT.width,HEAT.height,HEAT.depth],
    dimension:'3d',format:'r8unorm',usage:texUsage.TEXTURE_BINDING|texUsage.COPY_DST})
  const visual=device.createBuffer({label:'Thermal display state',size:48,usage:usage.UNIFORM|usage.COPY_DST})
  const points=device.createBuffer({label:'Actual lift navigation streaks',size:HEAT.particles*32,usage:usage.VERTEX|usage.COPY_DST})
  const depthLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:2,texture:{sampleType:'depth',multisampled:true}}]})
  const module=device.createShaderModule({label:'Thermal navigation streaks',code:shared+'\n'+moteShader})
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
  if(errors.length)throw Error('Thermal streak shader: '+errors.map(x=>x.message).join('\n'))
  const render=await device.createRenderPipelineAsync({label:'Thermal navigation streaks',
    layout:device.createPipelineLayout({bindGroupLayouts:[uniformLayout,depthLayout]}),
    vertex:{module,entryPoint:'streakVertex',buffers:[{arrayStride:32,stepMode:'instance',attributes:[
      {shaderLocation:0,offset:0,format:'float32x4'},{shaderLocation:1,offset:16,format:'float32x4'}]}]},
    fragment:{module,entryPoint:'streakPixel',targets:[{format,blend:{
      color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]}
  })
  let count=0,last=false,wasReady=false,depthBind=null,depthTexture=null
  const params=new Float32Array(12)
  return {
    visual,volume:volume.createView(),
    update(pose,time,wind){
      const state=field.update(pose,time,wind);count=state.count??0
      if(!state.active&&!last)return null
      params[8]=Number(state.active);params[9]=Number(Boolean(state.ready))
      if(state.box)params.set(state.box)
      if(state.staged){
        device.queue.writeTexture({texture:volume},state.staged,{bytesPerRow:HEAT.width,rowsPerImage:HEAT.height},[HEAT.width,HEAT.height,HEAT.depth])
      }
      if(state.active!==last||Boolean(state.ready)!==wasReady||state.staged)device.queue.writeBuffer(visual,0,params)
      if(count)device.queue.writeBuffer(points,0,state.data)
      last=state.active;wasReady=Boolean(state.ready)
      return state.active?{id:HEAT.id,ready:state.ready,particles:count,refilling:state.pending}:null
    },
    encode(encoder,display,depth,common){
      if(!count)return
      if(depth!==depthTexture){depthTexture=depth;depthBind=device.createBindGroup({layout:depthLayout,entries:[{binding:0,resource:depth.createView()}]})}
      const pass=encoder.beginRenderPass({label:'Thermal navigation after history',
        colorAttachments:[{view:display.createView(),loadOp:'load',storeOp:'store'}]})
      pass.setPipeline(render);pass.setBindGroup(0,common);pass.setBindGroup(1,depthBind)
      pass.setVertexBuffer(0,points);pass.draw(6,count);pass.end()
    },
    dispose(){volume.destroy();visual.destroy();points.destroy()}
  }
}
