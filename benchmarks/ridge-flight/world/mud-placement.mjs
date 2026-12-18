export function mudAnchor(land){
  const x=-6.5,z=-6.25
  const top=(u,v)=>Math.max(...['Meadow','Headland','Harbour','Rockfall'].map(k=>land.heights[k]?.(u,-v)??-Infinity))
  const samples=[]
  for(let a=-2.5;a<=2.5;a+=.25)for(let b=-2.5;b<=2.5;b+=.25)samples.push(top(x+a,z+b))
  const high=Math.max(...samples),low=Math.min(...samples)
  // Preserve the original slab's own support; all its sides overlap real Ridge ground.
  if(!Number.isFinite(low)||high-low>.21||high<40||high>41)throw Error('Pinned Ridge Meadow cannot support the original Mud slab')
  return [x,high+.005,z]
}
