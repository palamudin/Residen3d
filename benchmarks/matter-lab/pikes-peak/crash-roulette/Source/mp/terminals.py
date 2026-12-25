"""R12 guardrail terminals. Patch world and worker mesh identically."""
from pathlib import Path
import re,gzip,base64
def apply(s):
    path=Path(__file__).parent
    def use(name):return (path/('terminals-'+name+'.js')).read_text()
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    def skin(src):
        a=src.index(' function terminal(bits,bidx,r,end,f,right){')
        b=src.index(' // Associate low growth',a)
        src=src[:a]+use('mesh')+src[b:]
        at='const roadside=[buildRoadside(-1),buildRoadside(1)];'
        assert src.count(at)==1
        return src.replace(at,at+"""
// Append only. Collision and shader IDs for existing road furniture stay stable.
for(const o of roadsideAnchors.slice())if(o?.kind==='end'){
 o.ribbon=Array.from({length:29},()=>pinObstacle({s0:o.s0,x:o.x+o.side*.13,drop:0}))
}""")
    encoded=re.search('"terrainSource":"([^"]+)"',s)[1]
    worker=gzip.decompress(base64.b64decode(encoded)).decode()
    edit(encoded,base64.b64encode(gzip.compress(skin(worker).encode(),mtime=0)).decode())
    s=skin(s)
    edit("if(o.mass)o.bins.push(bins[i])","if(o.bins)o.bins.push(bins[i])")
    edit("if(kind==='end')obstacle.strength=21000;", "if(kind==='end')Object.assign(obstacle,{strength:21000,bins:[],stroke:0,startS:s0});")
    edit("  for(const j of [first,i])node(j).end=barrier('end',2*j,2*j,5.175,.122,-.31,.81)", """  const heads=[first,i].map(j=>node(j).end=barrier('end',2*j,2*j,5.175,.19,-.31,.81));
  heads.forEach((o,j)=>{o.drive=j?-1:1;o.mate=heads[1-j].id;o.run=2*(i-first)})""")
    edit(' function bendRail(ob,s,energy,ix){',use('feed')+' function bendRail(ob,s,energy,ix){')
    edit('if(!joint)continue;', 'if(!joint||joint.s0!==k)continue;')
    edit('if(!pole||pole.broken)continue;', 'if(!pole||pole.broken||pole.stroke)continue;')
    edit('road.yieldObstacle=(o,s,side,energy,ix=0,is=0,iy=0)=>{','''road.yieldObstacle=(o,s,side,energy,ix=0,is=0,iy=0,stroke=0)=>{
  if(stroke&&o.drive)return advance(o,stroke);
  if(o.stroke)return 0;''')
    edit('  treeGrid?.reset();\n  for(const [o,base] of moved){','''  treeGrid?.reset();
  road.strokes.clear();
  for(const [o,base] of moved){''')
    edit('   if(o.mass)reindex(o);','   if(o.mass)reindex(o);else if(o.drive)binHead(o);')
    edit('    post(c,ob,curve){',use('contact')+'    post(c,ob,curve){')
    edit('            if(abs(ob.s0-c.s)*denom>2.72)continue;', '''            if(abs(ob.s0-c.s)*denom>2.72)continue;
            if(ob.drive&&road.yieldObstacle){
              const patch=this.nose(c,ob,curve,pts);
              if(patch){hits.push(patch);continue}
              if(ob.stroke&&abs(c.s-ob.s0)*denom>1.25&&this.v[2]*ob.drive>=0)continue
            }''')
    edit('        if(ob?.strength>0&&road.yieldObstacle&&hit.before<0&&!hit.other){', '''        if(hit.head){
          // Finite work through a moving head, not the impulse of a fixed wall.
          const speed=max(0,-hit.before),entry=!ob.stroke;
          const force=43700+24500*smooth(9,17,ob.stroke);
          const startup=entry?min(72000,.13*hit.me*speed*speed):0;
          const work=startup+force*min(hit.gap,speed*h+.0003);
          hit.limit=hit.me*(speed-Math.sqrt(max(0,speed*speed-2*work/hit.me)));
          hit.goal=0;gap=0;hit.entry=startup
        }else if(ob?.strength>0&&road.yieldObstacle&&hit.before<0&&!hit.other){''')
    edit('        if((a.other||a.share)&&a.normal>.01&&!ob.broken){','''        if(a.head){
          if(a.normal<.001||ob.broken)continue;
          const spent=a.normal*max(0,closing-.5*a.normal/a.me);
          const dx=min(a.gap,h*closing+.0003);
          if(dx>0)road.yieldObstacle(ob,ob.s0,ob.side,spent,0,0,0,ob.stroke+dx/a.scale);
          // Resolve the initial shock immediately. Accumulate continued
          // panel work to avoid ticking small-dent damage every substep.
          if(this.anvil!==ob){this.anvil=ob;this.sheet=0}
          const bump=min(spent,a.entry);
          this.sheet+=(spent-bump)*.092;
          work=.68*bump;
          if(this.sheet>13000||ob.broken){work+=this.sheet;this.sheet=0}
        }else if((a.other||a.share)&&a.normal>.01&&!ob.broken){''')
    edit('const edge=at(r,rail?.a.x??entry?.end?.x??entry?.post?.x??sign*5.38,-(rail?.a.drop||0));',
         'const edge=at(rail?road(rail.a.s0):r,rail?.a.x??entry?.end?.x??entry?.post?.x??sign*5.38,-(rail?.a.drop||0));')
    edit('if(entry?.end)pole(entry.end,r,9,sign);','if(entry?.end)pole(entry.end,road(entry.end.s0),9,sign);')
    edit('at(road(k+2),rail.b.x,-rail.b.drop)','at(road(rail.b.s0),rail.b.x,-rail.b.drop)')
    edit("rail.start=j===first;", "rail.eaten=0;rail.start=j===first;")
    edit("if(z<ob.s0||z>ob.s1)continue;", """if(z<ob.s0||z>ob.s1)continue;
            if(ob.eaten&&(ob.eaten>0?z<ob.s0+ob.eaten:z>ob.s1+ob.eaten))continue;""")
    edit('  if(a[0]===67&&sample)', """  if(a[0]===87&&sample){
   if(a.length<13||a.length>1100||(a.length-5)%8)return;
   const v=new DataView(a.buffer,a.byteOffset,a.length);
   if(v.getUint32(1)!==round)return;
   for(let j=5;j<a.length;j+=8){
    const o=roadsideAnchors[v.getUint32(j)],s=v.getFloat32(j+4);
    if(o?.drive&&s>o.stroke&&s<=o.run)road.yieldObstacle(o,o.s0,o.side,0,0,0,0,s)
   }
   return
  }
  if(a[0]===67&&sample)""")
    edit('if(n!==round&&sample){tiles.reset();sample=null}', 'if(n!==round&&sample){road.resetObstacles();tiles.reset();sample=null}')
    edit('  let shortFrame,timedFrame,cache;' if '  let shortFrame,timedFrame,cache;' in s else '  let bytes,cache;',
         '  let railPacket;\n'+('  let shortFrame,timedFrame,cache;' if '  let shortFrame,timedFrame,cache;' in s else '  let bytes,cache;'))
    key='bytes??=frame();if(!link.send(p.id,bytes))continue;'
    edit(key,key+"""
   if(road.strokes.size&&(p.railRev!==road.railRev||clock%60===0)){
    if(!railPacket){
     railPacket=new Uint8Array(5+8*road.strokes.size);railPacket[0]=87;
     const v=new DataView(railPacket.buffer);v.setUint32(1,r.round);
     let j=5;for(const [id,s] of road.strokes){v.setUint32(j,id);v.setFloat32(j+4,s);j+=8}
    }
    if(link.send(p.id,railPacket))p.railRev=road.railRev
   }""")
    return s
