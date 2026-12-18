import {createTerrainLane} from './terrain-lane.mjs'
import {opaquePackets} from './packets.mjs'

// Native expanded terrain/vegetation uploads and render-only shaders are
// shared. Three produces the actual opaque MRT draw commands into those
// existing four-sample attachments. Other passes remain byte-identical.
export async function createCoastOpaque({canvas,info,terrain,material}){
  const program=info.program(terrain),group=info.group(material)
  if(!program||!group||!info.common)throw Error('Missing shared native scene descriptors')
  const lane=await createTerrainLane({device:info.device,canvas,width:canvas.width,height:canvas.height,
    shader:program.source,groups:[info.common,group],attachments:info.targets})
  return {
    profile:Object.freeze({...lane.profile,shared:['terrain/plant staging','sun depth','FFT/GI/cloud compute','water and weather','TAA/grade'],
      comparison:'experimental Three opaque owner; not whole-engine performance'}),
    frame(draws){
      const packets=opaquePackets(draws,info.program,info.group)
      const output=lane.frame(packets)
      if(output.color!==info.targets.color||output.ambient!==info.targets.ambient||output.depth!==info.targets.depth)
        throw Error('Three used an unrelated opaque/depth target')
      return {calls:packets.length,objects:packets.reduce((n,p)=>n+p.instances,0)}
    },
    dispose:lane.dispose
  }
}
