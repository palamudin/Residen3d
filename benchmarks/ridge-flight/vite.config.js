import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { transformRidgeGpu } from './graph/gpu-transform.mjs'
const world=process.env.RESIDENT_WORLD_FIRE==='1'
const path=name=>fileURLToPath(new URL(name,import.meta.url))
export default defineConfig({
  server:{fs:{allow:[path('.'),path('../../dist/')]}},
  optimizeDeps:{noDiscovery:true,include:['three','three/addons/loaders/GLTFLoader.js','threejs-tree-gen']},
  publicDir:'vendor/ridge/public',
  plugins:[{
    name:'resident-ridge-instrumented-gpu-entry',
    transform(source,id) {
      // The separately playable stock application resolves gpu.js without this query
      // and uses the author's original source, including its original draw scheduler.
      if(id.replaceAll('\\','/').endsWith('/vendor/ridge/src/coast/gpu.js?resident-bench'))
        return transformRidgeGpu(source)
    },
    generateBundle() {
      if (world) this.emitFile({type:'asset',fileName:'third-party/RealFireThreeJS-LICENSE.txt',source:readFileSync(path('vendor/real-fire/LICENSE'))})
    }
  }],
  build:{assetsInlineLimit:0,rollupOptions:{input:{bench:path('./index.html'),stock:path('./stock.html'),...(world?{world:path('./world.html')}:{})}}}
})
