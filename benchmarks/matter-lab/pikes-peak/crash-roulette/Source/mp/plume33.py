"""Grouped wake optics. Persist choices independently and include them in benchmark settings."""
import json

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,a[:75]
        s=s.replace(a,b)
    keys=['plumeDensity','plumeAO','plumeTint','plumeHigh']
    labels=['Plume density','Plume shading','Plume tint','Overhead boost']
    presets=[['Standard','Light · 75%','Thick · 125%','Heavy · 160%'],
             ['Natural','Soft','Deep','Off'],['Material','Cool','Warm','Neutral'],
             ['Standard','Off','Strong','Maximum']]
    panel='<h3 style="grid-column:1/-1;margin:8px 0 0">Grouped wake</h3>'
    for k,title,items in zip(keys,labels,presets):
        panel+='<label>'+title+'<select id="'+k+'">'+''.join(f'<option value="{n}">{t}</option>' for n,t in enumerate(items))+'</select></label>\n'
    i=s.index('   </div>',s.index('<select id="edgeMode">'))
    s=s[:i]+panel+s[i:]
    edit(' Object.assign(choices,effects);', """ Object.assign(choices,effects);
 const optics33=['plumeDensity','plumeAO','plumeTint','plumeHigh'];
 for(const k of optics33)choices[k]=k;""")
    edit("key==='dsr'?1:key==='dsrHz'?", "optics33.includes(key)?0:key==='dsr'?1:key==='dsrHz'?")
    edit("   $('wakeMode').disabled=air===0;", """   $('wakeMode').disabled=air===0;
   for(const k of optics33)$(k).disabled=!air||detail.wake!==2;""")
    edit('()=>graphics({...mode.values,dsr:', '()=>graphics({...Object.fromEntries(optics33.map(k=>[k,cam.graphics[k]])),...mode.values,dsr:')
    edit('uniformBytes=hubOffset+336', 'uniformBytes=hubOffset+352')
    edit(' function configure(g,online){', ''' let plumeKey33=-1;
 function configure(g,online){
  const d=g.plumeDensity|0,a=g.plumeAO|0,t=g.plumeTint|0,b=g.plumeHigh|0;
  const key33=d+4*a+16*t+64*b;
  if(key33!==plumeKey33){
   plumeKey33=key33;
   const optics=new Float32Array([[1,.75,1.25,1.6][d],[.16,.07,.29,0][a],t,[1,0,1.65,2.5][b]]);
   q.writeBuffer(constants,hubOffset+336,optics);
   q.writeBuffer(rearConstants,hubOffset+336,optics)
  }''')
    i=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[i:])
    def shader(a,b):
        nonlocal w
        assert w.count(a)==1,a[:75]
        w=w.replace(a,b)
    shader('beforeB:vec4f,waveData:vec4f,','beforeB:vec4f,waveData:vec4f,plume33:vec4f,')
    # Use extinction and the two existing lateral samples for ambient occlusion.
    # The neighbouring columns cannot darken the interior if behind the receiver.
    shader('if(grouped&&high>.001){','''var fill33=mass;
if(grouped&&high>.001){''')
    shader('tau*=1.+high*(.12+.14/(1.+mass));','''fill33=mix(mass,.5*mass+.25*(up+down),high);
tau*=1.+high*C.plume33.w*(.12+.14/(1.+mass));''')
    shader('let ambient=vec3f(.108,.132,.17)+C.fill.xyz*.082;', '''var ambient=vec3f(.108,.132,.17)+C.fill.xyz*.082;
if(grouped){
tau*=C.plume33.x;
ambient*=1.-C.plume33.y*fill33/(.72+fill33);
if(C.plume33.z==1.){reflectance*=vec3f(.89,.995,1.13);}
if(C.plume33.z==2.){reflectance*=vec3f(1.11,1.,.86);}
if(C.plume33.z==3.){reflectance=mix(reflectance,vec3f(dot(REC709,reflectance)),.62);}
}''')
    return s[:i]+json.dumps(w,ensure_ascii=False)+s[i+n:]
