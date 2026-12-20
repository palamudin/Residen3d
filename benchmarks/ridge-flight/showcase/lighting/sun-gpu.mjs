import {SHADOW,sunFrames} from './sun-frame.mjs'
import source from './sun-sample.wgsl?raw'

export const worldSunOptions=Object.freeze({source,resolution:SHADOW.resolution,layers:2})

// Specialize only the filter at pipeline creation. Both variants keep the
// same projections, depth biases, cascade blending and horizon fallback.
function pairedSunSource(){
  const start=source.indexOf('  var open=0.;')
  const end=source.indexOf('  return vec2f(open/9.,')
  if(start<0||end<=start)throw Error('Sun comparison kernel moved')
  return source.slice(0,start)+`  // At subtexel phase f, three linear comparisons along one axis
  // give four texels weights [1-f, 1, 1, f]. Each pair fits a single
  // linear comparison with mass 2-f or 1+f. Repeat on the other axis.
  let texel=hardSun.scale.z;
  let grid=uv/texel-.5;
  let cell=floor(grid);
  let phase=grid-cell;
  let a=2.-phase;
  let b=1.+phase;
  let lo=(cell-.5+vec2f(1.)/a)*texel;
  let hi=(cell+2.5-vec2f(1.)/b)*texel;
  let ll=textureSampleCompareLevel(hardSunMap,hardSunCompare,lo,i,depth);
  let hl=textureSampleCompareLevel(hardSunMap,hardSunCompare,vec2f(hi.x,lo.y),i,depth);
  let lh=textureSampleCompareLevel(hardSunMap,hardSunCompare,vec2f(lo.x,hi.y),i,depth);
  let hh=textureSampleCompareLevel(hardSunMap,hardSunCompare,hi,i,depth);
  let open=(ll*a.x+hl*b.x)*a.y+(lh*a.x+hh*b.x)*b.y;
`+source.slice(end)
}
const pairedOptions=Object.freeze({...worldSunOptions,source:pairedSunSource()})
export function worldSunOptionsFor(pairedSun=false){
  return pairedSun?pairedOptions:worldSunOptions
}

export async function createSceneSun(gpu,heightAt,watershed=false,ridgeCaster=null){
  const {device,worldSun}=gpu
  const terra=ridgeCaster?null:await gpu.depthPipeline('terrain sun caster',
    '@vertex fn vertex(@location(0) p:vec3f)->@builtin(position) vec4f{return frame.clip*vec4f(p,1.);}',
    [['vertex',3,3,3,3,...(watershed?[4]:[])]],0)
  return {
    prepare(pose,uniforms){return sunFrames(pose,uniforms,heightAt)},
    draw(packet,cells,crowns,blades,stones=null){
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
        let grass=0,stoneDraws=0
        if(i===0&&(blades?.stats.active||stones)){
          pass.setBindGroup(0,worldSun.grassCaster)
          if(stones)stoneDraws=stones.depthDraw(pass)
          if(blades?.stats.active)grass=blades.depthDraw(pass)
        }
        pass.end();submitted.push({cells:ridgeCaster?null:cells[i].length,ridgeGeometry:Boolean(ridgeCaster),...(Number.isFinite(triangles)?{terrainTriangles:triangles}:null),treeDraws:trees,grassDraws:grass,...(stones?{stoneDraws}:null)})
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
