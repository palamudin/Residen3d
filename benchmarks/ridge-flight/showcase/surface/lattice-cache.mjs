// Share exact float32 terrain vertices across cells and ground probes.
// A fixed working set per sampler prevents permanent growth while flying.
export function createLatticeCache(sample,{originX,originZ,step,maxTiles=128}){
  const side=32,tileArea=side*side,tiles=new Map()
  let hotX=Infinity,hotZ=Infinity,hot=null
  return (x,z)=>{
    const tx=Math.floor(x/side),tz=Math.floor(z/side)
    if(tx!==hotX||tz!==hotZ){
      // Region lattice addresses are nonnegative and <= 2561 (+1 on the
      // outer edge). Handle generic out-of-range addresses without aliasing.
      const key=tx>=0&&tx<128&&tz>=0&&tz<128?tx+tz*128:tx+','+tz
      hot=tiles.get(key)
      if(!hot){
        if(tiles.size===maxTiles)tiles.delete(tiles.keys().next().value)
        hot=new Float32Array(tileArea).fill(NaN);tiles.set(key,hot)
      }
      hotX=tx;hotZ=tz
    }
    const index=(z-tz*side)*side+x-tx*side
    let value=hot[index]
    if(Number.isNaN(value)){value=Math.fround(sample(originX+x*step,originZ+z*step));hot[index]=value}
    return value
  }
}
