import {AnimationMixer,LoopOnce,Matrix4,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {flyerMatrix} from './first-person-gpu.mjs'
import {PILOT_GLIDE_EYE,pilotCollar} from './pilot-collar.mjs'
import code from './pilot-textured.wgsl?raw'

const stride=64
const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0))
// Take authored rest -> tuck or rest -> flare independently. Never scrub
// through the opposite pose just to reach flare. Tuck takes precedence.
export function pilotPoseTime(input={}){
  const tuck=clamp(input.wingTuck),net=tuck-(1-tuck)**2*clamp(input.wingFlare)
  return net>=0?net:3+net
}
const asset=new URL('./pilot-low.glb',import.meta.url)
export async function openTexturedPilot(gpu,signal){
  const {device,presentationFormat}=gpu
  const response=await fetch(asset,{signal})
  if(!response.ok)throw Error('Low-poly pilot asset '+response.status)
  const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),new URL('.',asset).href)
  const model=gltf.scene
  const closeImages=new Set(),sourceTextures=new Set(),resources=[]
  const release=()=>{
    for(const x of resources)x.destroy()
    for(const t of sourceTextures){const im=t.image;if(im?.close)closeImages.add(im);t.dispose()}
    for(const im of closeImages)im.close()
    const materials=new Set()
    model.traverse(n=>{if(n.isMesh){n.geometry.dispose();for(const m of [n.material].flat())materials.add(m)}})
    for(const material of materials)material.dispose()
  }
  let target=null,depthView=null,lastScene=null,depthBind=null,w=0,h=0
  try{
    signal?.throwIfAborted()
    const mesh=model.getObjectByName('PilotSuitBody')
    const clip=gltf.animations.find(a=>a.name==='PilotFlight')
    const eye=model.getObjectByName('PilotEye')
    if(!mesh?.isSkinnedMesh||!clip||!eye)throw Error('Low-poly pilot is missing the body skin, pose track or eye marker')
    const g=mesh.geometry
    const {position,normal,uv,skinIndex,skinWeight}=g.attributes
    if(!normal||!uv||!skinIndex||!skinWeight||Array.isArray(mesh.material))throw Error('Low-poly pilot has an unsupported body layout')
    const mixer=new AnimationMixer(model)
    const action=mixer.clipAction(clip).setLoop(LoopOnce,0)
    action.clampWhenFinished=true
    action.play()
    mixer.setTime(0)
    model.updateMatrixWorld(true)
    const eyeRest=eye.getWorldPosition(new Vector3()).toArray()
    const glideEye=[eyeRest[0],eyeRest[1]+PILOT_GLIDE_EYE.forward,eyeRest[2]]
    const wing=mesh.skeleton.bones.map(n=>/DEF-wing/i.test(n.name))
    const collar=pilotCollar(mesh)
    const extra=collar.caps.reduce((n,cap)=>n+cap.vertices.length,0)
    const vertices=new ArrayBuffer((position.count+extra)*stride),pv=new DataView(vertices)
    const elements=g.index?.array??Uint32Array.from({length:position.count},(_,i)=>i)
    const indices=new Uint32Array(elements.length+3*collar.caps.reduce((n,cap)=>n+cap.triangles.length,0))
    indices.set(elements)
    for(let i=0;i<position.count;i++){
      const at=i*stride,read=(a,k)=>k===0?a.getX(i):k===1?a.getY(i):k===2?a.getZ(i):a.getW(i)
      for(let j=0;j<3;j++){
        pv.setFloat32(at+j*4,read(position,j),true)
        pv.setFloat32(at+12+j*4,read(normal,j),true)
      }
      for(let j=0;j<2;j++)pv.setFloat32(at+24+j*4,read(uv,j),true)
      let cloth=0
      for(let j=0;j<4;j++){
        const index=read(skinIndex,j),weight=read(skinWeight,j)
        pv.setUint16(at+32+j*2,index,true)
        pv.setFloat32(at+40+j*4,weight,true)
        if(wing[index])cloth+=weight
      }
      pv.setFloat32(at+56,Math.max(0,(cloth-.48)/.52),true)
      pv.setFloat32(at+60,collar.mark[i],true)
    }
    const bytes=new Uint8Array(vertices)
    let vertex=position.count,atIndex=elements.length
    for(const cap of collar.caps){
      const first=vertex
      for(const src of cap.vertices){
        const at=vertex++*stride
        bytes.copyWithin(at,src*stride,(src+1)*stride)
        pv.setFloat32(at+12,0,true);pv.setFloat32(at+16,1,true);pv.setFloat32(at+20,0,true)
        pv.setFloat32(at+56,0,true);pv.setFloat32(at+60,2,true)
      }
      for(const tri of cap.triangles)for(const i of tri)indices[atIndex++]=first+i
    }
    const buffer=(size,usage)=>{const b=device.createBuffer({size,usage});resources.push(b);return b}
    const texture=(map,format,plain)=>{
      if(map)sourceTextures.add(map)
      const image=map?.image
      const width=image?.width??1,height=image?.height??1
      const tex=device.createTexture({size:[width,height],format,
        usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
      resources.push(tex)
      if(image)device.queue.copyExternalImageToTexture({source:image},{texture:tex},[width,height])
      else device.queue.writeTexture({texture:tex},new Uint8Array(plain),{bytesPerRow:4},[1,1])
      return tex.createView()
    }
    const mat=mesh.material
    const tex=[
      texture(mat.map,'rgba8unorm-srgb',[255,255,255,255]),
      texture(mat.normalMap,'rgba8unorm',[128,128,255,255]),
      texture(mat.roughnessMap??mat.metalnessMap,'rgba8unorm',[255,Math.round(mat.roughness*255),Math.round(mat.metalness*255),255]),
      device.createSampler({addressModeU:'clamp-to-edge',addressModeV:'clamp-to-edge',magFilter:'linear',minFilter:'linear'}),
    ]
    const uniforms=new Float32Array(44),joints=new Float32Array(16*mesh.skeleton.bones.length)
    const u=buffer(uniforms.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const j=buffer(joints.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
    const v=buffer(vertices.byteLength,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST)
    const idx=buffer(indices.byteLength,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST)
    device.queue.writeBuffer(v,0,vertices);device.queue.writeBuffer(idx,0,indices)
    const module=device.createShaderModule({label:'Cloudsurf textured pilot skinning',code})
    const err=(await module.getCompilationInfo()).messages.find(m=>m.type==='error')
    if(err)throw Error('Textured pilot WGSL '+err.lineNum+': '+err.message)
    const pipeline=await device.createRenderPipelineAsync({
      label:'Cloudsurf textured pilot',layout:'auto',
      vertex:{module,entryPoint:'vertex',buffers:[{arrayStride:stride,attributes:[
        {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'},
        {shaderLocation:2,offset:24,format:'float32x2'},{shaderLocation:3,offset:32,format:'uint16x4'},
        {shaderLocation:4,offset:40,format:'float32x4'},{shaderLocation:5,offset:56,format:'float32'},{shaderLocation:6,offset:60,format:'float32'}]}]},
      fragment:{module,entryPoint:'pixel',targets:[{format:presentationFormat}]},
      primitive:{topology:'triangle-list',cullMode:'none'},
      depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}})
    signal?.throwIfAborted()
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:j}},...tex.map((resource,i)=>({binding:i+2,resource}))]})
    const m=new Matrix4(),matrix=new Matrix4(),skin=new Matrix4()
    let lastTime=null
    return {asset:'textured low-poly',dispose(){target?.destroy();mixer.stopAllAction();release()},frame(pose,frame,state){
      const t=pilotPoseTime(state)
      if(t!==lastTime){
        lastTime=t
        action.paused=false;action.enabled=true
        mixer.setTime(t)
        model.updateMatrixWorld(true)
        mesh.skeleton.update()
        for(let k=0;k<mesh.skeleton.bones.length;k++){
          const joint=skin.fromArray(mesh.skeleton.boneMatrices,k*16)
          m.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse).multiply(joint).multiply(mesh.bindMatrix)
          m.toArray(joints,k*16)
        }
        device.queue.writeBuffer(j,0,joints)
      }
      uniforms.set(frame.subarray(0,16));uniforms.set(flyerMatrix(pose,state,state.airborne?glideEye:eyeRest,matrix,PILOT_GLIDE_EYE.up).elements,16)
      uniforms.set(pose.slice(0,3),32)
      uniforms[35]=state.airborne?clamp((state.gust??0)*.14+(state.airspeed??0)*.012):0
      uniforms[36]=Number.isFinite(state.seconds)?state.seconds:0
      device.queue.writeBuffer(u,0,uniforms)
      return ({encoder,display,sceneDepth})=>{
        if(display.width!==w||display.height!==h){
          w=display.width;h=display.height;target?.destroy()
          target=device.createTexture({label:'Textured pilot depth',size:[w,h],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT})
          depthView=target.createView()
        }
        if(lastScene!==sceneDepth){
          lastScene=sceneDepth
          depthBind=device.createBindGroup({layout:pipeline.getBindGroupLayout(1),entries:[{binding:0,resource:sceneDepth.createView()}]})
        }
        const pass=encoder.beginRenderPass({label:'First-person textured low-poly pilot',
          colorAttachments:[{view:display.createView(),loadOp:'load',storeOp:'store'}],
          depthStencilAttachment:{view:depthView,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}})
        pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setBindGroup(1,depthBind)
        pass.setVertexBuffer(0,v);pass.setIndexBuffer(idx,'uint32');pass.drawIndexed(indices.length);pass.end()
      }
    }}
  }catch(error){release();throw error}
}
