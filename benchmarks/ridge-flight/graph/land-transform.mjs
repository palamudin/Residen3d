// Do not modify the pinned author reader or assembler; only inject two
// optional rendering callbacks after its original CPU/GPU resource upload.
export function transformRidgeLand(source){
  source=source.replace(/\r\n/g,'\n')
  const one=(old,next)=>{
    if(source.split(old).length!==2)throw Error('Pinned Ridge land code changed: '+old.slice(0,60))
    source=source.replace(old,()=>next)
  }
  one("async function terrain() {\n  const response = await fetch('./coast/coast.glb.bin')",
    "async function terrain(stage=null) {\n  const response = await (stage?.fetchAsset??fetch)('./coast/coast.glb.bin',{signal:stage?.signal})")
  one("    terrain()\n", "    terrain(stage)\n")
  one('export async function buildLand(gpu) {','export async function buildLand(gpu,stage=null) {')
  one("gpu.pipeline('land', shader, [['vertex', 3, 3, 3], ['instance', 4, 4]], textures.length)",
    "gpu.pipeline(stage?'ridge-land':'land', stage?.shader??shader, [['vertex', 3, 3, 3], ['instance', 4, 4]], stage?(stage.stoneContact?4:3):textures.length)")
  one("Promise.all(textures.map(name => gpu.texture(name+'.webp')))","stage?stage.materials:Promise.all(textures.map(name => gpu.texture(name+'.webp')))")
  one('  const material = pipeline.bind(maps)','  let material = stage?null:pipeline.bind(maps)')
  one('const commands = []','const commands = []\n  let triangles=0')
  one('    if (kind < 2 || kind === 6) headland.trace(geo)','    if (!stage&&(kind < 2 || kind === 6)) headland.trace(geo)')
  one('    if (kind <= 2) harbour.trace(geo)','    if (!stage&&kind <= 2) harbour.trace(geo)')
  one('  const headland = shoreline(gpu.device,-400,-80,3)','  const headland = stage?null:shoreline(gpu.device,-400,-80,3)')
  one('  const harbour = shoreline(gpu.device,-2048,-1024,1)','  const harbour = stage?null:shoreline(gpu.device,-2048,-1024,1)')
  one(`    commands.push(pass => {
      pass.setVertexBuffer(0, vertices)
      pass.setVertexBuffer(1, placement)
      if (indices) {
        pass.setIndexBuffer(indices, geo.index.array instanceof Uint16Array ? 'uint16' : 'uint32')
        pass.drawIndexed(geo.index.count, instances.length/8)
      } else pass.draw(position.count, instances.length/8)
    })`,`    const vertexCount=geo.index?.count??position.count,instanceCount=instances.length/8
    const packed=stage?.prepareBatch?.(geo,kind,instances)
    const scratch=[]
    triangles+=vertexCount/3*instanceCount
    commands.push((pass,planes)=>{
      const runs=packed&&planes?stage.instanceRuns(packed,planes,scratch):null
      if(runs&&!runs.length)return 0
      if(runs&&planes.detail&&packed.drawDetail)return packed.drawDetail(pass,planes.detail,runs,placement,vertices,indices,
        geo.index?.array instanceof Uint16Array?'uint16':'uint32',vertexCount)
      pass.setVertexBuffer(0,vertices)
      pass.setVertexBuffer(1,placement)
      if(indices)pass.setIndexBuffer(indices,geo.index.array instanceof Uint16Array?'uint16':'uint32')
      if(!runs){
        if(indices)pass.drawIndexed(vertexCount,instanceCount)
        else pass.draw(vertexCount,instanceCount)
        return vertexCount/3*instanceCount
      }
      let submitted=0
      for(let p=0;p<runs.length;p+=2){
        const first=runs[p],count=runs[p+1]
        if(indices)pass.drawIndexed(vertexCount,count,0,0,first)
        else pass.draw(vertexCount,count,0,first)
        submitted+=count
      }
      return vertexCount/3*submitted
    })`)
  one('heights, stands, shore: [headland.upload(),harbour.upload()], cameras: gltf.cameras,',
    "heights, stands, shore: stage?null:[headland.upload(),harbour.upload()], cameras:gltf.cameras, triangles, batches:commands.length,\n"+
    "    bindCloud(view){if(!stage||material)throw Error('Unexpected Ridge cloud binding');material=pipeline.bind(stage.stoneContact?[...maps,view,stage.stoneContact]:[...maps,view])},\n"+
    "    geometry(pass,planes){let n=0;for(const command of commands)n+=command(pass,planes);return n},")
  one('    draw(pass) {','    draw(pass,planes) {')
  one('      for (const command of commands) command(pass)','      let n=0;for(const command of commands)n+=command(pass,planes);return n')
  one('      pass.setPipeline(pipeline.program)','      if(!material)throw Error(\'Authored Ridge material arrays are not ready\')\n      pass.setPipeline(pipeline.program)')
  return source
}
