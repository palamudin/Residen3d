"""Use the same contact writer and placement stream for all backends."""
from pathlib import Path

def attach(s, seed):
    def patch(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    patch('function worldData(plantField=false){', Path('mp/capture.js').read_text()+'''
function worldData(plantField=false,proxyOnly=false){
 const writer=rockWriter();
''')
    patch(' const rand=mountainRandom();\n const meshes=',''' // Headless authority and Lite skip the GPU mesh construction.
 let state='''+seed+''';
 const rand=proxyOnly?()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296):mountainRandom();
 const meshes=''')
    patch('  let center=dem(X+128,Z+128),nearPatch=false;', '''  if(proxyOnly){
   meshes.push({x:X+128,z:Z+128,cat:0,buf:[]});continue
  }
  let center=dem(X+128,Z+128),nearPatch=false;''')
    patch('  rockFootprint(x,z,radius);','''  const start=a.length;
  if(!proxyOnly)rockFootprint(x,z,radius);''')
    patch('  for(let i=rock.length;i<prototype.length;i++)rand();','''  for(let i=rock.length;i<prototype.length;i++)rand();
  writer.capture(a,start,x,y,z,heading,tx,tz,false);
  if(proxyOnly){a.length=0;id.length=0}''')
    patch('   for(let i=0;i<rows.length;i++){','   if(!proxyOnly)for(let i=0;i<rows.length;i++){')
    patch('   for(const sign of [-1,1]){\n    //','   if(!proxyOnly)for(const sign of [-1,1]){\n    //')
    patch('    if(entry?.rail){','    if(!proxyOnly){\n    if(entry?.rail){')
    patch('    // Small chips at the shoulder.', '    }\n    // Small chips at the shoulder.')
    patch('  // Paired rally flags,','  if(proxyOnly)continue;\n  // Paired rally flags,')
    patch(' alpineRocks(meshes,plantField?stones:null,step,footing,vert);',' alpineRocks(meshes,plantField?stones:null,step,footing,vert,writer,proxyOnly);')
    patch(' return {meshes,plants,blocks,field:', ' return {meshes,plants,blocks,geology:writer.finish(),field:')
    patch('function alpineRocks(meshes,stones,step,footing,vert){','function alpineRocks(meshes,stones,step,footing,vert,writer,proxyOnly){')
    patch('   if(stones&&w>=.22)','''   writer.capture(a,start*10,x,y,z,angle,tiltX,tiltZ,true);
   if(proxyOnly){a.length=0;idx.length=0;return}
   if(stones&&w>=.22)''')
    return s
