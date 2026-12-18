import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
export default defineConfig({
  server:{ fs:{allow:[fileURLToPath(new URL('.',import.meta.url)),fileURLToPath(new URL('../../dist/',import.meta.url))]} },
  optimizeDeps:{noDiscovery:true,include:['three','three/addons/loaders/GLTFLoader.js','threejs-tree-gen']},
  publicDir:'vendor/ridge/public',
  plugins:[{
    name:'resident-ridge-adapter-exports',
    transform(source,id) {
      const file=id.split('?')[0].replaceAll('\\','/')
      if(file.endsWith('/vendor/ridge/src/coast/land.js')) return source+'\nexport { terrain };\n'
      if(file.endsWith('/vendor/ridge/src/coast/forest.js')) {
        const sig='export async function forest(gpu, stands) {', init='const frustum = new Frustum()'
        if(!source.includes(sig)||!source.includes(init))throw Error('Unexpected Ridge forest upstream; rerun verified setup.')
        return source.replace(sig,'export async function forest(gpu, stands, residentFrustum) {')
          .replace(init,'const frustum = residentFrustum ?? new Frustum()')
      }
      if(file.endsWith('/vendor/ridge/src/coast/gpu.js')) {
        const key='device, buffer, pipeline, texture, resize, draw,'
        if(!source.includes(key))throw Error('Unexpected Ridge GPU upstream; rerun verified setup.')
        return source.replace(key,'device, adapterInfo: adapter.info, buffer, pipeline, texture, resize, draw,')
      }
      if(file.endsWith('/vendor/ridge/src/coast/meadow.js')) return source+'\nexport { growTile };\n'
    }
  }],
  build:{assetsInlineLimit:0}
})
