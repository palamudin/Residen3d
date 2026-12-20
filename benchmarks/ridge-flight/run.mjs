import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {fetchOriginal,launchOriginal} from './world/original-sources.mjs'
import {bakeOceanKernels} from './showcase/ocean/compile-fft.mjs'
import {prepareMudWorld} from './world/mud-source.mjs'
const cwd = path.dirname(fileURLToPath(import.meta.url))
const ridge = path.join(cwd,'vendor','ridge')
const rev = '30f8c61b7792fc2c0132566a1474a122bf1fc036'
const url = 'https://github.com/SamG-Coder/Ridge.git'
function run(exe,args,dir=cwd) {
  const r=spawnSync(exe,args,{cwd:dir,stdio:'inherit'})
  if (r.error) throw r.error
  if (r.status!==0) throw new Error(exe+' failed (exit '+r.status+')')
}
const revision = () => spawnSync('git',['rev-parse','HEAD'],{cwd:ridge,encoding:'utf8'}).stdout?.trim()
if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Install Node.js 24 LTS (including npm), then rerun.')
const reference=process.argv.find(v=>v.startsWith('--source='))
if(reference){
  if(process.argv.includes('--setup-only')){fetchOriginal(cwd,reference.slice(9),run);console.log('Exact author checkout ready; no renderer started.')}
  else launchOriginal(cwd,reference.slice(9),run)
  process.exit(0)
}
mkdirSync(ridge,{recursive:true})
if (revision()!==rev) {
  if (existsSync(path.join(ridge,'.git')) && revision()) throw new Error('Unexpected Ridge checkout; rename benchmarks/ridge-flight/vendor/ridge and retry. Nothing was overwritten.')
  run('git',['init'],ridge)
  run('git',['fetch','--depth','1',url,rev],ridge)
  run('git',['checkout','--detach','FETCH_HEAD'],ridge)
  if (revision()!==rev) throw new Error('Could not verify original Ridge commit.')
}
const git = args => {
  const out=spawnSync('git',args,{cwd:ridge,encoding:'utf8'})
  if(out.status!==0) throw new Error('Could not verify pristine Ridge source: '+out.stderr)
  return out.stdout
}
if(git(['status','--porcelain','--untracked-files=no']).trim()) throw new Error('The pinned Ridge checkout has local changes; rename vendor/ridge and rerun.')
const files=git(['ls-tree','-r','HEAD','--','src','public','index.html','package-lock.json']).trim().split('\n')
const manifestSha256=(content)=>createHash('sha256').update(content).digest('hex')
const sourceFiles=['acceptance.js','graph/bridge.mjs','graph/graph.wasm','graph/forest.wasm','graph/forest-bridge.mjs','graph/forest-transform.mjs','graph/grass.wasm','graph/grass-bridge.mjs','graph/grass-transform.mjs','graph/camera.wasm','graph/camera-stock.mjs','graph/camera-bridge.mjs','graph/gpu-transform.mjs','graph/land-transform.mjs','main.js','native.js','style.css','pair.js','route.js','package-lock.json','index.html','wingsuit.html','ridge-bench.html','flight/main.js','flight/title-scene.mjs','art/cloudsurf-lockup.svg','flight/load-tasks.mjs','flight/asset-fetch.mjs','flight/session.mjs','flight/ridge-benchmark.mjs','flight/coast-benchmark.mjs','flight/coast-benchmark-controls.json','flight/terrain.mjs','cloudsurf.css','flight/paired.mjs','flight/controller.mjs','flight/aerobatics.mjs','flight/surface-motion.mjs','flight/aero.mjs','flight/wind.mjs','flight/integrator.mjs','flight/live-input.mjs','flight/sensitivity.mjs','flight/pointer.mjs','flight/pitch-mode.mjs','flight/text-picker.mjs','flight/jetpack-instrument.mjs','flight/performance.mjs','flight/live-gpu-meter.mjs','flight/tape.mjs','flight/trace.mjs','flight/ridge-flight-controls.json','stream.html','stream/corpus.mjs','stream/main.mjs','stream/pool.mjs','stream/layout.mjs','stream/grass-worker.mjs','stream/worker-core.mjs','showcase/region.mjs','showcase/cells.mjs','showcase/surface/watershed.mjs','showcase/surface/rock-relief.mjs','showcase/surface/material-atlas.mjs','showcase/surface/material-shader.mjs','showcase/native.mjs','showcase/ridge.mjs','showcase/ridge-cull.mjs','showcase/ridge-materials.mjs','showcase/ridge-land-shader.mjs','showcase/ridge-region.mjs','showcase/launch-check.mjs','showcase/world-flight.mjs','showcase/surf-thermal.mjs','showcase/heat-field.mjs','showcase/heat-gpu.mjs','showcase/terrain.wgsl','showcase/shader-sources.mjs','showcase/weather.wgsl','showcase/cloud-field.mjs','showcase/cloud-gpu.mjs','showcase/cloud-march.mjs','showcase/cloud-underbase.mjs','showcase/cloud-kernel.wgsl','showcase/planting.mjs','showcase/plant-source.mjs','showcase/plant-packet.mjs','showcase/plant-worker.mjs','showcase/plant-mesh-source.mjs','showcase/author-atlas.mjs','showcase/atlas-readback.mjs','showcase/tree-bake-transform.mjs','vite.config.js','showcase/author-depth.wgsl','showcase/crown-light.mjs','showcase/forest-pages.mjs','showcase/forest-worker.mjs','showcase/plants-gpu.mjs','showcase/grass-patch.mjs','showcase/meadow-worker.mjs','showcase/meadow-layout.mjs','showcase/meadow-pool.mjs','showcase/meadow-worker-core.mjs','showcase/meadow-gpu.mjs','showcase/grade.mjs','showcase/lighting/transport.mjs','showcase/lighting/sample.wgsl','showcase/lighting/solver.wgsl','showcase/lighting/solver-gpu.mjs','showcase/lighting/worker.mjs','showcase/lighting/sun-frame.mjs','showcase/lighting/sun-gpu.mjs','showcase/lighting/sun-sample.wgsl','showcase/lighting/contact.wgsl','showcase/lighting/contact-out.wgsl','showcase/lighting/contact-gpu.mjs','showcase/review.mjs','showcase/review-path.mjs','showcase/engine-three/terrain-lane.mjs','showcase/engine-three/coast.mjs','showcase/engine-three/packets.mjs','showcase/ocean/compile-fft.mjs','showcase/ocean/fft-runtime.mjs','showcase/ocean/fft-driver.mjs','showcase/ocean/fft-export.mjs','showcase/ocean/surface.wgsl','showcase/ocean/weather-adapter.mjs']
sourceFiles.push('showcase/packed-crown.mjs','showcase/crown-mesh.mjs')
sourceFiles.push('showcase/ridge-distance.mjs','showcase/page-upload.mjs','showcase/meadow-tiles.mjs')
sourceFiles.push('flight/preflight.mjs','flight/after-frame.mjs','showcase/distance-stream.mjs','showcase/distance-worker.mjs')
sourceFiles.push('flight/target-120.mjs','showcase/cloud-support.mjs','showcase/crown-blocks.mjs','showcase/plant-batch.mjs')
sourceFiles.push('showcase/surface/shore-stones.mjs','showcase/surface/shore-stones.wgsl')
sourceFiles.push('showcase/surface/matter.wgsl','showcase/surface/matter-rocks.bin','showcase/surface/sand.mjs','showcase/surface/matter-sand.bin','showcase/ocean/shore-distance.mjs')
sourceFiles.push('showcase/weather.mjs','showcase/ocean/visibility.wgsl','showcase/ocean/height-solve.wgsl')
const identity={revision:rev,gitTreeEntries:files,gitTreeManifestSha256:manifestSha256(files.join('\n')),
  benchFiles:Object.fromEntries(sourceFiles.map(file=>[file,manifestSha256(readFileSync(path.join(cwd,file)))]))}
const packages=location=>JSON.parse(readFileSync(path.join(location,'package-lock.json'))).packages
const theirs=packages(ridge), ours=packages(cwd)
for(const name of ['three','threejs-tree-gen']){
  const id='node_modules/'+name
  for(const field of ['version','resolved','integrity']){
    if(!theirs[id]?.[field] || theirs[id][field]!==ours[id]?.[field])throw Error('Pinned upstream dependency mismatch: '+name+' '+field)
  }
}
const stock=readFileSync(path.join(ridge,'index.html'),'utf8')
const entry='src="./src/coast/main.js"'
if(stock.split(entry).length!==2)throw new Error('Expected one original Ridge entry point.')
// Only the module URL changes so assets still resolve as ./coast; the scene's code, inputs, settings and UI stay original.
writeFileSync(path.join(cwd,'stock.html'), stock.replace(entry,'src="./vendor/ridge/src/coast/main.js"'))
const target120=process.argv.includes('--target-120')
if(target120||process.argv.includes('--showcase-fft')){
  const clearwater=fetchOriginal(cwd,'water',run)
  const result=await bakeOceanKernels(clearwater,path.join(cwd,'showcase/ocean/kernels.generated.json'))
  identity.FFT={revision:'3bfdafc15ccc47ab664b67d14ebabb4e04ba8a07',
    kernelsSha256:manifestSha256(readFileSync(path.join(cwd,'showcase/ocean/kernels.generated.json'))),
    exactKernels:result.exact}
  process.env.RESIDENT_SHOWCASE_FFT='1'
  console.log('Showcase FFT: '+result.exact+' original kernels, one shared sun binding. No shore solver.')
}
identity.localRevision=spawnSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).stdout?.trim()??null
writeFileSync(path.join(cwd,'upstream-pin.generated.json'),JSON.stringify(identity,null,2)+'\n')
const enableWorldMud=process.argv.includes('--world-mud')
const enableWorldFire=enableWorldMud||process.argv.includes('--world-fire')
const originalFire=process.argv.includes('--fire-reference')
const fire=path.join(cwd,'vendor','real-fire')
if(enableWorldFire||originalFire){
  const expected='7a1f993a80726dd694d2384ee2dd3c24ada5682d'
  const read=argv=>spawnSync('git',argv,{cwd:fire,encoding:'utf8'})
  mkdirSync(fire,{recursive:true})
  const head=read(['rev-parse','--verify','HEAD'])
  if(!existsSync(path.join(fire,'.git'))||head.status!==0){
    run('git',['init'],fire)
    run('git',['fetch','--depth','1','https://github.com/SamG-Coder/RealFireThreeJS.git',expected],fire)
    run('git',['checkout','--detach','FETCH_HEAD'],fire)
  }
  const verified=read(['rev-parse','HEAD']), status=read(['status','--porcelain','--untracked-files=no'])
  if(verified.status!==0||verified.stdout.trim()!==expected||status.status!==0||status.stdout.trim())
    throw Error('Wrong or modified author RealFire checkout; rename vendor/real-fire and rerun')
  const fireLock=readFileSync(path.join(fire,'package-lock.json'))
  const fireStamp=path.join(fire,'node_modules','.resident-lock')
  const fireVite=path.join(fire,'node_modules','vite','bin','vite.js')
  if(!existsSync(fireStamp)||!readFileSync(fireStamp).equals(fireLock)||!existsSync(fireVite)){
    if(process.platform==='win32')run(process.env.ComSpec||'cmd.exe',['/d','/c','npm.cmd ci --ignore-scripts --no-audit --no-fund'],fire)
    else run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],fire)
    writeFileSync(fireStamp,fireLock)
  }
  if(originalFire){
    console.log('Open the printed RealFire URL with /?quality=high for the original author High profile.')
    run(process.execPath,[fireVite,'--host','127.0.0.1','--port','8768'],fire)
    process.exit(0)
  }
  process.env.RESIDENT_WORLD_FIRE='1'
}
if(enableWorldMud){
  const mud=fetchOriginal(cwd,'mud',run)
  const report=await prepareMudWorld(mud,path.join(cwd,'world'))
  process.env.RESIDENT_WORLD_MUD='1'
  console.log('Exact Mud kernels retained:',report.unalteredKernelCount)
}
const lock = readFileSync(path.join(cwd,'package-lock.json'))
const stamp = path.join(cwd,'node_modules','.resident-bench-lock')
if (!existsSync(stamp) || !readFileSync(stamp).equals(lock) || !existsSync(path.join(cwd,'node_modules','vite','bin','vite.js'))) {
  if (process.platform==='win32') run(process.env.ComSpec || 'cmd.exe',['/d','/c','npm.cmd ci --ignore-scripts --no-audit --no-fund'])
  else run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'])
  writeFileSync(stamp,lock)
}
if (process.argv.includes('--setup-only')) {
  console.log('Ready: no browser or renderer launched.')
} else {
  const explicit=process.argv.find(a=>a.startsWith('--port='))
  const port=explicit ? Number(explicit.slice(7)) : 8765
  if(!Number.isInteger(port)||port<1||port>65535) throw new Error('Use --port=PORT with a valid TCP port.')
  const preview=process.argv.includes('--preview')
  if(preview&&!existsSync(path.join(cwd,'dist','stream.html')))throw Error('Build first with --build, then start --preview.')
  const args=process.argv.includes('--build')?['build','--base=./']:[...(preview?['preview']:[]),'--host','127.0.0.1','--port',String(port),...(explicit?['--strictPort']:[])]
  if(target120&&!process.argv.includes('--build')){
    const route='/wingsuit.html?profile=120'+(process.argv.includes('--benchmark')?'&menu=benchmark':'')
    args.push('--open',route)
    console.log('Cloudsurf 120 FPS target · '+route)
  }
  if(!process.argv.includes('--build'))console.log('Open the printed local address for Cloudsurf. Use ?menu=benchmark for timed flights, ?showcase=1 for the coast, or /ridge-bench.html for the archived Ridge tool.')
  if(enableWorldFire&&!process.argv.includes('--build'))console.log('Untimed world trial: append /world.html?quality=high to the printed URL.')
  run(process.execPath,[path.join(cwd,'node_modules','vite','bin','vite.js'),...args])
}
