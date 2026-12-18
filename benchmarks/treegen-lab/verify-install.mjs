import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {installVerifiedPlant} from './install.mjs'
import {parseOriginalGolden} from './packet.mjs'
const [src,referenceFolder,outputFolder]=process.argv.slice(2)
if(!outputFolder)throw Error('Require original ProcThreeTree src, golden and adapter output directories')
const {createTree}=await import(pathToFileURL(path.join(src,'tree.js')))
const report=JSON.parse(readFileSync(path.join(outputFolder,'summary.json'),'utf8'))
let count=0,mipCount=0,parts=0
for(const item of report.reports){
  assert.ok(item.passed)
  const golden=readFileSync(path.join(referenceFolder,item.name+'.bin'))
  const packet=readFileSync(path.join(outputFolder,item.name+'.rta'))
  const {settings}=parseOriginalGolden(golden)
  const recipe=Object.fromEntries(settings.trim().split('\n').map(line=>{
    const i=line.indexOf('='), val=line.slice(i+1)
    return [line.slice(0,i),val.startsWith("'")?val.slice(1):Number(val)]
  }))
  const reference=createTree(recipe)
  try {
    const meshes=reference.children.filter(x=>x.geometry.index.count)
    const previous=meshes.map(m=>({
      material:m.material,
      wind:m.geometry.getAttribute('wind'),
      index:m.geometry.index,
      pass:m.customDepthMaterial,
      sourceTexture:reference.maps[m.name].albedo,
    }))
    // A deliberately corrupt index must refuse before changing the reference.
    const offset=12+12+packet.readUInt32LE(16)*44
    const same=meshes[0].geometry.getAttribute('position').array
    packet[offset]^=1
    try{assert.throws(()=>installVerifiedPlant(reference,{golden,packet}),/Asset parity failed/)}
    finally{packet[offset]^=1}
    assert.equal(meshes[0].geometry.getAttribute('position').array,same)
    const result=installVerifiedPlant(reference,{golden,packet})
    assert.equal(result.backingBuffer,packet.buffer)
    assert.ok(result.proof.passed)
    for(const [i,m] of meshes.entries()){
      const old=previous[i]
      assert.equal(m.material,old.material)
      assert.equal(m.geometry.index,old.index)
      assert.equal(m.customDepthMaterial,old.pass)
      assert.equal(m.geometry.getAttribute('wind'),old.wind)
      assert.equal(reference.maps[m.name].albedo,old.sourceTexture)
      assert.equal(m.geometry.getAttribute('position').array.buffer,packet.buffer)
      for(const t of [reference.maps[m.name].albedo,reference.maps[m.name].normal,reference.maps[m.name].orm]){
        assert.equal(t.image.data.buffer,packet.buffer)
        for(const mip of t.mipmaps)assert.equal(mip.data.buffer,packet.buffer)
        mipCount+=Math.max(1,t.mipmaps.length)
      }
      parts++
    }
    reference.updateWind(.25)
    count++
  } finally {reference.dispose()}
}
console.log(JSON.stringify({scope:'Actual original material/mesh/data objects; CPU ownership and invalid-index rejection only, no raster or timing',cases:count,parts,mipCount},null,2))
