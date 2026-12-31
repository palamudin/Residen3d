from pathlib import Path
import json
m=json.loads(Path('release-payload/manifest.json').read_text())
template='''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>__TITLE__ · Sport 06</title>
<style>html,body{height:100%;margin:0;background:#101822;color:#e5eff7;font:16px system-ui}main{height:100%;display:grid;place-content:center;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:clamp(24px,5vw,46px);margin:0 0 18px}p{max-width:550px;color:#a6bfce}small{color:#7592a0}</style></head><body>
<main><h1>__TITLE__ · Sport 06</h1><p id="status">Preparing the updated Virek...</p><small>Repository checkout launcher · the standalone can be assembled offline with python build.py</small></main>
<script>
(async ()=>{
 const m=__MANIFEST__,base='__BASE__';
 function fail(e){document.getElementById('status').textContent='Sport 06 could not load. Keep the sport06-payload folder beside the repository launcher, or run python build.py to create the standalone. '+e.message}
 try{
  globalThis.__sport06Parts=Array(m.chunks);
  const load=i=>new Promise((ok,no)=>{
   const t=document.createElement('script');t.src=base+'part'+String(i).padStart(2,'0')+'.js';t.onload=()=>{t.remove();ok()};t.onerror=()=>{t.remove();no(Error('Payload chunk '+i+' missing'))};document.head.append(t);
  });
  for(let j=0;j<m.chunks;j+=4)await Promise.all(Array.from({length:Math.min(4,m.chunks-j)},(_,k)=>load(j+k)));
  const bytes=globalThis.__sport06Parts.map(p=>Uint8Array.from(atob(p),c=>c.charCodeAt(0)));delete globalThis.__sport06Parts;
  if(bytes.reduce((s,b)=>s+b.length,0)!==m.gzipBytes)throw Error('Payload length mismatch');
  const blob=new Blob(bytes);
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  if(globalThis.crypto?.subtle&&hex(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))!==m.gzipSHA256)throw Error('Payload integrity check failed');
  let html=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const cr=__CR__;
  if(cr)html=html.replace('<title>Pikes Peak','<title>Crash Roulette').replace("const rrLanding='home';","const rrLanding='roulette';");
  if(globalThis.crypto?.subtle&&hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html)))!==(cr?m.crSHA256:m.ppSHA256))throw Error('Standalone integrity check failed');
  document.open();document.write(html);document.close();
 }catch(e){fail(e)}
})();
</script></body></html>'''
for p,base,cr in [('repo-index.html','sport06-payload/',False),('repo-cr.html','../sport06-payload/',True),('repo-pp-copy.html','../sport06-payload/',False)]:
 Path(p).write_text(template.replace('__TITLE__','Crash Roulette' if cr else 'Pikes Peak').replace('__MANIFEST__',json.dumps(m,separators=(',',':'))).replace('__BASE__',base).replace('__CR__',str(cr).lower()))
