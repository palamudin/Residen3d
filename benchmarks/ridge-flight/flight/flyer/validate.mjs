import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createCloudsurfFlyer,updateCloudsurfFlyer} from './flyer.mjs'

class NodeFileReader{
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend?.()
  }
  async readAsDataURL(blob){
    this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64')
    this.onloadend?.()
  }
}
globalThis.FileReader=NodeFileReader
const root=createCloudsurfFlyer()
assert.equal(root.name,'CloudsurfFlyer')
assert.equal(root.getObjectByName('Helmet').children.length,6)
const bounds=new T.Box3().setFromObject(root,true),left=root.getObjectByName('Booster_L'),right=root.getObjectByName('Booster_R')
assert.ok(bounds.min.y>=0&&bounds.min.y<.01&&bounds.max.y>1.7&&bounds.max.y<1.8)
assert.equal(left.position.x,-right.position.x)
assert.ok(left.getObjectByName('Exhaust_L').position.z>0)
assert.ok(right.getObjectByName('Exhaust_R').position.z>0)
assert.deepEqual(root.userData.boostAxis,[0,1,0])
let tri=0,draw=0
root.traverse(o=>{
  if(!o.isMesh)return
  const pos=o.geometry.attributes.position
  assert.equal(o.geometry.attributes.normal.count,pos.count)
  assert.ok(pos.array.every(Number.isFinite))
  assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite))
  assert.ok(o.material.isMeshStandardMaterial)
  if(o.material.vertexColors)assert.equal(o.geometry.attributes.color.count,pos.count)
  tri+=(o.geometry.index?.count??pos.count)/3;draw++
})
assert.ok(tri<20000,JSON.stringify({tri,draw}))
assert.ok(draw<=58,JSON.stringify({tri,draw}))
const wing=root.getObjectByName('ArmMembrane_L'),arm=root.getObjectByName('Arm_L')
const old=Array.from(wing.geometry.attributes.position.array)
updateCloudsurfFlyer(root,{seconds:1.3,pitch:.2,bank:.32,strafe:-.1,gust:2.8,boosting:true})
assert.notDeepEqual(Array.from(wing.geometry.attributes.position.array),old)
assert.ok(Math.abs(arm.rotation.x)>.001)
assert.deepEqual(Array.from(wing.geometry.attributes.position.array.slice(0,3)),old.slice(0,3),'fixed sewn anchor must stay put')
updateCloudsurfFlyer(root)
const glb=await new GLTFExporter().parseAsync(root,{binary:true})
const loaded=await new GLTFLoader().parseAsync(glb,'')
assert.ok(loaded.scene.getObjectByName('Exhaust_R'))
assert.deepEqual(loaded.scene.getObjectByName('CloudsurfFlyer').userData.forward,[0,0,-1])
const size=bounds.getSize(new T.Vector3()).toArray()
const importedSize=new T.Box3().setFromObject(loaded.scene,true).getSize(new T.Vector3()).toArray()
assert.ok(importedSize.every((v,i)=>Math.abs(v-size[i])<1e-6))
await writeFile(new URL('./cloudsurf-flyer.glb',import.meta.url),Buffer.from(glb))
console.log(JSON.stringify({triangles:tri,draws:draw,boundsMetres:size,glbBytes:glb.byteLength,glbReload:true}))
