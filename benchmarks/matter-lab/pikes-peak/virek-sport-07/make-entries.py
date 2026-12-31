from pathlib import Path
import json
m=json.loads(Path('release-payload/manifest.json').read_text())
template='''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>__TITLE__ · Sport 07</title>
<style>html,body{height:100%;margin:0;background:#101822;color:#e5eff7;font:16px system-ui}main{height:100%;display:grid;place-content:center;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:clamp(24px,5vw,46px);margin:0 0 18px}p{max-width:550px;color:#a6bfce}small{color:#7592a0}</style></head><body>
<main><h1>__TITLE__ · Sport 07</h1><p id="status">Preparing the updated Virek...</p><small>Repository checkout launcher · python build.py assembles a standalone offline</small></main>
<script>
(async ()=>{
 const m=__MANIFEST__,base='__BASE__';
 const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
 async function check(data,want){if(globalThis.crypto?.subtle&&hex(await crypto.subtle.digest('SHA-256',data))!==want)throw Error('Payload integrity check failed')}
 async function read(version,desc){
  const key='__sport'+version+'Parts';globalThis[key]=Array(desc.chunks);
  const load=i=>new Promise((ok,no)=>{
   const t=document.createElement('script');t.src=base+'sport'+version+'-payload/part'+String(i).padStart(2,'0')+'.js';
   t.onload=()=>{t.remove();ok()};t.onerror=()=>{t.remove();no(Error('Missing Sport '+version+' chunk '+i))};document.head.append(t);
  });
  for(let j=0;j<desc.chunks;j+=4)await Promise.all(Array.from({length:Math.min(4,desc.chunks-j)},(_,k)=>load(j+k)));
  const bytes=globalThis[key].map(p=>Uint8Array.from(atob(p),c=>c.charCodeAt(0)));delete globalThis[key];
  if(bytes.reduce((s,b)=>s+b.length,0)!==desc.gzipBytes)throw Error('Payload length mismatch');
  const blob=new Blob(bytes);await check(await blob.arrayBuffer(),desc.gzipSHA256);
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
 }
 try{
  const prev=await read('06',m.base);await check(new TextEncoder().encode(prev),m.basePP);
  const lines=prev.split('\\n'),patch=JSON.parse(await read('07',m));
  for(const [i,j,newLines] of patch.reverse())lines.splice(i,j-i,...newLines);
  let html=lines.join('\\n');
  const cr=__CR__;
  if(cr)html=html.replace('<title>Pikes Peak','<title>Crash Roulette').replace("const rrLanding='home';","const rrLanding='roulette';");
  await check(new TextEncoder().encode(html),cr?m.crSHA256:m.ppSHA256);
  document.open();document.write(html);document.close();
 }catch(e){document.getElementById('status').textContent='Sport 07 could not load. Keep sport06-payload and sport07-payload in the checkout or run python build.py. '+e.message}
})();
</script></body></html>'''
for name,base,cr in [('repo-index.html','',False),('repo-cr.html','../',True),('repo-pp-copy.html','../',False)]:
 Path(name).write_text(template.replace('__TITLE__','Crash Roulette' if cr else 'Pikes Peak').replace('__MANIFEST__',json.dumps(m,separators=(',',':'))).replace('__BASE__',base).replace('__CR__',str(cr).lower()))
