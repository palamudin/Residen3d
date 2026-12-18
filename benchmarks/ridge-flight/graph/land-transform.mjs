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
    "gpu.pipeline(stage?'ridge-land':'land', stage?.shader??shader, [['vertex', 3, 3, 3], ['instance', 4, 4]], stage?3:textures.length)")
  one("Promise.all(textures.map(name => gpu.texture(name+'.webp')))","stage?stage.materials:Promise.all(textures.map(name => gpu.texture(name+'.webp')))")
  one('  const material = pipeline.bind(maps)','  let material = stage?null:pipeline.bind(maps)')
  one('const commands = []','const commands = []\n  let triangles=0')
  one('    if (kind < 2 || kind === 6) headland.trace(geo)','    if (!stage&&(kind < 2 || kind === 6)) headland.trace(geo)')
  one('    if (kind <= 2) harbour.trace(geo)','    if (!stage&&kind <= 2) harbour.trace(geo)')
  one('  const headland = shoreline(gpu.device,-400,-80,3)','  const headland = stage?null:shoreline(gpu.device,-400,-80,3)')
  one('  const harbour = shoreline(gpu.device,-2048,-1024,1)','  const harbour = stage?null:shoreline(gpu.device,-2048,-1024,1)')
  one('    commands.push(pass => {','    triangles+=(geo.index?.count??position.count)/3*(instances.length/8)\n    commands.push(pass => {')
  one('heights, stands, shore: [headland.upload(),harbour.upload()], cameras: gltf.cameras,',
    "heights, stands, shore: stage?null:[headland.upload(),harbour.upload()], cameras:gltf.cameras, triangles, batches:commands.length,\n"+
    "    bindCloud(view){if(!stage||material)throw Error('Unexpected Ridge cloud binding');material=pipeline.bind([...maps,view])},\n"+
    "    geometry(pass){for(const command of commands)command(pass)},")
  one('      pass.setPipeline(pipeline.program)','      if(!material)throw Error(\'Authored Ridge material arrays are not ready\')\n      pass.setPipeline(pipeline.program)')
  return source
}
