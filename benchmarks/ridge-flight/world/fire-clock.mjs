// Shared state, not one clock per renderer. Measured paths never call this optional trial.
export function createFireClock(simulations,dt){
  if(!simulations.length||!(dt>0&&Number.isFinite(dt)))throw Error('Invalid original fire clock')
  let current=0
  return Object.freeze({
    get tick(){return current},
    advance(seconds,override){
      const requested=override??Math.round(seconds/dt)
      if(!Number.isInteger(requested)||requested<0)throw Error('Invalid shared simulation tick')
      const target=Math.max(1,requested) // Original GPU fields are allocated by the first step.
      if(target<current){for(const sim of simulations)sim.reset();current=0}
      while(current<target){
        for(const sim of simulations)sim.step()
        current++
      }
      return current
    }
  })
}
