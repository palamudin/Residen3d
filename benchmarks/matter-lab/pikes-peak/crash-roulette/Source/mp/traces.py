"""Wheel heat on asphalt and packed loose gravel. No changes to the tyre solver."""
from pathlib import Path
import json

def apply(s):
    def patch(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    patch(' function mark(c,g){',Path('mp/rubber.js').read_text()+' function mark(c,g){')
    patch('if(c.off||!mode||!c.grounded','if(c.off||(!mode&&g)||!c.grounded')
    patch('   if(ds<1e-5||Math.abs(a)>6.15+ds)continue;', '''   if(!mode){
    rubber(c,w,patch,a,b,u,v,ds,patch?.heading??(c.yaw+(w.steer||0)));continue
   }
   if(ds<1e-5||Math.abs(a)>6.15+ds)continue;''')
    patch(' function sample(s,x,g){\n  if(!mode||Math.abs(x)>6.25)', ' function sample(s,x,g,film=false){\n  if((!mode&&(!film||g))||Math.abs(x)>6.25)')
    patch('   if(!mode)return;\n   if(salt!==serial','   if(!mode&&g)return;\n   if(salt!==serial')
    # Ensure returning from a dry gravel session cannot leave neutral slots
    # pointing at an old material in the moving window.
    patch('if(mode)add(layer,row);','if(mode||!g)add(layer,row);')
    patch('!seq||bank<1||bank>13','!seq||bank>13')
    patch('if(b<1||b>13||r<(b===1?0:-32)', 'if(b>13||r<(b===1?0:-32)')
    patch('if(coating.mode)stampRoad(', 'if(coating.mode||!gravel)stampRoad(')
    patch("   $('freshSkin').disabled=!coating.mode;", "   $('freshSkin').disabled=!coating.mode&&flag;")
    patch('      if(coating.mode){\n       const stroke=', '''      if(!coating.mode&&!gravel&&side<4.7){
       const rubber=coating.sample(s,fx,false,true);
       const amount=smooth(.012,.66,rubber)*(.27+.46*rubber)*(.93+.21*dust);
       red=lerp(red,18+rock*.13,amount);green=lerp(green,18+rock*.13,amount);
       blue=lerp(blue,19+rock*.14,amount)
      }
      if(coating.mode){
       const stroke=''')
    j=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[j:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    edit(' let m=mat4x4f(vec4f(lu.wz,ru.wz)', ''' let resolve=1.-smoothstep(.020,.085,max(foot.x,.60*foot.y));
 let attenuation=edgeWeight(q.x)*(1.-smoothstep(141.,164.,abs(q.y+roadOrigin()-C.extra.x)));
 return samplePress(lu,ru,ld,rd,t,20.,resolve)*attenuation;
}
fn samplePress(lu:vec4f,ru:vec4f,ld:vec4f,rd:vec4f,t:vec2f,rate:f32,weight:f32)->vec3f{
 let m=mat4x4f(vec4f(lu.wz,ru.wz)''')
    edit('dot(pressSlope(t.x)*m,by)*20.', 'dot(pressSlope(t.x)*m,by)*rate')
    edit(''' let resolve=1.-smoothstep(.020,.085,max(foot.x,.60*foot.y));
 let attenuation=edgeWeight(q.x)*(1.-smoothstep(141.,164.,abs(q.y+roadOrigin()-C.extra.x)));
 let pressure=mix(bilinear,clamp(value,lo,hi),resolve);''',' let pressure=mix(bilinear,clamp(value,lo,hi),weight);')
    edit('return vec3f(pressure,grad*gate)*attenuation;', 'return vec3f(pressure,grad*gate);')
    edit('fn skinLift(x:f32',Path('mp/gravel-cut.wgsl').read_text()+'fn skinLift(x:f32')
    edit(' let contact=line*live;let fin=web*',''' let contact=line*live;
 if(C.wx.x<.5){return vec3f(0.,0.,contact*intact);}
 let fin=web*''')
    edit('let phase=vec2f(x*20.37,fract(localS)*19.+abs(x)*3.82+crust*.19)+chip;', """let shoulder=abs(x);
 let y=fract(localS)*18.+shoulder*6.9+select(0.,.29,x>0.)+.19*crust;
 let phase=vec2f(x*20.37+.115*sign(x),y)+chip;""")
    edit('let ridgeHeight=ridge*coverage;',"""let fin=mix(.24,1.,smoothstep(.018,.060,shoulder));
 let ridgeHeight=ridge*coverage*vec2f(.71,fin);""")
    edit('let gradient=sign(cell)*(3.*edge*(1.-edge)/blur)*coverage;', 'let gradient=sign(cell)*(3.*edge*(1.-edge)/blur)*coverage*vec2f(.71,fin);')
    edit('vec2f(3.82*sign(x),19.)*gradient.y', 'vec2f(6.9*sign(x),18.)*gradient.y')
    edit('let fidelity=imprint*smoothstep(.19,.59,crust*.48+wear*.32+grain*.20);','let fidelity=imprint*smoothstep(.27,.61,crust*.43+wear*.41+grain*.16);')
    edit('  let dif=p-C.body.xyz;',Path('mp/scuff.wgsl').read_text()+'  let dif=p-C.body.xyz;')
    return s[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+s[j+n:]
