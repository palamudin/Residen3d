import {createResidentGraph} from '../graph/bridge.mjs'
import {describeCapture,describeWorkload,compareProof,shaJSON} from '../acceptance.js'
import manifest from '../upstream-pin.generated.json' with {type:'json'}
import {expandedBackend} from './native.mjs'
import {flightDomain} from './world-flight.mjs'
import {reviewCases,reviewSequence} from './review-path.mjs'

function check(signal) {
  if(signal?.aborted)throw new DOMException('Stopped; partial comparison discarded','AbortError')
}
function png(capture){
  const {format,pixels,width,height}=capture
  const image=new ImageData(width,height),alpha=image.data
  const blueFirst=format.startsWith('bgra')
  for(let i=0;i<pixels.length;i+=4){
    alpha[i]=pixels[i+(blueFirst?2:0)];alpha[i+1]=pixels[i+1]
    alpha[i+2]=pixels[i+(blueFirst?0:2)];alpha[i+3]=255
  }
  const c=document.createElement('canvas');c.width=width;c.height=height
  const context=c.getContext('2d')
  if(!context)throw Error('Cannot convert the GPU capture for visual comparison')
  context.putImageData(image,0,0)
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not encode visual capture')),'image/png'))
}
async function graphFromBundle(){
  const response=await fetch(new URL('../graph/graph.wasm',import.meta.url))
  if(!response.ok)throw Error('Missing Residen3d review frame graph')
  return createResidentGraph(await response.arrayBuffer())
}
const fixtureReady=(result,grow)=>result.stream.ready&&result.lighting.ready&&(!grow||result.flora.missing===0&&!result.grass.waiting)

export async function reviewExpanded({canvas,region,site='ridge',cloudPreset,flora,workerCount=4,fft,engineProof=false,signal,progress,capture=png,backend=expandedBackend,makeGraph=graphFromBundle,pairedSun=false,matter=null}){
  const domain=flightDomain(region,cloudPreset,flora,fft,site),height=(x,z)=>Math.max(0,region.heightAt(x,z))
  const cases=reviewCases(domain)
  const paths=cases.map(route=>reviewSequence(route.id,domain,height))
  const results={},images={},adapters={},controllers=paths.map(p=>p.tape)
  const left=engineProof?'three':'stock'
  const receipt={kind:'resident-expanded-visual-review/1',scope:engineProof?'Matched hardware review of Three’s opaque renderer vs Residen3d, with reflection/compute/post shared; no timings':'Matched local visual checkpoint comparison of two native frame graphs; no timings',
    region:{size:[region.size,region.size],seed:region.seed,domain:domain.id,surface:region.id,watershed:region.watershed?.report??null},profile:{cloudPreset,flora,workerCount,fft,engineProof,matter,sunTaps:pairedSun?4:9,viewport:[1920,1080]},
    revision:manifest.revision,assetTreeSha256:manifest.gitTreeManifestSha256,programSha256:await shaJSON(manifest.benchFiles),
    suite:[...cases],controllers,controllerSha256:await shaJSON(controllers),results,adapters,browser:navigator.userAgent}
  for(const lane of [left,'resident']){
    check(signal)
    progress?.(lane+' · Retaining exact authored materials and warm-up')
    const c=canvas(),graph=lane==='resident'?await makeGraph():null
    const renderer=await backend(c,{region,site,cloudPreset,flora,workerCount,signal,matter,pairedSun,wantProof:true,residentGraph:graph,onProgress:progress,threeOpaque:lane==='three',coreMatch:engineProof})
    try{
      if(renderer.domain.id!==domain.id)throw Error('Opened the wrong quality profile')
      if(c.width!==1920||c.height!==1080)throw Error('Pick the same native 1080p buffer for both passes')
      adapters[lane]=renderer.adapter
      results[lane]=[]
      images[lane]=[]
      let physicalTick=0
      for(const path of paths){
        renderer.reset()
        const sequence=[],local=[]
        for(const [i,f] of path.sequence.entries()){
          check(signal)
          if(i%15===0||f.capture)
            progress?.((lane==='stock'?'JS graph':lane==='three'?'Three opaque':'Residen3d graph')+' · '+path.name+' '+(i+1)+'/'+path.sequence.length)
          // GPU animation stays continuous between cases; controllers still
          // start at their immutable local inputs. Same FFT/foam warm-through
          // in both passes, no fresh cold sea at each station.
          const elapsed=physicalTick+f.tick,sceneClock=f.clock+physicalTick/120
          const result=await renderer.frame(f.pose,sceneClock,{worldTick:elapsed,settle:true,warm:i===0,workload:true,proof:f.capture,semanticOpaque:engineProof})
          if(!fixtureReady(result,flora))throw Error('Required integrated scene assets missing at '+path.id+' tick '+f.tick)
          const work=await describeWorkload(result)
          const workload={tick:f.tick,elapsed,sceneClock,pose:f.pose,...work,
            shadow:result.shadow,contact:result.contact,lighting:result.lighting,water:result.water,
            vegetation:result.flora,grass:result.grass,visible:[result.stream.active,result.stream.triangles]}
          sequence.push(workload)
          if(f.capture){
            if(result.width!==c.width||result.height!==c.height)throw Error('Wrong native capture size')
            const value={name:path.id+' / '+f.tick,tick:elapsed,...await describeCapture(result)}
            local.push(value)
            images[lane].push({blob:await capture(result),checkpoint:value})
          }
        }
        results[lane].push({id:path.id,proof:local,frames:sequence.length,drawCalls:sequence.map(q=>q.drawCalls),
          scheduleSha256:await shaJSON(sequence),coverage:{minimumMetres:Math.min(...path.sequence.map(q=>q.agl)),
            final:path.final.position,contacts:path.final.contactTicks}})
        physicalTick+=path.tape.ticks+8
      }
    }finally{renderer.dispose()}
  }
  const failed=results[left].flatMap((s,i)=>{
    const r=results.resident[i],p=compareProof(s.proof,r.proof)
    return [...p.failures,...(s.scheduleSha256===r.scheduleSha256?[]:[s.id+': Continuous host workload differs'])]
  })
  if(JSON.stringify(adapters[left])!==JSON.stringify(adapters.resident))failed.push('Adapter identity differed')
  if(adapters[left].isFallbackAdapter!==false)failed.push('Hardware WebGPU adapter not confirmed')
  receipt.proof={passed:failed.length===0,failures:failed,records:images[left].length}
  return {receipt,images}
}
export function displayReview(out,wrapper){
  const urls=[],left=out.receipt.profile.engineProof?'three':'stock'
  wrapper.replaceChildren()
  for(const [i,stock] of out.images[left].entries()){
    const res=out.images.resident[i],section=document.createElement('article')
    const title=document.createElement('h3');title.textContent=stock.checkpoint.name+' · '+(stock.checkpoint.pixels===res.checkpoint.pixels?'exact same pixels':'pixels differ')
    const row=document.createElement('div');row.className='review-row'
    for(const [name,value] of [[left==='three'?'Three opaque':'JS frame graph',stock],['Residen3d C/Wasm',res]]){
      const figure=document.createElement('figure')
      const label=document.createElement('figcaption');label.textContent=name
      const image=document.createElement('img'),url=URL.createObjectURL(value.blob);urls.push(url)
      image.alt=name+' '+value.checkpoint.name;image.src=url;image.loading='lazy'
      const link=document.createElement('a');link.href=url;link.textContent='Full resolution PNG';link.download=label.textContent.replaceAll(/[^\w]+/g,'-')+'-'+i+'.png'
      figure.append(label,image,link);row.append(figure)
    }
    section.append(title,row);wrapper.append(section)
  }
  return ()=>urls.forEach(url=>URL.revokeObjectURL(url))
}
