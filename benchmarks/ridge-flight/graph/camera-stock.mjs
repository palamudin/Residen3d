import {Matrix4,PerspectiveCamera,WebGPUCoordinateSystem} from 'three'
import {applyPose,near as defaultNear,far as defaultFar} from '../route.js'
// Exact existing JS camera and 40 f32 Ridge inputs, shared by workbench and proof.
export function createStockCamera(width,height,{near=defaultNear,far=defaultFar}={}){
  const camera=new PerspectiveCamera(50,width/height,near,far)
  camera.coordinateSystem=WebGPUCoordinateSystem
  const clip=new Matrix4(),inverse=new Matrix4(),uniforms=new Float32Array(40)
  const packet={camera,clip,uniforms}
  return {
    prepare(pose,t){
      applyPose(camera,pose)
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      inverse.copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse)
      uniforms.set(clip.elements)
      uniforms.set(inverse.elements,16)
      camera.position.toArray(uniforms,32)
      uniforms.set([t,width,height,1,camera.projectionMatrix.elements[5]],35)
      return packet
    }
  }
}
