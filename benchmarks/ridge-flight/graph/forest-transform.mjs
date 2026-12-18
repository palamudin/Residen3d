// No source edit, no new materials, geometry, shaders, draw calls or LOD. Port
// only original visibility/instance packet prep for the active Resident lane.
export function transformRidgeForest(content){
  content=content.replace(/\r\n/g,'\n')
  function one(from,to){
    if(content.split(from).length!==2)throw Error('Pinned Ridge forest anchor changed')
    content=content.replace(from,()=>to)
  }
  one('export async function forest(gpu, stands) {','export async function forest(gpu, stands, director=null) {')
  one('  return { draw, canopy: canopy.upload() }',`  const residency=director?.configure(batches.map(batch=>batch.placements))
  function drawResident(matrix){
    const selected=residency.prepare(matrix)
    return pass=>{
      pass.setPipeline(pipeline.program)
      for (let index=0;index<batches.length;index++) {
        const batch=batches[index], data=selected[index].floats
        const count=data.length/12
        if(!count)continue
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
  const pick=matrix=>residency&&gpu.residentActive()?drawResident(matrix):draw(matrix)
  return { draw: director?pick:draw, canopy: canopy.upload() }`)
  return content
}
