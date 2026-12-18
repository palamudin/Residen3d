import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const base=path.dirname(fileURLToPath(import.meta.url))
const pins=JSON.parse(readFileSync(path.join(base,'pins.json'),'utf8'))
const source=path.join(base,'vendor'), world=path.join(source,'ProcThreeTree'), native=path.join(source,'treegen-native')
const work=path.join(base,'work')
const win=process.platform==='win32'
mkdirSync(source,{recursive:true}); mkdirSync(work,{recursive:true})

function run(exe,args,cwd,options={}){
  const r=spawnSync(exe,args,{cwd,stdio:'inherit',...options})
  if(r.error?.code==='ENOENT')throw Error('Required command not found: '+exe)
  if(r.error)throw r.error
  if(r.status!==0)throw Error(exe+' returned '+(r.status??r.signal))
}
function git(dir,args){
  const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'})
  return r.status===0?r.stdout.trim():null
}
function pin(dir,ref){
  mkdirSync(dir,{recursive:true})
  const head=existsSync(path.join(dir,'.git')) ? git(dir,['rev-parse','HEAD']):null
  if(head&&head!==ref.revision)throw Error('Unexpected existing checkout: '+dir+'; do not overwrite it')
  if(!head){
    run('git',['init'],dir);run('git',['fetch','--depth','1',ref.repo,ref.revision],dir)
    run('git',['checkout','--detach','FETCH_HEAD'],dir)
  }
  if(git(dir,['rev-parse','HEAD'])!==ref.revision||git(dir,['status','--porcelain','--untracked-files=no'])!=='')
    throw Error('The original tracked source is not a clean verified pin')
}
function deps(){
  const lock=readFileSync(path.join(world,'package-lock.json'))
  const stamp=path.join(world,'node_modules','.resident-reference-lock')
  const vite=path.join(world,'node_modules','vite','bin','vite.js')
  if(!existsSync(stamp)||!readFileSync(stamp).equals(lock)||!existsSync(vite)){
    if(win)run(process.env.ComSpec||'cmd.exe',['/d','/c','npm.cmd ci --ignore-scripts --no-audit --no-fund'],world)
    else run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],world)
    writeFileSync(stamp,lock)
  }
  return vite
}
const command=process.argv[2]||'--studio'
if(!['--studio','--verify','--setup-only'].includes(command))throw Error('Use --studio, --verify or --setup-only')
pin(world,pins.web)
const vite=deps()
if(command==='--studio'){
  const arg=process.argv.find(x=>x.startsWith('--port='))
  const port=arg?Number(arg.slice(7)):8767
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Use --port=PORT with a valid TCP port')
  // Original author UI, presets and source paths. Vite prints the actual available port.
  run(process.execPath,[vite,'--host','127.0.0.1','--port',String(port),...(arg?['--strictPort']:[])],world)
}else if(command==='--verify'){
  pin(native,pins.native)
  const build=path.join(work,'native')
  // Make a fresh reference nonce; we never reuse goldens from another author revision or case definition.
  const golden=mkdtempSync(path.join(work,'reference-'))
  const results=mkdtempSync(path.join(work,'result-'))
  const cases=pins.cases.map(name=>({name,species:name}))
  if(process.argv.includes('--max-map'))cases.push({name:'oak-4096',species:'English Oak',recipe:{detail:'closeup',seed:814,resolution:4096,barkResolution:4096}})
  const manifest=path.join(results,'cases.json')
  writeFileSync(manifest,JSON.stringify(cases,null,2)+'\n')
  const recipes=path.join(golden,'cases.json')
  writeFileSync(recipes,JSON.stringify(cases.map(c=>[c.name,'plant',{species:c.species,...c.recipe}]))+'\n')
  run(process.execPath,[path.join(native,'tools','golden.mjs'),'list:'+recipes],native,{
    env:{...process.env,TREEGEN:path.join(world,'src'),GOLDEN:golden}
  })
  const cmakeArgs=['-S',base,'-B',build,'-DCMAKE_BUILD_TYPE=Release','-DTREEGEN_NATIVE_SOURCE='+native]
  run('cmake',cmakeArgs,base)
  run('cmake',['--build',build,'--config','Release','--parallel'],base)
  const binaryName=win?'resident-tree-pack.exe':'resident-tree-pack'
  const candidate=[path.join(build,'Release',binaryName),path.join(build,binaryName)].find(existsSync)
  if(!candidate)throw Error('Native packet adapter not found after build')
  const dllPath=path.join(build,'treegen-original','Release')
  run(process.execPath,[path.join(base,'verify.mjs'),golden,results,candidate,manifest],base,{
    env:{...process.env,PATH:dllPath+path.delimiter+(process.env.PATH??'')}
  })
  run(process.execPath,[path.join(base,'verify-install.mjs'),path.join(world,'src'),golden,results],base)
  console.log('Evidence:',path.join(results,'summary.json'))
}else console.log('Original ProcThreeTree is pinned. Run --studio to open its untouched UI.')
