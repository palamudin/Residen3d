"""Use the signed weather history for both cut walls and deposited fines."""
import json
from pathlib import Path

def apply(s):
    j=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[j:])
    def replace(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    replace('fn skinLift(x:f32,s:f32)->f32{',Path('mp/relief-cover.wgsl').read_text()+'\nfn skinLift(x:f32,s:f32)->f32{')
    replace(' let minerals=C.apex.x>.5;', ' let minerals=C.apex.x>.5;\n var sediment=vec4f(.52,0.,0.,.56);')
    replace('  let big=rock.a;', '''  // Reuse the rotated, mip-filtered stone relief. Stay independent
  // of the sight-dependent parallax sample on the underlying asphalt.
  sediment=vec4f(rock.x,rock.gb-.5,rock.a)*.75+vec4f(chips.x,chips.gb-.5,chips.a)*.25;
  let big=rock.a;''')
    replace('  var silt=vec4f(0.);','  var silt=vec4f(0.);var filmBreak=0.;var glazeEdge=0.;')
    a=w.index('   stroke=skinSample(acrossRoad,station);')
    b=w.index('  }\n  if(coat<1.)',a)
    w=w[:a]+Path('mp/road-cover.wgsl').read_text()+w[b:]
    replace(' let ridge=smoothstep(.012,.32,-stroke);',' let ridge=smoothstep(.009,.139,-stroke);')
    replace(''' let veil=(eddies-.5)*.0026+(grain-.5)*.0014;
 let mass=smoothstep(.0006,.0093,h+veil);
 let hide=sat(.16+.82*mass+.11*ridge-.092*sweep)*road;
 let lens=smoothstep(.49,.86,pool+38.*veil+.17*sweep)*(1.-ridge)*road;
 let wet=sat(.44+.25*pool+.36*lens+.13*sweep-.29*ridge)*road;''',
    ''' let veil=((eddies-.5)*.0056+(grain-.5)*.00185)*smoothstep(.00045,.0029,h);
 let mass=smoothstep(.0042,.0060,h+veil);
 let hide=sat(.139+.849*mass+.19*ridge-.099*sweep)*road;
 let lens=smoothstep(.602,.732,pool-29.*veil+.12*sweep)*(1.-ridge)*road;
 let wet=sat(.38+.24*pool+.35*lens+.21*sweep-.26*ridge)*road;''')
    replace('  if(sealedMud){\n   water=top*C.wx.z*silt.z;\n   pooled=silt.y*water;', '''  if(driving&&mud){
   water=top*C.wx.z*silt.z*(1.-.44*filmBreak);
   pooled=silt.y*water*(1.-filmBreak);
   base*=1.-.14*glazeEdge;''')
    replace('let brushed=mix(n,normalize(v.n),pooled*.76);','let brushed=mix(n,normalize(v.n),pooled*select(.76,.57*(1.-filmBreak),mud));')
    replace('  if(driving&&mud){','''  if(driving&&C.wx.x==1.){
   water*=1.-.75*filmBreak;
   pooled*=1.-.93*filmBreak;
  }
  if(driving&&mud){''')
    # Lite rasterizes road triangles on the CPU. Use its filtered mineral
    # channels to carve the coating without adding texture reads per pixel.
    tail=s[j+n:]
    def lite(a,b):
        nonlocal tail
        assert tail.count(a)==1,(a,tail.count(a))
        tail=tail.replace(a,b)
    lite('const stroke=coating.sample(s,fx,gravel),pack=lim(stroke),wx=deep?3:coating.mode===6?2:coating.mode;',
         """const stroke=coating.sample(s,fx,gravel),wx=deep?3:coating.mode===6?2:coating.mode;
       const pack=(wx===3||wx===4)?lerp(lim(stroke),smooth(.054,.185,stroke),.51*fade):lim(stroke);""")
    lite('const body=smooth(.00045,.007,h),puddle=smooth(.009,.016,h),lip=lim(-stroke*1.43);',
         """const lip=smooth(.006,.135,-stroke);
        const film=h+(.0037*macro+.0019*dust*fade+.000023*rock-.0024*pack)*smooth(.00045,.0024,h);
        const width=.00094+.0023*(1-fade);
        const body=smooth(.0051-width,.0051+width,film),puddle=smooth(.009,.0115,h)*(1-lip);""")
    lite('const clay=rock*.18+18*macro+lip*23;', 'const clay=rock*.29+13*macro+lip*(15+12*dust)-9*pack;')
    return s[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+tail
