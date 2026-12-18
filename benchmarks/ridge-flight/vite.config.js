import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { transformRidgeGpu } from './graph/gpu-transform.mjs'
import { transformRidgeForest } from './graph/forest-transform.mjs'
import { transformRidgeGrass } from './graph/grass-transform.mjs'
import { transformTreeBake } from './showcase/tree-bake-transform.mjs'
const world=process.env.RESIDENT_WORLD_FIRE==='1'
const mud=world&&process.env.RESIDENT_WORLD_MUD==='1'
const ground='resident-world-ground',ocean='resident-showcase-ocean'
const fft=process.env.RESIDENT_SHOWCASE_FFT==='1'
const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}
const path=name=>fileURLToPath(new URL(name,import.meta.url))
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
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/gpu.js?resident-bench'))
        return transformRidgeGpu(source)
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/forest.js?resident-bench'))
        return transformRidgeForest(source)
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/meadow.js?resident-bench'))
        return transformRidgeGrass(source)
    },
    generateBundle() {
      const notice=(file,source)=>this.emitFile({type:'asset',fileName:'third-party/'+file+'-LICENSE.txt',source:readFileSync(path(source))})
      notice('Ridge','vendor/ridge/LICENSE')
      notice('Three-Math','graph/Three-Math-LICENSE.txt')
      notice('ProcThreeTree','node_modules/threejs-tree-gen/LICENSE')
      notice('Three','node_modules/three/LICENSE')
      if(fft){
        const native='vendor/clearwater/vendor/cuda-webshader/runtime/native-cuda/'
        notice('Clearwater','vendor/clearwater/LICENSE')
        notice('Clearwater-cuda-webshader','vendor/clearwater/vendor/cuda-webshader/LICENSE')
        notice('Clearwater-native-transport',native+'LICENSE')
        this.emitFile({type:'asset',fileName:'third-party/Clearwater-NOTICES.md',
          source:readFileSync(path('vendor/clearwater/THIRD_PARTY_NOTICES.md'))})
        this.emitFile({type:'asset',fileName:'third-party/Clearwater-native-transport-NOTICE.md',
          source:readFileSync(path(native+'NOTICE.md'))})
      }
      if(world)notice('RealFireThreeJS','vendor/real-fire/LICENSE')
      if(mud){notice('Mud','vendor/mud/LICENSE');notice('Mud-cuda-webshader','vendor/mud/vendor/cuda-webshader/LICENSE')}
    }
  }],
  build:{assetsInlineLimit:0,rollupOptions:{input:{bench:path('./index.html'),stock:path('./stock.html'),wingsuit:path('./wingsuit.html'),stream:path('./stream.html'),...(world?{world:path('./world.html')}:{})}}}
})
