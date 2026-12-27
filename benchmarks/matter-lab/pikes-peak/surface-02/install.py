"""Build Surface 02 from either byte-verified Surface 01 standalone."""
import sys,json
from pathlib import Path
src=Path(sys.argv[1]).read_text()
def once(t,a,b):
    assert t.count(a)==1,(a[:110],t.count(a))
    return t.replace(a,b,1)
def js(a,b):
 global src
 src=once(src,a,b)
line=next(l for l in src.splitlines() if l.startswith('const shader='))
wg=json.loads(line[len('const shader='):-1])
def gpu(a,b):
 global wg
 wg=once(wg,a,b)
# Separate damp porous material, the capillary edge and optically continuous free water.
# Keep it a display transfer from the exact same signed depth and pressure.
gpu('var<private> clayBase37:f32;', '''var<private> clayBase37:f32;
fn meniscus02(run:f32,stone:f32,crumb:f32,foot:f32)->f32{
 // Only peaks that rise through the water are exposed. A signed, sub-mm
 // height perturbation from existing mineral detail never paints a new puddle.
 let detail=1.-smoothstep(.018,.062,foot);
 let bump=.00067*(stone-.5)+.00037*clamp(crumb,-.5,.5);
 return run-bump*detail*(1.-smoothstep(.001,.004,abs(run)));
}
fn coverage02(line:f32,slope:f32)->f32{
 let halfPixel=max(.000025,.53*slope);
 return smoothstep(-halfPixel,halfPixel,line);
}''')
gpu('let sealedMud=mud&&driving&&g<.5;', '''let sealedMud=mud&&driving&&g<.5;
let contourMud=sharedMud01&&driving&&mud&&g>.5;''')
gpu('var rut=RutRelief();var clayBed37=vec4f(0.);var pool37=0.;',
    'var rut=RutRelief();var clayBed37=vec4f(0.);var pool37=0.;var pressure02=0.;')
gpu('clayBed37=clay37(v.a.xy,pool37,physicalPressure);',
    'pressure02=physicalPressure;clayBed37=clay37(v.a.xy,pool37,physicalPressure);')
gpu('var filmLight24=vec4f(0.);var cacheLight24=false;', 'var filmLight24=vec4f(0.);var cacheLight24=false;var damp02=0.;')
gpu('''if(sharedMud01&&!sealedMud){
 run=clayBed37.y-clayBed37.x;
 bed39.w*=1.-smoothstep(0.,.0014,run);
 let film=smoothstep(.0,.006,run);
 silt.y=film;
 silt.z=mix(.38,1.,film);
}
let edgeFX=.00069+min(.0039,.21*roadSpan);
wetCover=smoothstep(-edgeFX,edgeFX,run);
let tide=1.-smoothstep(.0,.0018+edgeFX,abs(run));''','''let edgeFX=.00069+min(.0039,.21*roadSpan);
var tide=0.;
if(contourMud){
 run=clayBed37.y-clayBed37.x;
 let line=meniscus02(run,sediment.x,.57*gritFX.x+rut.grain,roadSpan);
 // Resolve the zero crossing with a pixel footprint, not with metres of
 // softness in the water-depth channel. This stays stable at a grazing angle.
 let width=fwidth(line);
 wetCover=coverage02(line,width);
 let wick=.00095*(1.-.24*sat(pressure02)+.12*sat(-pressure02*4.));
 let wickingEdge=line+wick*edgeWeight(acrossRoad);
 damp02=coverage02(wickingEdge,width);
 tide=wetCover*(1.-coverage02(line-.00027,width));
 bed39.w*=1.-wetCover;
}else{
 wetCover=smoothstep(-edgeFX,edgeFX,run);
 tide=1.-smoothstep(.0,.0018+edgeFX,abs(run));
}''')
gpu('''if(driving&&mud){
water=top*zone.wx.z*silt.z*(1.-.44*filmBreak);
pooled=silt.y*water*(1.-filmBreak);
base*=1.-.14*glazeEdge;
}''','''if(driving&&mud){
if(contourMud){
 // Damp dirt absorbs light but does not become a smeared sky reflection.
 // Only the covered fraction below contributes the free-water specular layer.
 water=0.;pooled=0.;
 base*=mix(vec3f(1.),vec3f(.70,.68,.66),damp02);
 reflected*=1.-.36*damp02;
 sparkle*=1.-.21*damp02;
}else{
 water=top*zone.wx.z*silt.z*(1.-.44*filmBreak);
 pooled=silt.y*water*(1.-filmBreak);
 base*=1.-.14*glazeEdge;
}
}''')
gpu('''water=mix(vergeWater,water,coat);
pooled=mix(smoothstep(.57,.82,well)*vergeWater*.24,pooled,coat);''','''if(!contourMud){
 water=mix(vergeWater,water,coat);
 pooled=mix(smoothstep(.57,.82,well)*vergeWater*.24,pooled,coat);
}''')
# Treat minting and hard/soft water lighting as separate. Fade damp shading back
# into real column color on rocks, without reintroducing reflected spill.
gpu('''let mineral01=select(colours,colours*vec3f(.83,.77,.69),sharedMud01&&zone.g>.5&&zone.wx.x==4.);''','''let mineral01=select(colours,colours*vec3f(.83,.77,.69)*(1.-.29*damp02),sharedMud01&&zone.g>.5&&zone.wx.x==4.);''')
src=once(src,line,'const shader='+json.dumps(wg,separators=(',',':'))+';')
# Lite uses a signed attribute. Clamping to water depth first made a dry
# triangle interpolate into a partly water-covered tile.
js('v[9]=(m?m.water:0)*v[2];row.push(v);xs.push(x)','''v[9]=(m?m.margin:-.03)*v[2];row.push(v);xs.push(x)''')
js('return {solid:bed*edge,level:Math.max(bed,water)*edge,water:Math.max(0,water-bed)*edge,pack,loose,edge};',
'''return {solid:bed*edge,level:Math.max(bed,water)*edge,water:Math.max(0,water-bed)*edge,
  margin:(water-bed)*edge-.03*(1-edge),pack,loose,edge};''')
js('''   p.grip*=1-m.edge*(.11+.18*wet+.17*deep*speed+.09*rim-.14*m.pack*(1-wet));''',
'''   const wick=.00095*(1-.24*m.pack+.12*lim(m.loose*4))*m.edge;
   const damp=smooth(-wick-.00012,-Math.min(.00012,wick*.25),m.margin)*(1-wet);
   p.grip*=1-m.edge*(.11+.18*wet+.17*deep*speed+.09*rim-.14*m.pack*(1-wet)+.035*damp);''')
js('   const du=cy/det,dv=-by/det;\n   const left=', '''   const du=cy/det,dv=-by/det;
   let ax02=0,ay02=0,zx02=0,zy02=0;
   if(shared&&!terrain){
    const uy=-cx/det,vy=bx/det;
    ax02=(b[9]-a[9])*du+(c[9]-a[9])*dv;ay02=(b[9]-a[9])*uy+(c[9]-a[9])*vy;
    zx02=(b[2]-a[2])*du+(c[2]-a[2])*dv;zy02=(b[2]-a[2])*uy+(c[2]-a[2])*vy;
   }
   const left=''')
js('''        const mm=(a[9]*t+b[9]*u+c[9]*v)*d;
        const cover=smooth(.00005,.0016,mm),depth=smooth(0,.021,mm);
        const reflected=warm?76:53,glance=lim(.65-.55*iz);
        red=lerp(red*(.79-.09*pack),88+reflected*glance-19*depth,cover);
        green=lerp(green*(.78-.08*pack),63+(warm?43:57)*glance-11*depth,cover);
        blue=lerp(blue*(.77-.08*pack),47+(warm?24:72)*glance-6*depth,cover);''','''        const mm=(a[9]*t+b[9]*u+c[9]*v)*d;
        const edge=Math.max(.000025,.53*d*(Math.abs(ax02-mm*zx02)+Math.abs(ay02-mm*zy02)));
        const line=mm-.00031*lim(rock*.02,-1,1)*fine*(1-smooth(.001,.004,Math.abs(mm)));
        const wick=.00095*(1-.24*lim(stroke)+.12*lim(-stroke*4))*(1-smooth(5.45,5.95,side));
        const cover=smooth(-edge,edge,line),damp=smooth(-edge,edge,line+wick),depth=smooth(0,.021,mm);
        const reflected=warm?76:53,glance=lim(.65-.55*iz);
        red=lerp(red*(.9-.09*pack-.16*damp),88+reflected*glance-19*depth,cover);
        green=lerp(green*(.89-.08*pack-.17*damp),63+(warm?43:57)*glance-11*depth,cover);
        blue=lerp(blue*(.88-.08*pack-.18*damp),47+(warm?24:72)*glance-6*depth,cover);''')
js("revision:'Surface 01'","revision:'Surface 02'")
js("'pikes-surface-01-'+report.mode","'pikes-surface-02-'+report.mode")
Path(sys.argv[2]).write_text(src)
