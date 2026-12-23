// From this directory, install the webgpu npm package for Dawn validation.
import { create, globals } from 'webgpu'
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const file = name => fs.readFileSync(new URL('../' + name, import.meta.url))
const adapter = await create(['backend=null']).requestAdapter()
const device = await adapter.requestDevice()
device.pushErrorScope('validation')
const upload = vm.runInNewContext(file('matter-ground.js') + '\nuploadMatterGround', {...globals})
assert.throws(() => upload(device, new Uint8Array(17)), /Expected 10 mips/)
const ground = upload(device, file('assets/soil'))
const depth = device.createTexture({size:[128,128],format:'depth24plus',usage:globals.GPUTextureUsage.TEXTURE_BINDING})
const module = device.createShaderModule({code:file('soil.wgsl')+`
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32(i & 1u)*4.-1.,f32(i >> 1u)*4.-1.,0.,1.);
}
@fragment fn fs(@builtin(position) frag:vec4f)->@location(0) vec4f {
  let p=frag.xy*.003;
  let s=matterGround(p,dpdx(p),dpdy(p),vec2f(.008),.4,1.);
  let light=groundVisibility(vec3f(p,.5),vec2f(.05,-.2),.009/270.);
  return vec4f(s.attr.rgb*s.attr.rgb*s.shape.w*light,1.);
}`})
const report = await module.getCompilationInfo()
assert.deepEqual(report.messages.filter(m => m.type === 'error').map(m => m.message), [])
const pipeline = await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},
  fragment:{module,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}})
device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
  {binding:2,resource:device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})},
  {binding:3,resource:depth.createView()},
  {binding:4,resource:device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})},
  {binding:27,resource:ground.createView({dimension:'2d-array'})}
]})
const error=await device.popErrorScope()
device.destroy()
assert.equal(error,null,error?.message)
console.log('Dawn validated mip upload, WGSL entry points and bind group.')
