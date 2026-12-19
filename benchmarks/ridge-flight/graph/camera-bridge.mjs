import {near as defaultNear,far as defaultFar} from '../route.js'
export async function createResidentCamera(bytes,width,height,{near=defaultNear,far=defaultFar}={}){
  const {instance:{exports:ex}}=await WebAssembly.instantiate(bytes,{env:{tan64:Math.tan}})
  const memory=ex.memory.buffer
  const input=new Float64Array(memory,ex.camera_pose_ptr(),8)
  const clip={elements:new Float64Array(memory,ex.camera_clip_ptr(),16)}
  const uniforms=new Float32Array(memory,ex.camera_packet_ptr(),40)
  const camera={position:{x:0,y:0,z:0}}
  const result={camera,clip,uniforms}
  let count=0
  return Object.freeze({
    get preparedFrames(){return count},
    prepare(pose,time){
      input.set(pose)
      if(ex.camera_prepare(width,height,near,far,time)!==1)throw Error('Residen3d could not prepare the pinned camera frame')
      camera.position.x=input[0];camera.position.y=input[1];camera.position.z=input[2]
      count++
      return result
    }
  })
}
