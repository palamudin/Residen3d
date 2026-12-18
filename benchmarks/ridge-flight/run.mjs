import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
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
const sourceFiles=['acceptance.js','graph/bridge.mjs','graph/graph.wasm','graph/gpu-transform.mjs','main.js','native.js','pair.js','route.js','package-lock.json']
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
writeFileSync(path.join(cwd,'upstream-pin.generated.json'),JSON.stringify(identity,null,2)+'\n')
const enableWorldFire=process.argv.includes('--world-fire')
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
  const args=process.argv.includes('--build')?['build','--base=./']:['--host','127.0.0.1','--port',String(port),...(explicit?['--strictPort']:[])]
  if(enableWorldFire&&!process.argv.includes('--build'))console.log('Untimed world trial: append /world.html?quality=high to the printed URL.')
  run(process.execPath,[path.join(cwd,'node_modules','vite','bin','vite.js'),...args])
}
