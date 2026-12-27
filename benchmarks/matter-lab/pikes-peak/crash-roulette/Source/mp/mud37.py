"""R37. Loose clay and its waterline, driven by the local pressure bank."""
import json

# x = clay elevation, y = free surface, zw = slope of the unresolved clods.
# Coordinate y is local to the 128 m page. clodField reincorporates the integer
# page origin before hashing, retaining small grains at the top of the climb.
PROFILE = """var<private> clayBase37:f32;
fn clay37(q:vec2f,pool:f32,cut:f32)->vec4f{
let c=clodField(q,vec2f(8,5),vec2f(0.));
let bank=max(0.,-cut);
let h=clayBase37+.016+.014*(.5-pool)+.010*c.x-.043*sat(cut)+(.099+.036*c.x)*bank;
return vec4f(h,.004+.008*pool,c.yz*(.010+.036*bank));
}
"""

# Use the same signed pressure as the tyres, then close the trench at the
# waterline. This branch also runs separately on each side of a passing front.
LIFT = """if(wx.x==4.){
let edge=edgeWeight(x);
if(edge<=0.){return 0.;}
let h=clay37(vec2f(x,s-roadOrigin()),sealedPool(x,s),cut/edge);
return edge*(max(h.x,h.y)-clayBase37);
}
"""

def apply(s):
    def replace(old,new):
        nonlocal s
        def escaped(code): return json.dumps(code)[1:-1]
        old=escaped(old)
        assert s.count(old)==1, old
        s=s.replace(old,escaped(new))

    replace('fn skinLift(',PROFILE+'fn skinLift(')
    sealed='if(wx.x==4.&&g<.5){return sealedLift(x,cut,sealedDepth(x,sealedPool(x,s)));}\n'
    replace(sealed,sealed+LIFT)

    # Include the underlying rock relief exactly once. Keep the free surface
    # independent of individual stones beneath opaque water. The coarse road
    # never samples the relief cache and leaves the private offset at zero.
    for bed in ('let bed=mix(t,h,near);','let bed=mix(-tread(x,s)*g,roadLayer(vec2f(x,s),g).w,closeUp(s)* (1.-smoothstep(4.9,6.25,abs(x))));'):
        replace(bed,bed+'clayBase37=bed;')
    marker='if(!useResident21()||g>0.){height=tread(f,s)*g;}'
    replace(marker,marker+'clayBase37=mix(-height,bed.w,near);')
    # Sample the up-sun bank as well as the trench wall. Water in the rut
    # is shaded at its own elevation, never using the submerged tread.
    replace('var filmFace=normalize(v.n);','var filmFace=normalize(v.n);var bankVis37=1.;')
    replace('var rut=RutRelief();','var rut=RutRelief();var clayBed37=vec4f(0.);var pool37=0.;')
    replace('ledge=rut.wall;high=rut.rim;',"""ledge=rut.wall;high=rut.rim;
if(mud&&!sealedMud){
pool37=sealedPool(acrossRoad,station);
clayBed37=clay37(v.a.xy,pool37,stroke/max(.001,coat));
}""")
    replace('let step=(stroke-skinSample(t.x,t.y))*depth-run*rise;',"""let hit37=skinSample(t.x,t.y);
var step=(stroke-hit37)*depth-run*rise;
if(mud&&!sealedMud){
let bank37=clayBase37+.016+.014*(.5-pool37)-.043*sat(hit37)+.099*max(0.,-hit37);
step=bank37-max(clayBed37.x,clayBed37.y)-run*rise;
}""")
    replace('vis*=1.-.68*wallShadow*rut.front*(1.-smoothstep(12.,20.,dist));',"""bankVis37=1.-.68*wallShadow*rut.front*(1.-smoothstep(12.,20.,dist));
vis*=bankVis37;""")
    replace('if(mud){\nlet pool=sealedPool(acrossRoad,station);',"""if(mud){
if(sealedMud){pool37=sealedPool(acrossRoad,station);}
let pool=pool37;""")
    # Resolve grit on the raised face using clay height in addition to
    # distance along the track so grains keep their size on steep banks.
    marker='let ridge=max(rut.bank,rut.rim);'
    replace(marker,marker+"""
var torn37=vec3f(0.);
if(!sealedMud&&resolve*ridge>.001&&clayBed37.x+.005>clayBed37.y){
let q37=v.a.xy+vec2f(.86*clayBed37.x,0.);
torn37=ridgeGrain(q37,vec2f(162,53),gritFX.xx*.21)*ridge*resolve;
}""")
    replace('let rise=select(.043,mix(depth-.00045,.031,smoothstep(-.104,.04,-stroke)),sealedMud);',"""let rise=select(.043+.056*smoothstep(.0,.036,-stroke),mix(depth-.00045,.031,smoothstep(-.104,.04,-stroke)),sealedMud);""")
    replace('let slope=axis*grade.x+tangent*grade.y;',"""let slope=axis*(grade.x-clayBed37.z)+tangent*(grade.y-clayBed37.w);""")
    replace('let run=trough+spill-residueFX;',"""let run=select(clayBed37.y-clayBed37.x-residueFX-.002*torn37.x,trough+spill-residueFX,sealedMud);""")
    marker='let tide=1.-smoothstep(.0,.0018+edgeFX,abs(run));'
    replace(marker,marker+"""
if(!sealedMud){
let shoulder37=1.-wetCover;
n=normalize(n-.00082*shoulder37*(axis*torn37.y+tangent*torn37.z));
let lip37=pow(sat(dot(n,normalize(L-ray))),92.);
sparkle+=shoulder37*(.22*tide+.25*glitter+.46*smoothstep(.23,.42,torn37.x))*lip37;
base*=1.+.35*torn37.x-.17*tide;
}""")
    replace('if(mud){base=mix(base,sedimentTint,cover);}',"""if(mud){
base=mix(base,sedimentTint,cover);
if(!sealedMud){
filmBreak*=1.-cover;stroke*=1.-cover;
}
}""")
    replace('vis=mix(vis,fluidVis,cover);','vis=mix(vis,fluidVis*select(1.,bankVis37,mud&&!sealedMud),cover);')
    return s
