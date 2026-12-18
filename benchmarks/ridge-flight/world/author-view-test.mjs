import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix4,PerspectiveCamera,WebGPUCoordinateSystem} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {explore} from '../vendor/ridge/src/coast/explore.js'
import {applyPose,poses,width,height,near,far} from '../route.js'
import {authorBeach,showFrozenFrame} from './author-view.mjs'
import {transformRidgeGpu} from '../graph/gpu-transform.mjs'

const upstream=new URL('../vendor/ridge/src/coast/gpu.js',import.meta.url)
const packet=camera=>{
  camera.aspect=width/height
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const clip=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const inverse=new Matrix4().copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse)
  return new Float32Array([...clip.elements,...inverse.elements,...camera.position.toArray(),0,width,height,1,camera.projectionMatrix.elements[5]])
}
const camera=()=>Object.assign(new PerspectiveCamera(50,width/height,near,far),{coordinateSystem:WebGPUCoordinateSystem})

test('default review pose exactly matches unchanged stock explorer Beach, including projection and authored exposure/clock',async()=>{
  const bytes=gunzipSync(readFileSync(new URL('../vendor/ridge/public/coast/coast.glb.bin',import.meta.url)))
  const {cameras}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'./')
  const author=camera();const reference=authorBeach({cameras})
  const btn=()=>({setAttribute(){},textContent:''})
  const nav={querySelectorAll:()=>Array.from({length:8},btn),classList:{remove(){},add(){}}}
  globalThis.document={querySelector:id=>id==='#nav'||id==='nav'?nav:btn(),pointerLockElement:null}
  globalThis.location={search:'?camera=beach'}
  const before=globalThis.setTimeout;globalThis.setTimeout=()=>0
  try{
    const control=explore(author,{cameras},{requestPointerLock:true},()=>{})
    assert.equal(control.exposure(),1)
    assert.equal(reference.seconds,0)
    assert.deepEqual(reference.pose,[...author.position.toArray(),...author.quaternion.toArray(),author.fov])
    const candidate=camera();applyPose(candidate,reference.pose)
    const a=packet(author),b=packet(candidate)
    assert.deepEqual(a,b)
    const routeBytes=readFileSync(new URL('../ridge-route-1.f64le',import.meta.url))
    const route=poses(routeBytes.buffer.slice(routeBytes.byteOffset,routeBytes.byteOffset+routeBytes.byteLength))
    assert.equal(route(1800)[1],3);assert.ok(author.position.y<2.11)
    assert.equal(1800/60,30)
    console.log(JSON.stringify({reference:reference.pose,oldRoute1800:Array.from(route(1800)),authorClock:0,oldClock:30,viewport:[width,height],focalScale:a[39],matchingRenderInputs:a.length}))
  }finally{delete globalThis.document;delete globalThis.location;globalThis.setTimeout=before}
})

test('on/off review uses identical pose, time and repeated history, including both graphs',async()=>{
  for(const [history,frames] of [['cold',1],['settled',5]]){
    const captures=[]
    for(const [mode,visual] of [['stock',false],['resident',false],['stock',true],['resident',true]]){
      const pose=[-40,2.1,-248,.01,.28,-.003,.959,53.13]
      const called=[]
      const backend={setWorldGraph:mode=>called.push(['graph',mode]),setWorldVisual:value=>called.push(['visual',value]),
        async frame(pose,t,options){called.push(['frame',pose,t,options.worldTick])}}
      assert.equal(await showFrozenFrame(backend,{pose,seconds:0,worldTick:48},mode,visual,history,()=>{}),frames)
      assert.deepEqual(called.slice(0,2),[['graph',mode],['visual',visual]])
      captures.push(called.slice(2))
    }
    for(const capture of captures)assert.deepEqual(capture,captures[0])
  }
})

test('the author-only comparator bypasses the world stage and uses the original Ridge color format for the effect',()=>{
  const js=transformRidgeGpu(readFileSync(upstream,'utf8'))
  assert.match(js,/if\(worldLayer&&showWorld\)worldView=worldLayer\.encode/)
  assert.match(js,/if\(worldLayer&&showWorld\)worldLayer\.advance/)
  assert.match(js,/!!worldLayer&&showWorld/)
  assert.ok(js.includes('colorFormat:format'))
})
