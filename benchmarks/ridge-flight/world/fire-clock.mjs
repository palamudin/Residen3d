// Shared state, not one clock per renderer. Staging catch-up is explicit and
// bounded, never forced into an ordinary interactive or measured submission.
export function createFireClock(simulations,dt){
  if(!simulations.length||!(dt>0&&Number.isFinite(dt)))throw Error('Invalid original fire clock')
  let current=0,busy=false
  function target(seconds,override){
    const requested=override??Math.round(seconds/dt)
    if(!Number.isInteger(requested)||requested<0)throw Error('Invalid shared simulation tick')
    return Math.max(1,requested) // Author fields are allocated by the first step.
  }
  function rewind(to){if(to<current){for(const sim of simulations)sim.reset();current=0}}
  function consume(to){
    while(current<to){for(const sim of simulations)sim.step();current++}
    return current
  }
  return Object.freeze({
    get tick(){return current},
    advance(seconds,override){
      if(busy)throw Error('Original fire preparation is already running')
      const wanted=target(seconds,override)
      rewind(wanted)
      return consume(wanted)
    },
    async advanceBatched(seconds,override,{batch=8,between=async()=>{},check=()=>{},progress=()=>{},synchronized=()=>{}}={}){
      if(busy||!Number.isInteger(batch)||batch<1||batch>16)throw Error('Invalid fire preparation batch')
      const wanted=target(seconds,override)
      busy=true
      try {
        check();rewind(wanted)
        const delayed=wanted-current>batch
        while(current<wanted){
          check();consume(Math.min(current+batch,wanted));synchronized(current)
          if(delayed)progress({current,wanted});
          if(current<wanted)await between()
        }
        return current
      } finally {busy=false}
    }
  })
}
