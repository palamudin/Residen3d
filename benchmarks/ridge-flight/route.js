export const fps=60, stride=8, frames=5580
export const width=1920,height=1080, near=.12,far=6800
export const routeId='resident-ridge-route/1'
export function poses(bytes) {
  if(bytes.byteLength!==frames*stride*8) throw Error('Unexpected Ridge flight size.')
  const values=new Float64Array(frames*stride)
  const input=new DataView(bytes)
  for(let i=0;i<values.length;i++) {
    values[i]=input.getFloat64(i*8,true)
    if(!Number.isFinite(values[i])) throw Error('Invalid Ridge pose.')
  }
  return (frame) => {
    if (!Number.isInteger(frame) || frame<0 || frame>=frames) throw RangeError('Invalid Ridge flight frame')
    return values.subarray(frame*stride,(frame+1)*stride)
  }
}
export function flightFrame(i,n) {
  if(!Number.isInteger(i)||!Number.isInteger(n)||n<2||i<0||i>=n)throw RangeError('Invalid flight schedule')
  return Math.round(i*(frames-1)/(n-1))
}
export function applyPose(camera,p) {
  camera.position.set(p[0],p[1],p[2])
  camera.quaternion.set(p[3],p[4],p[5],p[6])
  camera.fov=p[7]
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
