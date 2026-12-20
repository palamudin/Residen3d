import {meadowTiles} from './meadow-tiles.mjs'
import {grassAnchor,MEADOW_MAX_AGL} from './grass-patch.mjs'
import {createMeadowPool} from './meadow-pool.mjs'
import {meadowShading} from './shader-sources.mjs'
import original from '../vendor/ridge/src/coast/meadow.wgsl?raw'

export async function createMeadowCover(gpu,region,cloud,{workerCount=4,makePool=createMeadowPool}={}){
  const attrs=[['instance',4,4]],color=meadowShading(original)
  const depth=color.slice(0,color.indexOf('@fragment fn pixel')).replaceAll('frame.eye','frame.rays[0].xyz')
  const [pipe,sun]=await Promise.all([gpu.pipeline('meadow',color,attrs,1,'triangle-strip'),
    gpu.depthPipeline('Meadow wind-bent sun caster',depth,attrs,0,null,'triangle-strip')])
  const group=pipe.bind([cloud.shadow])
  const pool=await makePool(workerCount)
  let error=null,loading=false,latest=null,anchor=null,blades=null,heads=null,n=0,m=0,closed=false
  let ready=null
  function load(where){
    loading=true
    ready=pool.prepare(region.seed,where,region.profile).then(data=>{if(!closed)latest=data},e=>{if(!closed)error=e})
      .finally(()=>{loading=false;ready=null})
  }
  return {
    get workers(){return pool.count},
    wait(){return ready},
    async startTiles(){
      if(ready)await ready
      if(error)throw error
      blades?.destroy();heads?.destroy();latest=null
      return meadowTiles(gpu.device,region,pool,pipe,sun,group)
    },
    prepare(pose){
      if(error)throw error
      const [x,y,z]=pose
      const agl=y-Math.max(0,region.heightAt(x,z))
      const where=grassAnchor(x,z),same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1]
      let audit=null
      if(latest){
        if(agl<MEADOW_MAX_AGL&&same(latest.anchor,where)){
          blades?.destroy();heads?.destroy()
          const {parts,heads:detail,...result}=latest
          n=result.blades;m=detail.reduce((sum,v)=>sum+v.length/8,0);anchor=result.anchor
          // Write the disjoint worker spans straight into one mapped GPU
          // allocation; there is no whole-patch main-thread concat array.
          blades=n?gpu.bufferParts(parts):null
          heads=m?gpu.bufferParts(detail):null
          audit=result
        }
        latest=null
      }
      if(agl<MEADOW_MAX_AGL&&!loading&&!same(where,anchor))load(where)
      const show=agl<MEADOW_MAX_AGL&&anchor&&Math.hypot(x-anchor[0],z-anchor[1])<6
      return {stats:{active:show===true,primaryBlades:show?n:0,heads:show?m:0,waiting:Boolean(loading),draws:show?Number(n>0)+Number(m>0):0,workers:pool.count},
        preparation:audit,
        draw:pass=>draw(pass,false),depthDraw:pass=>draw(pass,true)}
      function draw(pass,shadow){
        if(!show)return 0
        pass.setPipeline((shadow?sun:pipe).program);pass.setBindGroup(1,shadow?sun.bindingen:group)
        if(blades){pass.setVertexBuffer(0,blades);pass.draw(16,n)}
        if(heads){pass.setVertexBuffer(0,heads);pass.draw(18*6,m,16)}
        return Number(n>0)+Number(m>0)
      }
    },
    dispose(){closed=true;pool.close();blades?.destroy();heads?.destroy()}
  }
}
