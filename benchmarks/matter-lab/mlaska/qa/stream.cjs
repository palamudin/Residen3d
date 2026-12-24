// Smoke-test the checked-in static player, the offline pack and loopback server.
'use strict'
const {spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {createInterface}=require('node:readline')
const {once}=require('node:events')
const root=path.resolve(__dirname,'..')
const bytes=name=>fs.readFileSync(path.join(root,name))
const digest=data=>createHash('sha256').update(data).digest('hex')
const packedName='Camp-Mlaska-12.1.html'
;(async()=>{
 const server=spawn(process.execPath,['serve.cjs','--quiet'],{cwd:root,stdio:['ignore','pipe','inherit']})
 try{
  const rl=createInterface({input:server.stdout})
  const [line]=await once(rl,'line')
  const url=line.split(' ')[1]
  const player=await (await fetch(url)).text()
  const marker=/^const assets=(.+);$/m
  assert.equal(player,bytes('index.html').toString('utf8'))
  const refs=JSON.parse(player.match(marker)[1])
  let count=0
  for(const [key,asset] of Object.entries(refs)){
   if(key==='sim')continue
   assert.equal(asset.src,'bank/'+key+'.bin')
   const res=await fetch(url+asset.src)
   assert.equal(res.status,200)
   const data=Buffer.from(await res.arrayBuffer())
   assert.equal(digest(data),digest(bytes(asset.src)))
   refs[key]=data.toString('base64')
   count++
  }
  assert.equal(count,15)
  assert.equal((await fetch(url+'solver.js')).status,404)
  assert.equal((await fetch(url+'bank/solver.bin')).status,404)
  assert.equal((await fetch(url+'index.html',{method:'POST'})).status,405)
  const sha=digest(player.replace(marker,()=>('const assets='+JSON.stringify(refs)+';')))
  const direct=await fetch(url+packedName)
  assert.equal(digest(Buffer.from(await direct.arrayBuffer())),sha)
  if(fs.existsSync(path.join(root,packedName)))assert.equal(digest(bytes(packedName)),sha)
  console.log(count+' asset requests verified. Standalone SHA-256 '+sha)
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
