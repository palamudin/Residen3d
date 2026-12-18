export function transformRidgeGrass(source){
  source=source.replace(/\r\n/g,'\n')
  function one(from,to){
    if(source.split(from).length!==2)throw Error('Pinned Ridge meadow anchor changed')
    source=source.replace(from,()=>to)
  }
  one('function growTile(east, north, heights) {\n  const grid = new Float32Array((divisions+1)**2)','export function fillMeadowLattice(east, north, heights, grid = new Float32Array((divisions+1)**2)) {')
  one('  const random = MathUtils.seededRandom','  return grid\n}\nexport function growTile(east, north, heights, director=null) {\n  const grid=fillMeadowLattice(east,north,heights,director?.grid)\n  if(director)return director.grow(east,north)\n  const random = MathUtils.seededRandom')
  one('export async function meadow(gpu, heights) {','export async function meadow(gpu, heights, director=null) {')
  one('gpu.buffer(new Float32Array(data))','gpu.buffer(data instanceof Float32Array ? data : new Float32Array(data))')
  one('growTile(i,j,heights)','growTile(i,j,heights,director&&gpu.residentActive()?director:null)')
  one('  function update(camera) {','  function update(camera,receipt=null) {')
  one('      for (const { blades, flowers } of visible) {',
    '      if(receipt)receipt.grass={primaryBlades:0,heads:0,draws:0,tiles:visible.length}\n      for (const { blades, flowers } of visible) {')
  one('          pass.draw(16,blades.count)','          pass.draw(16,blades.count)\n          if(receipt){receipt.grass.primaryBlades+=blades.count;receipt.grass.draws++}')
  one('          pass.draw(18*6,flowers.count,16)','          pass.draw(18*6,flowers.count,16)\n          if(receipt){receipt.grass.heads+=flowers.count;receipt.grass.draws++}')
  return source
}
