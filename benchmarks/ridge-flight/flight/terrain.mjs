// Use author triangles from the already loaded scene. The waterline is sea
// level; original Ridge has visual wave phase but no hydrology/traction state.
export function terrainHeight(land){
  const {Meadow,Headland,Harbour,Rockfall}=land.heights
  return (x,z)=>Math.max(0,Meadow(x,-z),Headland(x,-z),Harbour(x,-z),Rockfall?.(x,-z)??-Infinity)
}
