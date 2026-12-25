// Request the two actual builds, including the server's automatic compression.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'..'),child=spawn(process.execPath,['server.cjs'],{cwd:dir,env:{...process.env,PORT:'0',TLS_KEY:'',TLS_CERT:''}});
child.stderr.pipe(process.stderr);
(async()=>{
 try{
  const base=String((await once(child.stdout,'data'))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const files=['Pikes-Peak-Residen3d.html','Pikes-Peak-Residen3d-R15.html'];
  let etag='';
  for(const [route,name] of [['/',files[0]],['/'+files[1]+'?v=15',files[1]],['/'+files[0]+'?roulette=watch',files[0]]]){
   const a=await fetch(base+route,{headers:{'If-None-Match':etag}});
   assert.equal(a.status,200);
   etag=a.headers.get('etag');
   const raw=Buffer.from(await a.arrayBuffer());
   assert(raw.equals(fs.readFileSync(path.join(dir,name))));
   assert.equal((await fetch(base+route,{headers:{'If-None-Match':etag}})).status,304);
   console.log('PASS',route,raw.length,'bytes and validated cache tag');
  }
 }finally{child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
