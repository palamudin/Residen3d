#!/usr/bin/env python3
"""Refit original browser cabin trim; clean painted pillar and material mapping."""
import argparse,json,pathlib
p=argparse.ArgumentParser(description=__doc__);p.add_argument('input',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('exterior',type=pathlib.Path);a=p.parse_args()
s=a.input.read_text()
def edit(x,y):
 global s
 assert s.count(x)==1,(x[:90],s.count(x));s=s.replace(x,y,1)
edit('function virekVertex22(v,kind) {','''// The old molding's nose sat 50–75 mm in front of the boxed post.
 // Taper only that return toward the door-side edge. Keep both joins fixed.
 function virekGarnish23(p){
  const [x,y,z]=p,d=Math.abs(x);
  const front=2.525-1.612*y;
  const out=Math.min(.737, .718-.350*(y-1.05)-1.68*Math.max(0,y-1.24));
  const rise=smooth(.970,1.100,y)*(1-smooth(1.340,1.393,y));
  const sweep=smooth(front-.148,front-.010,z);
  const move=Math.max(0,out-d)*.68*rise*sweep*smooth(.415,.476,d);
  return [x+Math.sign(x)*move,y,z-.23*move];
 }
 const virekSkin23=__VIREK_SKIN_FIT__;
 const virekKey23=v=>v.slice(0,3).map(p=>Math.round(p*10000)).join(',');
 function virekRelax23(v,mesh){
  const e=(mesh===329||mesh===330)&&virekSkin23[virekKey23(v)];
  if(!e)return v;
  const n=Vnorm(Vadd(v.slice(3,6),e.slice(3,6)));
  const a=[v[0]+e[0],v[1]+e[1],v[2]+e[2],...n];a.skin=v.skin;return a;
 }
 function virekVertex22(v,kind,mesh=0) {
 const forward=(q)=>mesh===83?virekGarnish23(virekFit22(q,kind)):virekFit22(q,kind);'''.replace('__VIREK_SKIN_FIT__',a.exterior.read_text().strip()))
edit('const q=virekFit22(v,kind), hit=kind||q[0]!==v[0]||q[2]!==v[2];','const q=forward(v), hit=kind||q[0]!==v[0]||q[2]!==v[2];')
edit('const A=virekFit22(a,kind),B=virekFit22(b,kind);','const A=forward(a),B=forward(b);')
edit('if(!fitCache)for(let i=0;i<vertices.length;i++)vertices[i]=virekVertex22(vertices[i],0);','''if(!fitCache)for(let i=0;i<vertices.length;i++){
     const v=vertices[i],r=virekRelax23(v,meshId);
     let p=virekVertex22(v,0,meshId);if(r!==v){const n=Vnorm(p.slice(3,6).map((q,j)=>q+r[j+3]-v[j+3]));const a=[p[0]+r[0]-v[0],p[1]+r[1]-v[1],p[2]+r[2]-v[2],...n];a.skin=p.skin;p=a;}
     vertices[i]=p;
    }''')
# Cabin UVs are positional projections in the browser, not a baked OBJ atlas.
# Use an oblique pillar grain axis, blending through the headlining and door
# returns based on normal and rest-space position. Leave gauges, glass and wheel alone.
old='let tex=vec2f(p.x+.44*p.z,p.y-.84*p.z);\nlet uv=select(tex,dial,wheel);'
new='''let baseUv=vec2f(p.x+.44*p.z,p.y-.84*p.z);
let trimFront=2.525-1.612*p.y;
let pillar=smoothstep(.93,1.04,p.y)*(1.-smoothstep(1.315,1.415,p.y))
 *smoothstep(.455,.54,abs(p.x))*smoothstep(trimFront-.19,trimFront-.01,p.z)
 *(1.-smoothstep(.55,.93,abs((transpose(B)*n0).y)));
let along=dot(p.yz,vec2f(.53,-.848));
let across=dot(vec2f(abs(p.x),p.z),vec2f(.94,.341));
let tex=mix(baseUv,vec2f(across,along),pillar);
let uv=select(tex,dial,wheel);'''
edit(old.replace('\n','\\n'),new.replace('\n','\\n'))
def wg(x,y):edit(x.replace('\n','\\n'),y.replace('\n','\\n'))
# Keep the pane ID through the blended-glass pass. This avoids switching
# the frit and dirt projection halfway across the now-wider glass.
edit('rest[o+9]=10+mat+8*w;', 'rest[o+9]=10+mat+8*w+(m===97?.125:0);')
wg('if(i.a.w==12.){return vec4f(0.,0.,-1.,1.);}', 'if(round(i.a.w)==12.){return vec4f(0.,0.,-1.,1.);}')
wg('let front=p.z>.332&&abs(p.x)<.679;', 'let front=abs(v.a.w-12.125)<.035;')
wg('let border=min(min(.681-abs(p.x)-.18*(p.y-1.017),1.39-p.y),p.y-1.007);',
   """let sideEdge=min(.715-.49*max(0.,p.y-1.083),.619+2.16*max(0.,p.y-1.005));
let roofEdge=sideEdge-85.*pow(max(0.,p.y-1.327),2.);
let border=min(min(roofEdge-abs(p.x),1.394-p.y),p.y-1.005);""")
wg('let frit=(1.-smoothstep(.006,.027,border))', 'let frit=(1.-smoothstep(.003,.013,border))')
edit('[1.368,.85,-.684,1.40,.35,.883, 0,0,2048,1216]','[1.456,.85,-.728,1.40,.35,.883, 0,0,2048,1216]')
wg('let axial=dot(rel.yz,vec2f(.37460659,-.92718385));','let axial=dot(rel.yz,vec2f(.44025261,-.89787395));')
wg('paint+=vec3f(.042,.045,.048)*piping*stitch;', 'paint+=vec3f(.042,.045,.048)*piping*stitch*(1.-pillar);')
s=s.replace('Virek 218 HT22','Virek 218 HT23')
a.output.write_text(s)
