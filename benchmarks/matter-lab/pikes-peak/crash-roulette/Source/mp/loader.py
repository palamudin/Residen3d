# Use four complete plates from the game, aligned even before any GPU exists.
import base64
loadQuad=quad.replace('id="menu','id="load').replace('surfaceQuad" hidden','surfaceQuad"')
patch('<div id="loader">','''<div id="loader">
 <div id="loadShot" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
 '''+loadQuad)
patch("const load=attachWipe(document.getElementById('loader'),v=>load.set(v));return load", """const load=surfaceHandle(document.getElementById('loader'),'load',()=>{});
 load.guides();window.addEventListener('resize',load.guides);return load""")
patch("mainSplit.set(loadSplit.value/100,.5)","mainSplit.set(...loadSplit.point)")
patch('</style></head>',use('loader.css')+'\n</style></head>')
if P('mp/plate3.avif').exists():
 def asset(k):return 'url(data:image/avif;base64,'+base64.b64encode(P('mp/plate%d.avif'%k).read_bytes()).decode()+')'
 for expr,k in [('--oldRoad:',2),('--poster:',3)]:
  i=s.index(expr+'url(data:image/avif')+len(expr)
  s=s[:i]+asset(k)+s[s.index(')',i)+1:]
 patch('#loadShot{--mud:var(--oldRoad);--deep:var(--poster)}','#loadShot{--mud:'+asset(0)+';--deep:'+asset(1)+'}')
