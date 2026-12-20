// Use the real launch device, materials, pipelines and render targets. None
// of these pictures consume input, advance the pilot or enter a timing sample.
function direction(pose,yaw,pitch){
  const a=Math.sin(pitch/2),b=Math.cos(pitch/2),s=Math.sin(yaw/2),c=Math.cos(yaw/2)
  return [pose[0],pose[1],pose[2],c*a,s*b,-s*a,c*b,pose[7]]
}
export async function settleCamera(backend,start,signal,flyer=null){
  const {pose,clock,worldTick,onProgress}=start
  if(pose.length!==8||!Array.from(pose).every(Number.isFinite))throw Error('Bad preflight camera')
  const begin=performance.now(),lateral=[0,1,2,3].map(n=>direction(pose,n*Math.PI/2,-.14))
  const views=[...lateral,direction(pose,0,.5*Math.PI),direction(pose,0,-.5*Math.PI)]
  let passes=0,peakVisible=0,uploads=0,stable=0
  const draw=async(view,suit)=>{
    signal.throwIfAborted()
    // Non-interactive draw awaits this device's existing submission fence.
    const f=await backend.frame(view,clock,{worldTick,startup:true,settle:true,flyer:suit})
    signal.throwIfAborted()
    if(!f.submitted||f.stream?.ready===false||f.flora?.missing||f.grass?.waiting||
       !f.lighting?.ready||!f.cloudReady||f.shadow?.submitted?.length!==2||
       backend.ocean&&f.water?.tick!==Math.floor(worldTick/2))
      throw Error('Preflight has an incomplete render at launch tick '+worldTick)
    passes++
    peakVisible=Math.max(peakVisible,f.flora?.primaryExpected??0)
    uploads+=f.flora?.instanceUploadBytes??0
    return f
  }
  for(const [i,view] of views.entries()){
    onProgress?.('Preparing views and reflections · '+(i+1)+' / '+views.length)
    backend.reset()
    await draw(view,i===views.length-1?flyer:null)
  }
  // Reject the last survey pose from temporal reprojection. Exercise both
  // history slots at the launch camera before the validated opening draw.
  backend.reset()
  onProgress?.('Settling the launch view and lighting…')
  for(let n=0;n<8&&stable<2;n++){
    const f=await draw(pose,null)
    const pending=f.stream?.upgrades||f.stream?.compulsoryBuilds||f.grassPreparation||
      f.water?.prepared||backend.headroom&&f.flora?.instanceUploadBytes
    stable=pending?0:stable+1
  }
  if(stable<2)throw Error('Launch resources did not settle at the stationary camera')
  return {directions:views.length,completedDraws:passes,stable,worldTick,flyer:!!flyer,
    peakVisible,instanceUploadBytes:uploads,renderMs:performance.now()-begin}
}
