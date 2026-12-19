import {REVISION,WebGPURenderer,Scene,PerspectiveCamera,Mesh,NodeMaterial,BufferGeometry,BufferAttribute,
  InterleavedBuffer,InstancedInterleavedBuffer,InstancedBufferGeometry,InterleavedBufferAttribute,RenderTarget,DepthTexture,DoubleSide,
  NoBlending,NoToneMapping,HalfFloatType,UnsignedByteType,LinearSRGBColorSpace} from 'three/webgpu'

import {RenderObjectRefreshType} from 'three/src/constants.js'
import {mrt} from 'three/tsl'

const attributes=['position','surfaceNormal','materialWeights','ecologyWeights']
const profile=Object.freeze({engine:'three/WebGPURenderer',revision:'187',seam:'expanded opaque raster',
  samples:4,color:'rgba16float',ambient:'rgba8unorm',depth:'depth24plus'})
const slot=Object.freeze({groupNode:Object.freeze({shared:false}),clone(){return this}})

// The pinned Three renderer owns scene traversal/sorting, RenderObjects,
// geometry upload, pipeline cache, MRT attachments and GPU draw emission.
// Only the exact WGSL and already-shared external bind groups are injected;
// a TSL material reimplementation would not preserve the same native work.
export async function createTerrainLane({device,canvas,width=1920,height=1080,shader,groups,attachments=null}={}){
  if(REVISION!==profile.revision)throw Error('Exact shader adapter requires Three r'+profile.revision)
  if(!device||typeof shader!=='string'||groups?.length!==2||!groups.every(g=>g.layout&&g.group))
    throw Error('Pass the exact shared WGSL and two existing resource groups')
  const renderer=new WebGPURenderer({
    canvas,device,alpha:true,depth:true,stencil:false,antialias:true,samples:4,trackTimestamp:false})
  await renderer.init()
  const backend=renderer.backend
  if(!renderer.isWebGPURenderer||!backend.isWebGPUBackend||backend.device!==device||backend.compatibilityMode)
    throw Error('Exact native terrain comparison needs a core WebGPU backend on the same device')
  renderer.setPixelRatio(1)
  renderer.setSize(width,height,false)
  renderer.toneMapping=NoToneMapping
  renderer.outputColorSpace=LinearSRGBColorSpace
  renderer.shadowMap.enabled=false
  renderer.lighting.enabled=false
  renderer.setClearColor(0,0)
  renderer.sortObjects=false
  const target=new RenderTarget(width,height,{count:2,type:HalfFloatType,depthBuffer:true,
    depthTexture:new DepthTexture(width,height),stencilBuffer:false,samples:4,
    resolveColorBuffer:false,resolveDepthBuffer:false,storeMultisampledColorBuffer:true,storeMultisampledDepthBuffer:true})
  target.resolveColorBuffer=false
  target.resolveDepthBuffer=false
  target.storeMultisampledColorBuffer=true
  target.storeMultisampledDepthBuffer=true
  target.textures[0].name='Terrain HDR'
  target.textures[1].name='Ambient fraction'
  target.textures[1].type=UnsignedByteType
  renderer.setMRT(mrt({}).setClearColor(target.textures[0].name,0,0).setClearColor(target.textures[1].name,0,0))
  // Integer depth selects the same native depth24plus attachment as Residen3d.
  if(attachments){
    const keys=[target.textures[0],target.textures[1],target.depthTexture]
    const external=[attachments.color,attachments.ambient,attachments.depth]
    if(external.some((t,i)=>!t||t.width!==width||t.height!==height||t.sampleCount!==4||
      t.format!==[profile.color,profile.ambient,profile.depth][i]||!(t.usage&GPUTextureUsage.TEXTURE_BINDING)))
      throw Error('Invalid or mismatched native MSAA attachments')
    const existing=new Map(keys.map((key,i)=>[key,external[i]]))
    const utils=backend.textureUtils,create=utils.createTexture.bind(utils)
    utils.createTexture=(texture,options)=>{
      const physical=existing.get(texture)
      if(!physical)return create(texture,options)
      const state=backend.get(texture)
      // A non-XR alias: do not mark as XR externalTexture, which would
      // allocate a second MSAA surface. The texture lifetime stays external.
      state.texture=physical;state.format=physical.format;state.initialized=true
    }
    const destroy=utils.destroyTexture.bind(utils)
    utils.destroyTexture=texture=>{
      if(existing.has(texture))backend.delete(texture)
      else destroy(texture)
    }
  }
  const scene=new Scene(),camera=new PerspectiveCamera(53.13010419938223,width/height,.8,34000)
  const materialSpecs=new Map(),knownShaders=new Set(),importedGroups=new Map()
  const materialCache=new WeakMap(),cells=new Map(),sharedIndices=new Map(),externals=new WeakMap()
  const ids=new WeakMap()
  let nextId=0
  function id(value){if(!ids.has(value))ids.set(value,++nextId);return ids.get(value)}
  function makeMaterial(pipeline,group){
    let byGroup=materialCache.get(pipeline)
    if(!byGroup){byGroup=new WeakMap();materialCache.set(pipeline,byGroup)}
    if(byGroup.has(group))return byGroup.get(group)
    const material=new NodeMaterial()
    material.setValues({side:DoubleSide,blending:NoBlending,depthTest:true,depthWrite:true})
    material.name='Residen3d opaque '+pipeline.name
    material.forceSinglePass=true
    material.toneMapped=false
    // Different bind-group resources cannot share NodeBuilderState. Native
    // Three still caches the actual programs using the shader bytes.
    material.customProgramCacheKey=()=> 'resident-exact-'+id(pipeline)+'-'+id(group)
    const slots=[groups[0],group].map((g,i)=>{
      const name='resident/exact/'+i+'/'+id(g)
      importedGroups.set(name,g)
      return {name,bindings:[slot]}
    })
    const names=pipeline.attributes.flatMap(([step,...sizes],i)=>sizes.map((_,j)=>
      step==='vertex'&&i===0&&j===0?'position':`stream${i}_${j}`))
    materialSpecs.set(material,{...pipeline,names,slots})
    knownShaders.add(pipeline.source);byGroup.set(group,material)
    return material
  }
  renderer.debug.onNodeBuilderCreated=(builder,object)=>{
    const spec=materialSpecs.get(object.material)
    if(!spec)return
    const setup=()=>{
      builder.vertexShader=spec.source;builder.fragmentShader=spec.source
      builder.objectSpecific=false
      const seen=new WeakSet()
      builder.observer={needsRefresh(renderObject){
        if(seen.has(renderObject))return RenderObjectRefreshType.NONE
        seen.add(renderObject);return RenderObjectRefreshType.FULL
      }}
      return builder
    }
    builder.build=setup
    builder.buildAsync=async()=>setup()
    builder.getAttributesArray=()=>spec.names.map(name=>({name,node:null}))
    builder.getBindings=()=>spec.slots
  }
  const originalProgram=backend.createProgram.bind(backend)
  backend.createProgram=program=>{
    originalProgram(program)
    if(knownShaders.has(program.code))backend.get(program).module.entryPoint=program.stage==='vertex'?'vertex':'pixel'
  }
  const originalBinding=backend.createBindings.bind(backend)
  const originalDestroy=backend.destroyBindings?.bind(backend)
  const originalUpdate=backend.updateBindings?.bind(backend)
  function importGroup(bindGroup){
    const external=importedGroups.get(bindGroup.name)
    if(!external)return false
    const data=backend.get(bindGroup)
    data.layout={layoutGPU:external.layout}
    data.group=external.group
    return true
  }
  backend.createBindings=(group,...rest)=>{if(!importGroup(group))originalBinding(group,...rest)}
  if(originalUpdate)backend.updateBindings=(group,...rest)=>{if(!importGroup(group))originalUpdate(group,...rest)}
  if(originalDestroy)backend.destroyBindings=(group,...rest)=>{
    if(importedGroups.has(group.name))backend.delete(group)
    else originalDestroy(group,...rest)
  }
  const nativeTopology=backend.utils.getPrimitiveTopology.bind(backend.utils)
  backend.utils.getPrimitiveTopology=(object,material)=>materialSpecs.get(material)?.topology??nativeTopology(object,material)
  const attrUtils=backend.attributeUtils
  const nativeCreate=attrUtils.createAttribute.bind(attrUtils)
  const nativeUpdate=attrUtils.updateAttribute.bind(attrUtils)
  const nativeDestroy=attrUtils.destroyAttribute.bind(attrUtils)
  attrUtils.createAttribute=(attr,usage)=>{
    const a=backend.getBufferAttribute(attr),buffer=externals.get(a)
    if(buffer){
      if(!(buffer.usage&(usage&(GPUBufferUsage.VERTEX|GPUBufferUsage.INDEX))))throw Error('Incorrect native geometry buffer usage')
      backend.get(a).buffer=buffer
    }else nativeCreate(attr,usage)
  }
  attrUtils.updateAttribute=attr=>{
    if(!externals.has(backend.getBufferAttribute(attr)))nativeUpdate(attr)
  }
  attrUtils.destroyAttribute=attr=>{
    const a=backend.getBufferAttribute(attr)
    if(externals.has(a))backend.delete(a)
    else nativeDestroy(attr)
  }
  const land={name:'terrain',topology:'triangle-list',source:shader,attributes:[['vertex',3,3,3,3]]}
  function describe(raw){
    if(raw.pipeline)return raw
    return {pipeline:land,material:groups[1],streams:[{data:raw.float,records:raw.float.length/12}],
      index:{data:raw.index,kind:'uint16'},count:raw.index.length,instances:1,first:0}
  }
  function makeGeometry(d,spec){
    const instanced=d.pipeline.attributes.some(row=>row[0]==='instance')
    const geometry=instanced?new InstancedBufferGeometry():new BufferGeometry()
    if(instanced)geometry.instanceCount=d.instances
    let attr=0
    for(const [i,[mode,...sizes]] of d.pipeline.attributes.entries()){
      const source=d.streams[i],stride=sizes.reduce((n,v)=>n+v,0)
      if(!source||(!source.data&&!source.buffer)||!Number.isInteger(source.records)||source.records<1)
        throw Error('Incorrect opaque stream metadata')
      const sourceArray=source.data??new Float32Array(0)
      const group=mode==='instance'?new InstancedInterleavedBuffer(sourceArray,stride):new InterleavedBuffer(sourceArray,stride)
      group.count=source.records
      if(source.buffer)externals.set(group,source.buffer)
      let offset=0
      for(const size of sizes){
        geometry.setAttribute(spec.names[attr++],new InterleavedBufferAttribute(group,size,offset,false))
        offset+=size
      }
    }
    if(d.index){
      const source=d.index,key=source.data??source.buffer
      if(!sharedIndices.has(key)){
        const a=new BufferAttribute(source.data??(source.kind==='uint32'?new Uint32Array(0):new Uint16Array(0)),1)
        if(source.buffer){a.count=source.size/(source.kind==='uint32'?4:2);externals.set(a,source.buffer)}
        sharedIndices.set(key,a)
      }
      geometry.setIndex(sharedIndices.get(key))
    }
    geometry.setDrawRange(d.first,d.count)
    return geometry
  }
  const dependencies=new Map()
  function packetKey(raw){
    if(!raw.pipeline)return raw
    const streams=raw.streams.map(x=>id(x.buffer??x.data))
    return [id(raw.pipeline),id(raw.material),...streams,raw.index?id(raw.index.buffer??raw.index.data):'',raw.count,raw.instances,raw.first].join('/')
  }
  function pages(packets){
    scene.clear()
    const order=[]
    const live=new Set()
    for(const packet of packets){
      const key=packetKey(packet)
      live.add(key)
      if(!cells.has(key)){
        const d=describe(packet),material=makeMaterial(d.pipeline,d.material)
        const geometry=makeGeometry(d,materialSpecs.get(material))
        const object=new Mesh(geometry,material)
        object.frustumCulled=false
        object.matrixAutoUpdate=false
        cells.set(key,object)
        dependencies.set(key,[...d.streams.map(v=>v.buffer),d.index?.buffer])
      }
      order.push(cells.get(key))
    }
    if(new Set(order).size!==order.length)throw Error('Duplicate render object in exact Three packet list')
    if(attachments)for(const [key,object] of cells)if(!live.has(key)){
      // Dispose cold CPU wrappers only; shared GPU data remains in the
      // authoritative scene or has been retired by its own pager.
      disposeMesh(key)
    }
    if(attachments){
      const indexKeys=new Set(packets.filter(p=>p.index).map(p=>p.index.buffer??p.index.data))
      for(const [key,attribute] of sharedIndices)if(!indexKeys.has(key)){
        renderer._attributes.delete(attribute)
        sharedIndices.delete(key)
      }
    }
    scene.add(...order)
  }
  function disposeMesh(key){
    const object=cells.get(key)
    if(!object)return
    scene.remove(object)
    object.geometry.setIndex(null)
    object.geometry.dispose()
    cells.delete(key);dependencies.delete(key)
  }
  function evict(packet){disposeMesh(packetKey(packet))}
  function evictBuffer(buffer){
    for(const [key,list] of dependencies)if(list.includes(buffer))disposeMesh(key)
    const index=sharedIndices.get(buffer)
    if(index){renderer._attributes.delete(index);sharedIndices.delete(buffer)}
  }
  function outputs(){
    const msaa=t=>backend.get(t).msaaTexture??backend.get(t).texture
    const resources=[...target.textures.map(msaa),msaa(target.depthTexture)]
    for(const [i,t] of resources.entries()){
      if(!t||t.sampleCount!==4||!(t.usage&GPUTextureUsage.TEXTURE_BINDING)||t.format!==[profile.color,profile.ambient,profile.depth][i])
        throw Error('Three did not preserve exact opaque attachments')
    }
    return {color:resources[0],ambient:resources[1],depth:resources[2]}
  }
  return {profile,evict,evictBuffer,
    frame(packets){pages(packets);renderer.setRenderTarget(target);renderer.render(scene,camera);return outputs()},
    dispose(){for(const key of cells.keys())disposeMesh(key)
      for(const attribute of sharedIndices.values())renderer._attributes.delete(attribute)
      sharedIndices.clear();for(const material of materialSpecs.keys())material.dispose()
      materialSpecs.clear();target.dispose();renderer.dispose()
    }
  }
}
