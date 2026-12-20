// Post a browser task after the complete frame submission. New transfers
// follow that frame on the device queue. The browser owns presentation and
// scanout. Waiting for a second GPU fence or requestIdleCallback here can
// starve streaming for seconds on a busy 120 Hz display.
// Keep at most one task in the event loop, including across camera cuts.
export function afterFrame(pump,{now=()=>performance.now(),busy=()=>false,
  hidden=()=>globalThis.document?.hidden,request=null,
  failed=err=>{throw err}}={}){
  const stats={submissions:0,skipped:0,slices:0,steps:0,overruns:0,totalMs:0,maxMs:0}
  let scheduled=false,closed=false,latest=0,deadline=0,period=1000/120,session=0,ticket=0,allowed=null
  const channel=request?null:new MessageChannel()
  if(channel)channel.port1.onmessage=idle
  function stop(){closed=true;channel?.port1.close();channel?.port2.close()}
  function idle(){
    scheduled=false
    if(closed)return
    const begin=now(),slack=deadline-begin
    if(ticket!==session||slack<.65||hidden()||busy()||allowed&&!allowed()){stats.skipped++;return}
    const end=begin+Math.min(.42,slack-.45)
    let n=0
    try{
      while(n<7&&now()<end){
        if(!pump())break
        n++
      }
    }catch(err){stop();failed(err);return}
    const duration=now()-begin
    stats.slices++;stats.steps+=n;stats.totalMs+=duration
    stats.maxMs=Math.max(stats.maxMs,duration)
    if(duration>.5)stats.overruns++
  }
  return {
    // Recheck after yielding. A paused session or a newer frame takes priority.
    begin(stamp,permit){
      const sequence=++session
      const delta=stamp-latest
      if(latest&&delta>2&&delta<21)period=Math.min(1000/60,Math.min(delta,period+.1))
      latest=stamp
      deadline=stamp+period-.75
      return ()=>{
        if(closed)return
        stats.submissions++
        if(sequence!==session||hidden()||busy()||permit&&!permit()||deadline-now()<.65){
          stats.skipped++;return
        }
        ticket=session;allowed=permit
        if(scheduled)return
        scheduled=true
        if(request)request(idle)
        else channel.port2.postMessage(null)
      }
    },
    stats:()=>({...stats}),
    dispose:stop
  }
}
