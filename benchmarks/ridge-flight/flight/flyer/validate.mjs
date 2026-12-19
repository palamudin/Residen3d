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
// The 22-vertex sleeve start must remain buried in the torso across
// the visible pose presets. Full-body rolls share the same model transform.
const torso=root.getObjectByName('Suit_shell'),side=torso.material.side
torso.material.side=T.DoubleSide
let shoulderAnchors=0
for(const pitch of [-.86,0,.65])for(const bank of [-1.1,0,1.1])
  for(const strafe of [-1,0,1])for(const seconds of [0,.51,1.3])for(const [wingTuck,wingFlare] of [[0,0],[1,0],[0,1]]){
    updateCloudsurfFlyer(root,{seconds,pitch,bank,strafe,gust:4,boosting:true,wingTuck,wingFlare})
    root.updateMatrixWorld(true)
    for(const limb of ['L','R']){
      const mesh=root.getObjectByName('Arm_'+limb+'_skin_shell'),pos=mesh.geometry.attributes.position,joint=new T.Vector3()
      for(let j=0;j<22;j++)joint.add(new T.Vector3().fromBufferAttribute(pos,j))
      joint.multiplyScalar(1/22).applyMatrix4(mesh.matrixWorld)
      const ray=new T.Raycaster(joint,new T.Vector3(.083,.021,1).normalize())
      assert.equal(ray.intersectObject(torso,false).length%2,1)
      shoulderAnchors++
    }
  }
torso.material.side=side
function sampleWing(wingTuck,wingFlare){
  updateCloudsurfFlyer(root,{wingTuck,wingFlare})
  root.updateMatrixWorld(true)
  const points=['ArmMembrane_L','ArmMembrane_R'].map(name=>{
    const mesh=root.getObjectByName(name),g=mesh.geometry
    return new T.Vector3().fromBufferAttribute(g.attributes.position,g.attributes.position.count-1).applyMatrix4(mesh.matrixWorld)
  })
  const span=points[0].distanceTo(points[1])
  let area=0
  root.traverse(o=>{
    if(!o.name.startsWith('ArmMembrane')&&!o.name.startsWith('Tail'))return
    const p=o.geometry.attributes.position,idx=o.geometry.index.array
    for(let offset=0;offset<idx.length;offset+=3){
      const [a,b,c]=[idx[offset],idx[offset+1],idx[offset+2]]
      area+=.5*Math.abs((p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-
        (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a)))
    }
  })
  return [span,area,...points.flatMap(x=>x.toArray())]
}
const neutral=sampleWing(0,0),tucked=sampleWing(1,0),flared=sampleWing(0,1)
assert.ok(tucked[0]<neutral[0]*.79,JSON.stringify({neutral,tucked}))
assert.ok(tucked[1]<neutral[1]*.77&&flared[1]>neutral[1]*1.08,JSON.stringify({neutral,tucked,flared}))
assert.deepEqual(sampleWing(1,1),tucked)
const envelope=Array.from({length:101},(_,i)=>sampleWing(i/100,.51)[0])
assert.ok(envelope.every((x,i)=>Number.isFinite(x)&&(i===0||Math.abs(x-envelope[i-1])<.02)))
updateCloudsurfFlyer(root)
const glb=await new GLTFExporter().parseAsync(root,{binary:true})
const loaded=await new GLTFLoader().parseAsync(glb,'')
assert.ok(loaded.scene.getObjectByName('Exhaust_R'))
assert.deepEqual(loaded.scene.getObjectByName('CloudsurfFlyer').userData.forward,[0,0,-1])
const size=bounds.getSize(new T.Vector3()).toArray()
const importedSize=new T.Box3().setFromObject(loaded.scene,true).getSize(new T.Vector3()).toArray()
assert.ok(importedSize.every((v,i)=>Math.abs(v-size[i])<1e-6))
await writeFile(new URL('./cloudsurf-flyer.glb',import.meta.url),Buffer.from(glb))
console.log(JSON.stringify({triangles:tri,draws:draw,boundsMetres:size,glbBytes:glb.byteLength,glbReload:true,shoulderAnchors,span:{neutral:neutral[0],tucked:tucked[0],flared:flared[0]},airPanelFrontalProjectedAreaM2:{neutral:neutral[1],tucked:tucked[1],flared:flared[1]}}))
