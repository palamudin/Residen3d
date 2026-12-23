from pathlib import Path
from base64 import b64encode
folder=Path(__file__).resolve().parent
def r(n):return (folder/n).read_text()
src=folder/'src'
wg=(src/'terrain.wgsl').read_text().split('struct VS{')[0]
# Isolate the signed change display from lighting. Units are 5 mm / cell.
start=wg.index('if(mode==3){')
end=wg.index('if(mode==4){',start)
wg=wg[:start]+'''if(mode==3){
   if(side!=0){return vec3f(.15,.17,.2);}
   return mix(vec3f(.205,.225,.268),select(vec3f(.11,.65,1),vec3f(1,.55,.08),slope.w>0),sat(abs(slope.w)/8.0));
  }
  '''+wg[end:]
s=r('ui.html')+'\n<!--\n'+r('LICENSE-Resident.txt')+'\n-->\n'
s+='<script id="cache" type="text/wgsl">'+r('cache.wgsl')+'</script>\n'
s+='<script id="render" type="text/wgsl">'+wg+r('hits.wgsl')+'</script>\n'
s+='<script>\n"use strict";\n'+r('src/terrain.js')+r('gpu.js')+'\nconst wasm=Uint8Array.from(atob("'+b64encode((src/'ground.wasm').read_bytes()).decode()+'"),c=>c.charCodeAt(0));\n'+r('main.js')+'\n</script>\n</body></html>\n'
(folder/'index.html').write_text(s)
