// Local, dependency-free viewer. Only the player and its named asset bank are exposed.
'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const player=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
const marker=/^const assets=(.+);$/m
const refs=JSON.parse(player.match(marker)[1])
const files=new Map()
for(const [key,ref] of Object.entries(refs)){
 if(key==='sim')continue
 if(!/^[a-z]+$/.test(key)||ref.src!=='bank/'+key+'.bin')throw Error('Invalid asset '+key)
 const file=path.join(__dirname,ref.src)
 if(!fs.statSync(file).isFile())throw Error('Missing '+ref.src)
 files.set('/'+ref.src,file)
}
const name='Camp-Mlaska-12.1.html'
function portable(){
 const data={}
 for(const [key,ref] of Object.entries(refs)){
   data[key]=key==='sim'?ref:fs.readFileSync(files.get('/'+ref.src)).toString('base64')
 }
 return player.replace(marker,()=>('const assets='+JSON.stringify(data)+';'))
}
// Build the lightweight offline file without unpacking all 15 inputs at once.
// The normal static player selects the equivalent path on a touch device.
function phonePortable(){
 const {gzipSync,gunzipSync}=require('node:zlib')
 const convert=require('./phone-assets.js')
 const data={}
 for(const [key,ref] of Object.entries(refs)){
   if(key==='sim'){data.sim=ref;continue}
   if(['near','far','island','arbor'].includes(key))continue
   const packed=fs.readFileSync(files.get('/'+ref.src))
   const raw=gunzipSync(packed)
   const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)
   const reduced=convert(key,bytes)
   data[key]=(reduced===bytes?packed:gzipSync(new Uint8Array(reduced),{level:7})).toString('base64')
 }
 return player.replace('const ML_PACK_PHONE=false','const ML_PACK_PHONE=true')
   .replace(marker,()=>('const assets='+JSON.stringify(data)+';'))
}
if(process.argv.includes('--phone')){
 const phone='Camp-Mlaska-12.1-Phone.html'
 fs.writeFileSync(path.join(__dirname,phone),phonePortable())
 console.log('Created '+phone)
 process.exit(0)
}
if(process.argv.includes('--pack')){
 fs.writeFileSync(path.join(__dirname,name),portable())
 console.log('Created '+name)
 process.exit(0)
}
const server=http.createServer((req,res)=>{
 const uri=req.url.split('?')[0]
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end()}
 const page=uri==='/'||uri==='/index.html'
 const download=uri==='/'+name
 const file=files.get(uri)
 if(!page&&!download&&!file){res.writeHead(404);return res.end()}
 if(download)res.setHeader('Content-Disposition','attachment; filename="'+name+'"')
 res.writeHead(200,{'Content-Type':file?'application/octet-stream':'text/html; charset=utf-8',
   'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'})
 if(req.method==='HEAD')return res.end()
 if(file)return fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 res.end(download?portable():player)
})
server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/'
 console.log('Open '+url+'   Press Ctrl+C to stop.')
 console.log('Save the offline edition at '+url+name)
 if(process.platform==='win32'&&!process.argv.includes('--quiet'))require('node:child_process').spawn('cmd.exe',['/c','start','',url],{windowsHide:true})
})
