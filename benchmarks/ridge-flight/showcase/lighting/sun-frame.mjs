import {GI_AXIS} from './transport.mjs'

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const norm=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const forward=GI_AXIS.map(v=>-v),right=norm(cross(GI_AXIS,[0,1,0])),up=norm(cross(right,forward))
export const SHADOW=Object.freeze({resolution:2048,radii:[44,510],depth:[220,2070],label:'sun-depth-two-bands/1'})

export function sunFrames(pose,uniforms,heightAt){
  const x=pose[0],z=pose[2],y=heightAt(x,z),effectiveEye=[x,y,z]
  if(![x,y,z].every(Number.isFinite)||uniforms.length!==40)throw Error('Malformed sun shadow receiver')
  const config=new Float32Array(40)
  const frames=SHADOW.radii.map((radius,i)=>{
    const depth=SHADOW.depth[i],step=radius*2/SHADOW.resolution
    const centreX=Math.round(dot(right,effectiveEye)/step)*step,centreY=Math.round(dot(up,effectiveEye)/step)*step
    // Keep enough space along the light ray for terrain outside the viewer's
    // camera. Projection remains world-aligned and snapped in texel units.
    const near=dot(forward,effectiveEye)-depth*.7
    const light=new Float32Array(16)
    for(let k=0;k<3;k++)light.set([right[k]/radius,up[k]/radius,forward[k]/depth,0],k*4)
    light.set([-centreX/radius,-centreY/radius,-near/depth,1],12)
    config.set(light,i*16)
    const frame=uniforms.slice()
    frame.set(light)
    // Orthographic sun-facing billboards use these distant eyes; the grass
    // depth vertex has preserved its separate actual camera fade position.
    frame.set(effectiveEye.map((v,k)=>v+GI_AXIS[k]*16384),32)
    frame[36]=frame[37]=SHADOW.resolution
    return {light,frame}
  })
  config.set([x,y,z,1],32)
  config.set([SHADOW.depth[0],SHADOW.depth[1],1/SHADOW.resolution,0],36)
  return {config,frames,camera:pose.slice(0,3)}
}

export function shadowProject(matrix,point){
  return [0,1,2].map(i=>matrix[i]*point[0]+matrix[i+4]*point[1]+matrix[i+8]*point[2]+matrix[i+12])
}
