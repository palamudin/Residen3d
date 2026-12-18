// Exact independently launchable author controls. This deliberately doesn't
// fetch the author's entire catalogue or rebundle original demonstration assets.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
export const originalSources=Object.freeze({
  mud:{repo:'Mud',pin:'3e440e034ce74adcdd35e0850c00fc0e4548a1bb',dir:'mud'},
  sand:{repo:'SandDune',pin:'4b646d815ad50b71de97073ce86b98fb7638ce9f',dir:'sand-dune'},
  water:{repo:'clearwater',pin:'3bfdafc15ccc47ab664b67d14ebabb4e04ba8a07',dir:'clearwater'},
})
export function fetchOriginal(root,source,run){
  const entry=originalSources[source]
  if(!entry)throw Error('Use --source=sand, --source=mud or --source=water')
  const work=path.join(root,'vendor',entry.dir)
  const git=args=>spawnSync('git',args,{cwd:work,encoding:'utf8'})
  mkdirSync(work,{recursive:true})
  const prior=git(['rev-parse','--verify','HEAD'])
  if(!existsSync(path.join(work,'.git'))||prior.status!==0){
    run('git',['init'],work)
    run('git',['config','core.autocrlf','false'],work)
    run('git',['fetch','--depth','1','https://github.com/SamG-Coder/'+entry.repo+'.git',entry.pin],work)
    run('git',['checkout','--detach','FETCH_HEAD'],work)
  }
  const rev=git(['rev-parse','HEAD']),status=git(['status','--porcelain','--untracked-files=no'])
  if(rev.status!==0||rev.stdout.trim()!==entry.pin||status.status!==0||status.stdout.trim())
    throw Error('Wrong or changed '+entry.repo+' checkout; rename '+work+' and rerun. Nothing was overwritten.')
  return work
}
export function launchOriginal(root,source,run){
  const work=fetchOriginal(root,source,run)
  if(source==='sand'){
    const lock=readFileSync(path.join(work,'package-lock.json')),stamp=path.join(work,'node_modules','.resident-source-lock')
    const vite=path.join(work,'node_modules','vite','bin','vite.js')
    if(!existsSync(vite)||!existsSync(stamp)||!lock.equals(readFileSync(stamp))){
      if(process.platform==='win32')run(process.env.ComSpec||'cmd.exe',['/d','/c','npm.cmd ci --ignore-scripts --no-audit --no-fund'],work)
      else run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],work)
      writeFileSync(stamp,lock)
    }
    console.log('Original SandDune · Select fixed High under Wind & light; the authored default Auto may lower its rendering tier.')
    return run(process.execPath,[vite,'--host','127.0.0.1','--port','8769'],work)
  }
  if(source==='mud'){
    console.log('Original Mud · its authored highest setting is Fine (1280 × 832); simulation/material resolutions are independent.')
    return run(process.execPath,['scripts/serve.mjs'],work)
  }
  process.env.HOST='127.0.0.1'
  console.log('Original Clearwater · the highest original Resolution option is 1440p (2560 wide); the original independent weather and simulation controls stay intact.')
  return run(process.execPath,['scripts/serve.mjs'],work)
}
