// The unchanged upstream explore() selects Beach in fly mode; camera.y is not
// replaced by walking ground height. The captured initial time/exposure are 0/1.
export function authorBeach(land){
  const camera=land.cameras.find(c=>c.name==='Beach')
  if(!camera)throw Error('Pinned author Beach camera is missing')
  return Object.freeze({
    name:'Author Beach',
    pose:Object.freeze([...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov]),
    seconds:0,
    exposure:1,
  })
}
export function historyFrames(choice){
  if(choice==='cold')return 1
  if(choice==='settled')return 5
  throw Error('Select a supported comparison history')
}
export async function showFrozenFrame(backend,view,mode,visual,history,check){
  backend.setWorldGraph(mode)
  backend.setWorldVisual(visual)
  const repeats=historyFrames(history)
  for(let i=0;i<repeats;i++){
    check()
    await backend.frame(view.pose,view.seconds,{worldTick:view.worldTick})
    check()
  }
  return repeats
}
