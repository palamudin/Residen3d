// Pinned ProcThreeTree 2.14.0: change only the optional scheduler seam.
// Two views per batch, exact shader/render/resolve/options remain upstream.
const original='if (done < job.views) await new Promise((resolve) => requestAnimationFrame(resolve))'
const cooperative='if (done < job.views) await (options.yieldTask ? options.yieldTask(options.signal) : new Promise((resolve) => requestAnimationFrame(resolve)))'
export function transformTreeBake(source){
  source=source.replace(/\r\n/g,'\n')
  if(source.split(original).length!==2)throw Error('Pinned ProcThreeTree bake scheduler changed; cannot stage a hidden-tab atlas.')
  return source.replace(original,cooperative)
}
