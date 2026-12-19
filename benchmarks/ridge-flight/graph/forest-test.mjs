import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frustum,Matrix4,Vector3,Sphere,PerspectiveCamera,WebGPUCoordinateSystem,MathUtils} from 'three'
import {createResidentForest} from './forest-bridge.mjs'
import {transformRidgeForest} from './forest-transform.mjs'

const wasm=new URL('./forest.wasm',import.meta.url)
function authorMatrices(){
  const c=new PerspectiveCamera(45,16/9,.12,6800)
  c.coordinateSystem=WebGPUCoordinateSystem
  return [new Matrix4(), ...Array.from({length:80},(_,i)=>{
    const x=i*.29
    c.position.set(Math.cos(x)*30,-6+Math.sin(x*.6)*14,Math.sin(x)*60)
    c.lookAt(0,Math.cos(x*1.1)*4,12-Math.sin(x));c.fov=43+Math.sin(x)*24
    c.updateProjectionMatrix();c.updateMatrixWorld()
    return new Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  })]
}
function rawSphere(x,y,z,r,i){
  return {bounds:new Sphere(new Vector3(x,y,z),r),transform:Array.from({length:12},(_,axis)=>axis===0?i:Math.cos(i*.47+axis)),}
}
test('Residen3d forest preserves author instance order, exact packet bytes and frustum boundary tests',async()=>{
  const rand=MathUtils.seededRandom;rand(54622)
  const cases=[[],[rawSphere(1.25,0,0,.25,9990),rawSphere(1.25+1e-10,0,0,.25,9991),rawSphere(0,0,0,0,9992)],
    Array.from({length:1879},(_,i)=>rawSphere(rand()*170-85,rand()*70-35,rand()*245-121,rand()*8.2,i))]
  const view=await createResidentForest(readFileSync(wasm))
  const packet=view.configure(cases)
  const frustum=new Frustum()
  let tangencyChecked=false
  for(const matrix of authorMatrices()){
    frustum.setFromProjectionMatrix(matrix)
    const packed=packet.prepare(matrix)
    assert.equal(packed.length,cases.length)
    for(let i=0;i<cases.length;i++){
      const expected=new Float32Array(cases[i].filter(t=>frustum.intersectsSphere(t.bounds)).flatMap(t=>t.transform))
      assert.deepEqual(packed[i].floats,expected)
    }
    if(!tangencyChecked){
      assert.equal(packed[1].floats[0],9990)
      assert.equal(packed[1].floats[12],9992)
      tangencyChecked=true
    }
  }
  assert.equal(view.preparedFrames,81)
  assert.throws(()=>view.configure(cases),/already configured/)
})

test('Ridge forest injection refuses mismatched sources',()=>assert.throws(()=>transformRidgeForest('fake'),/anchor/))
