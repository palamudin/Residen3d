import {SHADOW,sunFrames} from './sun-frame.mjs'
import source from './sun-sample.wgsl?raw'

export const worldSunOptions=Object.freeze({source,resolution:SHADOW.resolution,layers:2})
export async function createSceneSun(gpu,heightAt,watershed=false,ridgeCaster=null){
  const {device,worldSun}=gpu
  const terra=ridgeCaster?null:await gpu.depthPipeline('terrain sun caster',
    '@vertex fn vertex(@location(0) p:vec3f)->@builtin(position) vec4f{return frame.clip*vec4f(p,1.);}',
    [['vertex',3,3,3,3,...(watershed?[4]:[])]],0)
  return {
    prepare(pose,uniforms){return sunFrames(pose,uniforms,heightAt)},
    draw(packet,cells,crowns,blades){
      device.queue.writeBuffer(worldSun.config,0,packet.config)
      const encoder=device.createCommandEncoder()
      const submitted=[]
      for(const [i,{frame,light}] of packet.frames.entries()){
        device.queue.writeBuffer(worldSun.frames[i],0,frame)
        const pass=encoder.beginRenderPass({label:'World sun depth '+i,colorAttachments:[],
          depthStencilAttachment:{view:worldSun.view[i],depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
        pass.setBindGroup(0,worldSun.caster[i])
        let triangles=null
        if(ridgeCaster)triangles=ridgeCaster(pass,i,light)
        else{
          pass.setPipeline(terra.program);pass.setBindGroup(1,terra.bindingen)
          for(const p of cells[i]){
            pass.setVertexBuffer(0,p.vertices);pass.setIndexBuffer(p.inds,'uint16');pass.drawIndexed(p.count)
          }
        }
        const trees=crowns?.depthDraw(pass,i)??0
        let grass=0
        if(i===0&&blades?.stats.active){
          pass.setBindGroup(0,worldSun.grassCaster)
          grass=blades.depthDraw(pass)
        }
        pass.end();submitted.push({cells:ridgeCaster?null:cells[i].length,ridgeGeometry:Boolean(ridgeCaster),...(Number.isFinite(triangles)?{terrainTriangles:triangles}:null),treeDraws:trees,grassDraws:grass})
      }
      // Grass geometry fades using the same point as the colour pass. Use
      // frame.rays' spare first row for the actual pilot eye in depth-only.
      const field=packet.frames[0].frame.slice()
      field.set(packet.camera,16)
      device.queue.writeBuffer(worldSun.grassFrame,0,field)
      device.queue.submit([encoder.finish()])
      return {profile:SHADOW.label,distance:SHADOW.radii,submitted}
    }
  }
}
