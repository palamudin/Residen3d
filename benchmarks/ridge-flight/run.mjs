import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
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
  const args = process.argv.includes('--build') ? ['build','--base=./'] : ['--host','127.0.0.1','--port','8765','--strictPort']
  run(process.execPath,[path.join(cwd,'node_modules','vite','bin','vite.js'),...args])
}
