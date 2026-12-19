// No source edit, no new materials, geometry, shaders, draw calls or LOD. Port
// only original visibility/instance packet prep for the active Residen3d lane.
export function transformRidgeForest(content){
  content=content.replace(/\r\n/g,'\n')
  function one(from,to){
    if(content.split(from).length!==2)throw Error('Pinned Ridge forest anchor changed')
    content=content.replace(from,()=>to)
  }
  one('export async function forest(gpu, stands) {','export async function forest(gpu, stands, director=null) {')
  one('  function draw(matrix) {','  function draw(matrix, receipt=null) {')
  one('      pass.setPipeline(pipeline.program)\n      for (const batch of batches) {',
    '      pass.setPipeline(pipeline.program)\n      if(receipt)receipt.foliage={crowns:0,batches:0,draws:0}\n      for (const batch of batches) {')
  one('        if (!visible.length) continue','        if (!visible.length) continue\n        if(receipt){receipt.foliage.crowns+=visible.length;receipt.foliage.batches++;receipt.foliage.draws+=batch.parts.length}')
  one('  return { draw, canopy: canopy.upload() }',`  const residency=director?.configure(batches.map(batch=>batch.placements))
  function drawResident(matrix,receipt=null){
    const selected=residency.prepare(matrix)
    return pass=>{
      pass.setPipeline(pipeline.program)
      if(receipt)receipt.foliage={crowns:0,batches:0,draws:0}
      for (let index=0;index<batches.length;index++) {
        const batch=batches[index], data=selected[index].floats
        const count=data.length/12
        if(!count)continue
        if(receipt){receipt.foliage.crowns+=count;receipt.foliage.batches++;receipt.foliage.draws+=batch.parts.length}
        // Same author transfer per pass, same draw and branch/leaf order. Only
        // the existing CPU selection and temporary packet construction move.
        gpu.device.queue.writeBuffer(batch.instances,0,data)
        pass.setVertexBuffer(1,batch.instances)
        for(const part of batch.parts){
          pass.setBindGroup(1,part.material)
          part.draw(pass,count)
        }
      }
    }
  }
  const pick=(matrix,receipt)=>residency&&gpu.residentActive()?drawResident(matrix,receipt):draw(matrix,receipt)
  return { draw: director?pick:draw, canopy: canopy.upload() }`)
  return content
}
