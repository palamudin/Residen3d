// Loopback only. Keep the shared Matter asset in one place.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
const {values:{port}}=parseArgs({options:{port:{type:'string',default:'8771'}}})
if(!/^\d+$/.test(port)||+port<1||+port>65535)throw Error('Expected --port 1–65535')
const files=new Map(['index.html','main.mjs','camera.mjs','gpu.mjs','bench.mjs','planet.wgsl','checkerboard.wgsl','style.css','matter-volume.bin']
  .map(name=>['/'+name,new URL('./'+name,import.meta.url)]))
for(const asset of ['ridge-flight/showcase/surface/matter-rocks.bin','pixel-work/dispatch.wgsl','pixel-work/pipeline.mjs'])
  files.set('/'+asset,new URL('../'+asset,import.meta.url))
const mime={html:'text/html',css:'text/css',mjs:'text/javascript',wgsl:'text/plain',bin:'application/octet-stream'}
const server=createServer(async (req,res)=>{
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
  const path=req.url.split('?')[0]
  const file=files.get(path==='/'?'/index.html':path)
  if(!file)return res.writeHead(404).end()
  try{
    const body=await readFile(file)
    res.writeHead(200,{'Content-Type':mime[file.pathname.split('.').pop()],'Content-Length':body.length,
      'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cache-Control':'no-store'})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(500).end('Missing local demo file')}
})
server.listen(+port,'127.0.0.1',()=>console.log('Residen3d planet    http://127.0.0.1:'+port+'/'))
