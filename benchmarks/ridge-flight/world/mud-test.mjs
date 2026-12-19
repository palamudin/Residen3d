import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {PerspectiveCamera,Matrix4,Vector3,Vector4,WebGPUCoordinateSystem} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mudAnchor} from './mud-placement.mjs'
import {adaptMudCuda,liftMudHost} from './mud-source.mjs'
import {poses,applyPose,height,width,near,far} from '../route.js'

const root=new URL('../vendor/mud/',import.meta.url)
const cuda=new URL('src/mud.cu',root)
const assets=new URL('../vendor/ridge/public/coast/coast.glb.bin',import.meta.url)
const clean=url=>readFileSync(url,'utf8').replaceAll('\r\n','\n')
const fixedSlabRange=source=>source.slice(source.indexOf('  float3 col = make_float3(0.012f'),source.indexOf('      float footprint=t*'))
const lastSlabRange=source=>source.slice(source.indexOf('      int level=0;float texel='),source.indexOf('    if (diagnostic == 1) col = base;')+36)

test('the original Mud material and finite-volume source are unchanged outside the camera/depth seam',{skip:!existsSync(cuda)},()=>{
  const input=clean(cuda),output=adaptMudCuda(input)
  assert.equal(adaptMudCuda(input.replace(/\n/g,'\r\n')),output)
  assert.equal(output.slice(0,output.indexOf('__global__ void render(')),input.slice(0,input.indexOf('__global__ void render(')))
  assert.equal(fixedSlabRange(input),fixedSlabRange(output))
  assert.equal(lastSlabRange(input),lastSlabRange(output))
  assert.equal((output.match(/hitDepth\[i\]/g)||[]).length,2)
  assert.ok(output.includes('pixels[i] = 0u;'))
  assert.throws(()=>adaptMudCuda(input+'\n'),/changed/)
  const hostInput=clean(new URL('src/main.js',root));const host=liftMudHost(hostInput)
  assert.deepEqual(liftMudHost(hostInput.replace(/\n/g,'\r\n')),host)
  assert.ok(host.solve.includes('targetX = Math.sin(simTime * 0.65) * 1.55;'))
  assert.ok(host.alloc.includes('textureMap = rt.createBuffer(chainLength*3*4'))
})

test('the original finite Mud slab is grounded at an actual on-route Meadow location',{skip:!existsSync(assets)},async()=>{
  const bytes=gunzipSync(readFileSync(assets))
  const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'./')
  asset.scene.updateMatrixWorld()
  const {assemble}=await import('../vendor/ridge/src/coast/scene.js')
  const land=assemble(asset,()=>{})
  const anchor=mudAnchor(land)
  const poseBytes=readFileSync(new URL('../ridge-route-1.f64le',import.meta.url))
  const route=poses(poseBytes.buffer.slice(poseBytes.byteOffset,poseBytes.byteOffset+poseBytes.byteLength))
  const camera=new PerspectiveCamera(50,width/height,near,far)
  camera.coordinateSystem=WebGPUCoordinateSystem
  applyPose(camera,route(500))
  const ctr=new Vector3(...anchor).project(camera)
  assert.ok(Math.abs(ctr.x)<.7&&Math.abs(ctr.y)<.7&&ctr.z>0&&ctr.z<1,JSON.stringify(ctr))
  assert.equal(anchor[0],-6.5);assert.equal(anchor[2],-6.25)
  assert.ok(anchor[1]>40.15&&anchor[1]<40.35,JSON.stringify(anchor))
  // Four column vectors used by author CUDA world camera agree with Ridge's
  // homogeneous reconstruction at center and off-axis viewport sample centers.
  const inverse=new Matrix4().copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse)
  const r=new Float32Array(inverse.elements)
  for(const [u,v] of [[0,0],[width/2,height/2],[width-1,height-1],[431,728]]){
    const x=(u+.5)/width*2-1,y=1-(v+.5)/height*2
    const components=Array.from({length:4},(_,i)=>r[i]*x+r[4+i]*y+r[8+i]+r[12+i])
    const converted=new Vector3(...components.slice(0,3).map(q=>q/components[3])).normalize()
    const expected=new Vector4(x,y,1,1).applyMatrix4(inverse)
    const ray=new Vector3(expected.x/expected.w,expected.y/expected.w,expected.z/expected.w).normalize()
    assert.ok(converted.distanceTo(ray)<2e-7)
  }
  assert.throws(()=>mudAnchor({heights:{Meadow:()=>0}}),/support/)
})

test('review page binds real controls without initialization errors in both world configurations',async()=>{
  const raw=readFileSync(new URL('./main.js',import.meta.url),'utf8')
  const elements = new Map(['mud','beach','flight','system','stop'].map(id=>[id,{hidden:false,toggleAttribute(attr,flag){this[attr]=flag}}]))
  globalThis.document={getElementById:id=>elements.get(id),addEventListener(){}}
  try {
    for(const enabled of [false,true]){
      const source=raw.replace(/^import .*\r?\n/gm,'')+"\nexport const fixture='ok';"
      const scoped=(enabled?'const createGround=()=>{};':'const createGround=null;')+source
      const review=await import('data:text/javascript;base64,'+Buffer.from(scoped).toString('base64'))
      assert.equal(review.fixture,'ok')
      assert.equal(elements.get('mud').hidden,!enabled)
      for(const name of ['beach','mud','flight','stop'])assert.equal(typeof elements.get(name).onclick,'function')
      assert.equal(typeof elements.get('system').onchange,'function')
    }
  }finally{delete globalThis.document}
})
