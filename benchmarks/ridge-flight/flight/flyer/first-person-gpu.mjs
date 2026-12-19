import {Matrix4,Quaternion,Vector3} from 'three'
import code from './first-person.wgsl?raw'
import {createCloudsurfFlyer,updateCloudsurfFlyer} from './flyer.mjs'

const STRIDE=17,FLOAT_BYTES=4
const flutter=/^(ArmMembrane_[LR]|Tail(Centre|Left|Right))$/
function interiorPart(mesh){
  if(!mesh.isMesh||Array.isArray(mesh.material))return false
  for(let node=mesh;node;node=node.parent)if(node.name==='Helmet')return false
  return true
}
// Map materials to a stable textile frequency in the authored mesh space.
function textureKind(name){
  if(/ripstop|cloth|membrane|lining/i.test(name))return 1
  if(/shell|reinforce|weave|nylon|fabric/i.test(name))return 2
  if(/harness|web|strap|tape|binding/i.test(name))return 3
  return 0
}
export function packFlyer(root){
  const parts=[]
  root.traverse(mesh=>{if(interiorPart(mesh))parts.push(mesh)})
  parts.sort((a,b)=>Number(flutter.test(b.name))-Number(flutter.test(a.name)))
  const n=parts.reduce((s,m)=>s+m.geometry.attributes.position.count,0)
  const j=parts.reduce((s,m)=>s+(m.geometry.index?.count??m.geometry.attributes.position.count),0)
  const meshData=new Float32Array(n*STRIDE),indices=new Uint32Array(j)
  let first=0,at=0,cloth=0
  const records=parts.map((mesh,id)=>{
    const g=mesh.geometry,count=g.attributes.position.count,base=first,start=base*STRIDE
    for(let k=0;k<(g.index?.count??count);k++)indices[at++]=first+(g.index?.getX(k)??k)
    first+=count
    const {color,roughness,metalness,emissiveIntensity=0,emissive}=mesh.material
    const kind=textureKind(mesh.material.name),tint=g.attributes.color,rest=g.attributes.position
    for(let i=0,o=start;i<count;i++,o+=STRIDE){
      meshData.set([color.r*(tint?.getX(i)??1),color.g*(tint?.getY(i)??1),color.b*(tint?.getZ(i)??1),
        roughness,metalness,emissive&&emissive.getHex()!==0?emissiveIntensity:0,id,rest.getX(i),rest.getY(i),rest.getZ(i),kind],o+6)
    }
    const dynamic=flutter.test(mesh.name)
    if(dynamic)cloth+=count
    return {mesh,start,count,dynamic}
  })
  function positions(r){
    const {mesh,start,count}=r,{position:p,normal}=mesh.geometry.attributes
    for(let i=0,o=start;i<count;i++,o+=STRIDE){
      meshData[o]=p.getX(i);meshData[o+1]=p.getY(i);meshData[o+2]=p.getZ(i)
      meshData[o+3]=normal.getX(i);meshData[o+4]=normal.getY(i);meshData[o+5]=normal.getZ(i)
    }
  }
  for(const r of records)positions(r)
  return {records,meshData,indices,updateCloth(){for(const r of records)if(r.dynamic)positions(r)
    return meshData.subarray(0,cloth*STRIDE)}}
}
export function flyerMatrix(pose,state,eye,out=new Matrix4(),airNeckClearance=.275,mounted=false){
  const q=new Quaternion().fromArray(state.orientation)
  // In flight the pilot holds their head clear of the shoulder seam.
  // Give the wing a natural below-eye position rather than hiding it above
  // the gaze when the player turns their head down and back.
  const headClearance=state.airborne?new Vector3(0,-airNeckClearance,0).applyQuaternion(q):new Vector3()
  if(state.airborne)q.multiply(new Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2))
  const origin=mounted&&state.modelOrigin?new Vector3(...state.modelOrigin):
    new Vector3(...eye).applyQuaternion(q).negate().add(new Vector3(...(state.referenceEye??pose.slice(0,3)))).add(headClearance)
  return out.compose(origin,q,new Vector3(1,1,1))
}
export async function createFlyerStage(gpu,signal){
  // Only interactive browser flight loads the asset. Node command fixtures,
  // and timed runs (which never prepare a flyer), retain the procedural path.
  if(typeof document!=='undefined'&&!new URLSearchParams(location.search).has('proceduralpilot')){
    try{return await (await import('./pilot-textured.mjs')).openTexturedPilot(gpu,signal)}
    catch(error){
      signal?.throwIfAborted()
      console.warn('Textured Cloudsurf pilot unavailable; using Flyer03.',error)
    }
  }
  const {device,presentationFormat}=gpu
  const root=createCloudsurfFlyer(),packed=packFlyer(root)
  const buffers=[]
  const buffer=(size,usage)=>{const b=device.createBuffer({size,usage});buffers.push(b);return b}
  let target=null,targetView=null,scene=null,sceneGroup=null,w=0,h=0
  const dispose=()=>{target?.destroy();for(const b of buffers)b.destroy()
    const materials=new Set()
    root.traverse(node=>{if(node.isMesh){node.geometry.dispose();materials.add(node.material)}})
    for(const mat of materials)mat.dispose()
  }
  try{
    const module=device.createShaderModule({label:'Cloudsurf near-body shader',code})
    const error=(await module.getCompilationInfo()).messages.find(m=>m.type==='error')
    if(error)throw Error('Flyer shader line '+error.lineNum+': '+error.message)
    const pipeline=await device.createRenderPipelineAsync({
      label:'Cloudsurf first-person flyer',layout:'auto',
      vertex:{module,entryPoint:'vertex',buffers:[{arrayStride:STRIDE*FLOAT_BYTES,attributes:[
        {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'},
        {shaderLocation:2,offset:24,format:'float32x3'},{shaderLocation:3,offset:36,format:'float32x4'},
        {shaderLocation:4,offset:52,format:'float32x4'}]}]},
      fragment:{module,entryPoint:'pixel',targets:[{format:presentationFormat}]},
      primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}})
    signal?.throwIfAborted()
    const uniforms=new Float32Array(36),matrices=new Float32Array(16*packed.records.length),matrix=new Matrix4()
    const u=buffer(uniforms.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const m=buffer(matrices.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
    const v=buffer(packed.meshData.byteLength,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST)
    const i=buffer(packed.indices.byteLength,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST)
    device.queue.writeBuffer(v,0,packed.meshData);device.queue.writeBuffer(i,0,packed.indices)
    const models=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:m}}]})
    return {dispose,frame(pose,frame,state){
      updateCloudsurfFlyer(root,state);root.updateMatrixWorld(true)
      packed.records.forEach(({mesh},i)=>matrices.set(mesh.matrixWorld.elements,16*i))
      uniforms.set(frame.subarray(0,16));uniforms.set(flyerMatrix(pose,state,root.userData.eye,matrix).elements,16)
      uniforms.set(pose.slice(0,3),32);uniforms[35]=Number(state.boosting)
      device.queue.writeBuffer(u,0,uniforms);device.queue.writeBuffer(m,0,matrices)
      const cloth=packed.updateCloth()
      if(cloth.length)device.queue.writeBuffer(v,0,cloth)
      return ({encoder,display,sceneDepth})=>{
        if(display.width!==w||display.height!==h){
          w=display.width;h=display.height;target?.destroy()
          target=device.createTexture({label:'Near flyer depth',size:[w,h],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT})
          targetView=target.createView()
        }
        if(scene!==sceneDepth){scene=sceneDepth;sceneGroup=device.createBindGroup({layout:pipeline.getBindGroupLayout(1),entries:[{binding:0,resource:scene.createView()}]})}
        const pass=encoder.beginRenderPass({label:'First-person flyer and cloth',
          colorAttachments:[{view:display.createView(),loadOp:'load',storeOp:'store'}],
          depthStencilAttachment:{view:targetView,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}})
        pass.setPipeline(pipeline);pass.setBindGroup(0,models);pass.setBindGroup(1,sceneGroup)
        pass.setVertexBuffer(0,v);pass.setIndexBuffer(i,'uint32');pass.drawIndexed(packed.indices.length);pass.end()
      }
    }}
  }catch(error){dispose();throw error}
}
