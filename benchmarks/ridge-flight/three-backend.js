// Adapter for the same Ridge scene data. Materials are reduced; a render-path
// functionality comparison, not the same-work performance control.
import * as T from 'three'
import { grow as growTree } from 'threejs-tree-gen'
import { terrain } from './vendor/ridge/src/coast/land.js'
import { growTile } from './vendor/ridge/src/coast/meadow.js'
import { assemble } from './vendor/ridge/src/coast/scene.js'
import { recipe,species } from './vendor/ridge/src/coast/species.js'
import { applyPose,width,height,near,far } from './route.js'

const atmosphere=`
vec3 lit(vec3 base,vec3 n,vec3 world){
  vec3 sun=normalize(vec3(.59,.86,.34));
  vec3 color=base*(.61+.43*abs(dot(normalize(n),sun)));
  float fog=1.-exp(-.00024*length(world-cameraPosition));
  return mix(color,vec3(.49,.62,.71),fog);
}`
const endFragment=`#include <tonemapping_fragment>
#include <colorspace_fragment>`
const envV=`
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
void main(){
  vec4 p=vec4(position,1.);
  vec3 n=normal;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    n=mat3(instanceMatrix)*n;
  #endif
  vLocal=position;
  vWorld=(modelMatrix*p).xyz;
  vN=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`
const envF=`
uniform sampler2D baseMap;
uniform sampler2D alternate;
uniform int kind;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
${atmosphere}
vec3 sampleTriplanar(sampler2D source,vec3 p,vec3 n){
  vec3 weights=pow(abs(n)+.001,vec3(4.));
  weights/=dot(weights,vec3(1.));
  return weights.x*texture2D(source,p.zy).rgb+weights.y*texture2D(source,p.xz).rgb+weights.z*texture2D(source,p.xy).rgb;
}
void main(){
  vec3 n=normalize(vN);
  vec3 p=vWorld;
  vec3 c=sampleTriplanar(baseMap,p*0.24,n);
  if(kind==0 || kind==1 || kind==2){
    float stone=1.-smoothstep(.48,.91,abs(n.y));
    c=mix(c,sampleTriplanar(alternate,p*.133,n),stone);
    if(p.y<2.){
      c*=.65+.17*clamp(p.y*.5,0.,1.);
    }
  }
  if(kind==5)c=texture2D(baseMap,vLocal.xy*.33).rgb*.45+vec3(.42,.407,.36);
  gl_FragColor=vec4(lit(c,n,p),1.);
  ${endFragment}
}`
const treeV=`
attribute vec4 root;
attribute vec4 info;
attribute vec4 shape;
attribute vec3 color;
uniform float seconds;
uniform float treeHeight;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vTint;
varying vec2 vUv;
void main(){
  vec3 p=position/treeHeight;
  vec2 spread=info.z*vec2(1.,shape.y);
  float twist=shape.z*p.y;
  vec2 axis=vec2(cos(twist),sin(twist));
  mat2 rotation=mat2(info.xy,vec2(-info.y,info.x))*mat2(axis,vec2(-axis.y,axis.x));
  vec2 crown=rotation*(p.xz*spread);
  vec2 drift=vec2(shape.x,shape.w*.24);
  float sway=pow(clamp(p.y,0.,1.3),2.);
  vec2 gust=vec2(sin(seconds*2.1+root.x*.17),cos(seconds*1.6+root.z*.16))*.35;
  vec2 plan=crown+drift*p.y+sway*gust*.034;
  vec3 world=root.xyz+vec3(plan.x,p.y,plan.y)*root.w;
  vec2 lateral=rotation*(normal.xz/spread);
  vN=normalize(vec3(lateral.x,normal.y-dot(lateral,drift),lateral.y));
  vTint=sqrt(abs(color))*info.w;
  vWorld=world;
  vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const treeF=`
uniform sampler2D baseMap;
uniform bool leaf;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vTint;
varying vec2 vUv;
${atmosphere}
void main(){
  vec4 texel=texture2D(baseMap,vUv);
  if(leaf && texel.a<.34)discard;
  gl_FragColor=vec4(lit(texel.rgb*vTint,vN,vWorld),1.);
  ${endFragment}
}`
const grassV=`
attribute float pointId;
attribute vec4 root;
attribute vec4 blade;
uniform float seconds;
varying vec3 pigment;
varying vec3 vWorld;
void main(){
  float i=pointId, part=floor(max(0.,i-16.)/6.), j=mod(max(0.,i-16.),6.);
  float side=mod(i,2.)*2.-1.;
  bool head=i>=16.;
  float t=head ? (blade.w>1.5?1.:.71+.016*part) : floor(i*.5)/7.;
  float a=blade.y, dry=blade.z;
  float fade=1.-smoothstep(10.,14.,distance(cameraPosition.xz,root.xz));
  float height=root.w*fade;
  vec2 wind=vec2(sin(root.x*.14+seconds*1.4),cos(root.z*.13+seconds*.94));
  vec2 lean=.39*vec2(cos(a),sin(a));
  float bend=.48+.21*sin(a);
  vec2 offset=(t*lean+t*t*wind*.41)*height;
  float reach=height*(t-.43*bend*t*t*t);
  float wide=blade.w>.5?.0012:blade.x*(1.-.94*pow(t,1.6));
  float twist=a+.96*t*sin(2.43*a);
  vec2 tip=vec2(cos(twist),sin(twist))*side*wide;
  if(head){
    vec2 axis=vec2(cos(a+part*2.39996),sin(a+part*2.39996));
    float radial=blade.w>1.5?.022:.013;
    float rise=blade.w>1.5?.007:.028;
    float along=j<2.?0.:(j>=4.?1.:.56);
    float thick=j>=2.&&j<4.?side*radial*.25:0.;
    tip=axis*radial*along+vec2(axis.y,-axis.x)*thick;
    reach+=rise*along;
  }
  tip*=fade;
  vWorld=root.xyz+vec3(offset.x+tip.x,reach,offset.y+tip.y);
  pigment=mix(vec3(.23,.36,.07),vec3(.50,.46,.26),dry)*(.29+.76*smoothstep(0.,.87,t));
  if(head)pigment=blade.w>2.5?vec3(.998,.78,.141):blade.w>1.5?vec3(.93,.78,.861):vec3(.798,.727,.5);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`
const grassF=`varying vec3 pigment; varying vec3 vWorld;
${atmosphere}
void main(){
  gl_FragColor=vec4(lit(pigment,vec3(0.,1.,0.),vWorld),1.);
  ${endFragment}
}`
const waterV=`
uniform float seconds;
varying vec3 vWorld;
void main(){
  vWorld=(modelMatrix*vec4(position,1.)).xyz;
  vWorld.y+=.063*sin(vWorld.x*.87+vWorld.z*.37+seconds*1.86)
            +.046*sin(vWorld.x*.53-vWorld.z*.69+seconds*2.18);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`
const waterF=`
uniform float seconds;
varying vec3 vWorld;
${atmosphere}
void main(){
  vec3 v=normalize(cameraPosition-vWorld);
  vec2 p=vWorld.xz;
  vec3 n=normalize(vec3(.09*cos(p.x*.87+p.y*.37+seconds*1.86),1.,.08*cos(p.x*.53-p.y*.69+seconds*2.18)));
  float glint=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.59,.86,.34)))),28.);
  vec3 c=mix(vec3(.045,.19,.22),vec3(.44,.60,.69),pow(1.-max(0.,dot(v,n)),3.))+.24*glint;
  gl_FragColor=vec4(lit(c,n,vWorld),1.);
  ${endFragment}
}`

export async function threeBackend(canvas) {
  if (!canvas.getContext('webgl2',{alpha:false,antialias:true}))throw new Error('Three.js lane needs WebGL2.')
  const renderer=new T.WebGLRenderer({canvas,context:canvas.getContext('webgl2')})
  renderer.setPixelRatio(1)
  renderer.setSize(width,height,false)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.outputColorSpace=T.SRGBColorSpace
  const owned=new Set()
  const track=x=>(owned.add(x),x)
  function release(x){owned.delete(x);x.dispose()}
  function dispose() {
    for(const x of owned)x.dispose()
    owned.clear()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  try {
    const scene=new T.Scene()
    scene.background=new T.Color('#b6cfde')
    const loader=new T.TextureLoader()
    const maps=new Map()
    const names=['gravel','sward','strata','scrub','silt','woven','cladding','roof','basalt',...species.flatMap(n=>[n+'-leaf',n+'-bark'])]
    // Load original texture files even though this adapter has simpler lighting.
    await Promise.all(names.map(async name=>{
      const tex=track(await loader.loadAsync('./coast/'+name+'.webp'))
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.colorSpace=T.SRGBColorSpace
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
      maps.set(name,tex)
    }))
    const mapNames=['sward','scrub','sward','sward','cladding','woven','strata','cladding','gravel','scrub','basalt','cladding','roof','basalt']
    const materials=mapNames.map((name,kind)=>track(new T.ShaderMaterial({
      uniforms:{baseMap:{value:maps.get(name)},alternate:{value:maps.get('strata')},kind:{value:kind}},
      vertexShader:envV,fragmentShader:envF,side:T.DoubleSide
    })))
    const world=await terrain()
    const dummy=new T.Object3D()
    const boat=new T.Group()
    const pivot=new T.Group()
    pivot.position.z=942
    boat.add(pivot)
    boat.position.z=-942
    scene.add(boat)
    const {heights,stands}=assemble(world,(geo,kind,instances)=>{
      track(geo)
      const parent=[4,5,11,12,13].includes(kind)?pivot:scene
      if(!instances){
        if(!geo.boundingSphere)geo.computeBoundingSphere()
        parent.add(new T.Mesh(geo,materials[kind]))
        return
      }
      const mesh=new T.InstancedMesh(geo,materials[kind],instances.length/8)
      mesh.frustumCulled=false
      for(let i=0;i<instances.length/8;i++){
        const k=i*8
        dummy.position.fromArray(instances,k)
        dummy.rotation.y=-instances[k+3]
        dummy.scale.fromArray(instances,k+4)
        dummy.updateMatrix()
        mesh.setMatrixAt(i,dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate=true
      parent.add(mesh)
    })
    const seconds={value:0}
    const inst=(geo,data,items)=>{
      const g=track(new T.InstancedBufferGeometry())
      if(geo.index)g.setIndex(geo.index)
      for(const [key,value] of Object.entries(geo.attributes))g.setAttribute(key,value)
      const interleaved=new T.InstancedInterleavedBuffer(data,items.length*4)
      for(let i=0;i<items.length;i++)g.setAttribute(items[i],new T.InterleavedBufferAttribute(interleaved,4,i*4))
      g.instanceCount=data.length/(items.length*4)
      return g
    }
    const batches=[]
    for(const name of species){
      const placements=stands[name]
      const p=recipe(name)
      const tree=growTree(p)
      const data=new Float32Array(placements.length*12)
      const meshes=[]
      for(const leaf of [false,true]){
        const geo=track(leaf?tree.foliage:tree.wood)
        const g=inst(geo,data,['root','info','shape'])
        const mat=track(new T.ShaderMaterial({
          uniforms:{seconds,treeHeight:{value:p.height},baseMap:{value:maps.get(name+(leaf?'-leaf':'-bark'))},leaf:{value:leaf}},
          vertexShader:treeV,fragmentShader:treeF,side:T.DoubleSide
        }))
        const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;scene.add(mesh);meshes.push(mesh)
      }
      batches.push({placements,data,meshes})
    }
    const frustum=new T.Frustum(),matrix=new T.Matrix4()
    const tileMap=new Map()
    function bladeBase(start,count){
      const g=track(new T.BufferGeometry())
      const index=[]
      for(let j=0;j<count-2;j++)index.push(j%2?j+1:j,j%2?j:j+1,j+2)
      g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
      g.setAttribute('pointId',new T.BufferAttribute(Float32Array.from({length:count},(_,i)=>i+start),1))
      g.setIndex(index)
      return g
    }
    const blade=bladeBase(0,16),flower=bladeBase(16,18*6)
    const grassMat=track(new T.ShaderMaterial({uniforms:{seconds},vertexShader:grassV,fragmentShader:grassF,side:T.DoubleSide}))
    function growGrassTile(east,north){
      const tile=growTile(east,north,heights)
      const meshes=[]
      for(const [name,base] of [['blades',blade],['flowers',flower]]) {
        if(!tile[name].length)continue
        const g=inst(base,Float32Array.from(tile[name]),['root','blade'])
        const mesh=new T.Mesh(g,grassMat);mesh.frustumCulled=false;scene.add(mesh);meshes.push(mesh)
      }
      return meshes
    }
    function updateGrass(p) {
      const east=Math.floor(p.x/3),north=Math.floor(-p.z/3)
      const keep=new Set()
      for(let i=east-5;i<=east+5;i++)for(let j=north-5;j<=north+5;j++){
        const x=(i+.5)*3,y=(j+.5)*3,key=i+','+j
        if(Math.hypot(p.x-x,p.z+y)>15)continue
        keep.add(key)
        if(!tileMap.has(key)){
          const ground=Math.max(heights.Meadow(x,y),heights.Headland(x,y),heights.Harbour(x,y))
          if(ground<6||p.y-ground>33)continue
          tileMap.set(key,growGrassTile(i,j))
        }
      }
      // Original Ridge retains invisible neighbour tiles while still in the 11×11 lattice.
      for(const [key,meshes] of tileMap){
        const [i,j]=key.split(',').map(Number)
        for(const mesh of meshes){
          mesh.visible=keep.has(key)
          if(Math.abs(i-east)>5||Math.abs(j-north)>5){scene.remove(mesh);release(mesh.geometry)}
        }
        if(Math.abs(i-east)>5||Math.abs(j-north)>5)tileMap.delete(key)
      }
    }
    const waterGeo=track(new T.PlaneGeometry(10700,10700,256,256))
    waterGeo.rotateX(-Math.PI/2)
    const sea=new T.Mesh(waterGeo,track(new T.ShaderMaterial({uniforms:{seconds},vertexShader:waterV,fragmentShader:waterF,side:T.DoubleSide})))
    sea.position.set(0,-.09,-1600)
    scene.add(sea)
    const camera=new T.PerspectiveCamera(50,width/height,near,far)
    const gl=renderer.getContext()
    return {
      driver:'Three.js WebGL2',
      adapter:{
        vendor:gl.getParameter(gl.VENDOR),
        renderer:gl.getParameter(gl.RENDERER),
        unmasked:gl.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) : null
      },
      barrier:'gl.finish, serialized completion (not GPU timestamp)',
      reset(){},
      frame(pose,t) {
        seconds.value=t
        applyPose(camera,pose)
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
        boat.rotation.x=.038*Math.sin(1.91*t)+.019*Math.sin(2.56*t)
        boat.position.y=.104*Math.sin(1.91*t)+.052*Math.sin(2.56*t)
        for(const {placements,data,meshes} of batches) {
          let count=0
          for(const tree of placements)if(frustum.intersectsSphere(tree.bounds))data.set(tree.transform,count++*12)
          for(const mesh of meshes){
            mesh.geometry.instanceCount=count
            mesh.geometry.attributes.root.data.needsUpdate=true
          }
        }
        updateGrass(camera.position)
        renderer.render(scene,camera)
        gl.finish()
        if(gl.isContextLost())throw new Error('WebGL context lost.')
      },
      dispose
    }
  }catch(e){dispose();throw e}
}
