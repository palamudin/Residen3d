import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { transformRidgeGpu } from './graph/gpu-transform.mjs'
import { transformRidgeForest } from './graph/forest-transform.mjs'
import { transformRidgeGrass } from './graph/grass-transform.mjs'
import { transformRidgeLand } from './graph/land-transform.mjs'
import { transformTreeBake } from './showcase/tree-bake-transform.mjs'
const world=process.env.RESIDENT_WORLD_FIRE==='1'
const mud=world&&process.env.RESIDENT_WORLD_MUD==='1'
const ground='resident-world-ground',ocean='resident-showcase-ocean'
const fft=process.env.RESIDENT_SHOWCASE_FFT==='1'
const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}
const path=name=>fileURLToPath(new URL(name,import.meta.url))
const thirdParty={
  'Ridge-LICENSE.txt':'vendor/ridge/LICENSE',
  'Three-Math-LICENSE.txt':'graph/Three-Math-LICENSE.txt',
  'ProcThreeTree-LICENSE.txt':'node_modules/threejs-tree-gen/LICENSE',
  'Three-LICENSE.txt':'node_modules/three/LICENSE',
  ...(fft?{
    'Clearwater-LICENSE.txt':'vendor/clearwater/LICENSE',
    'Clearwater-cuda-webshader-LICENSE.txt':'vendor/clearwater/vendor/cuda-webshader/LICENSE',
    'Clearwater-NOTICES.md':'vendor/clearwater/THIRD_PARTY_NOTICES.md',
    'Clearwater-native-transport-LICENSE.txt':'vendor/clearwater/vendor/cuda-webshader/runtime/native-cuda/LICENSE',
    'Clearwater-native-transport-NOTICE.md':'vendor/clearwater/vendor/cuda-webshader/runtime/native-cuda/NOTICE.md'
  }:{}),
  ...(world?{'RealFireThreeJS-LICENSE.txt':'vendor/real-fire/LICENSE'}:{}),
  ...(mud?{'Mud-LICENSE.txt':'vendor/mud/LICENSE',
    'Mud-cuda-webshader-LICENSE.txt':'vendor/mud/vendor/cuda-webshader/LICENSE'}:{})
}
export default defineConfig({
  define:{__RESIDENT_FFT__:JSON.stringify(fft)},
  server:{headers,fs:{allow:[path('.'),path('../../dist/')]}},
  preview:{headers},
  optimizeDeps:{noDiscovery:true,include:['three','three/addons/loaders/GLTFLoader.js'],exclude:['threejs-tree-gen']},
  publicDir:'vendor/ridge/public',
  plugins:[{
    name:'resident-ridge-instrumented-gpu-entry',
    resolveId(id){if(id===ground)return mud?path('./world/mud-scene.mjs'):'\0'+ground;if(id===ocean)return fft?path('./showcase/ocean/fft-export.mjs'):'\0'+ocean},
    load(id){if(id==='\0'+ground||id==='\0'+ocean)return 'export default null'},
    transform(source,id) {
      if(id.replaceAll('\\','/').split('?')[0].endsWith('/threejs-tree-gen/src/impostor.js'))return transformTreeBake(source)
      // The separately playable stock application resolves gpu.js without this query
      // and uses the author's original source, including its original draw scheduler.
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/land.js?resident-bench'))
        return transformRidgeLand(source)
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/gpu.js?resident-bench'))
        return transformRidgeGpu(source)
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/forest.js?resident-bench'))
        return transformRidgeForest(source)
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/meadow.js?resident-bench'))
        return transformRidgeGrass(source)
    },
    configureServer(server){
      server.middlewares.use('/third-party',(req,res,next)=>{
        const filename=req.url?.split('?')[0].slice(1)
        if(!Object.hasOwn(thirdParty,filename))return next()
        for(const [key,value] of Object.entries(headers))res.setHeader(key,value)
        res.setHeader('Content-Type','text/plain; charset=utf-8')
        if(req.method==='HEAD')return res.end()
        res.end(readFileSync(path(thirdParty[filename])))
      })
    },
    generateBundle() {
      for(const [filename,source] of Object.entries(thirdParty))this.emitFile({type:'asset',
        fileName:'third-party/'+filename,source:readFileSync(path(source))})
    }
  }],
  build:{assetsInlineLimit:0,rollupOptions:{input:{landing:path('./index.html'),bench:path('./ridge-bench.html'),stock:path('./stock.html'),wingsuit:path('./wingsuit.html'),stream:path('./stream.html'),...(world?{world:path('./world.html')}:{})}}}
})
