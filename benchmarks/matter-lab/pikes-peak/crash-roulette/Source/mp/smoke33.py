"""Depth-matched wake reconstruction, fade screen-space leakage, shade overhead plumes."""
import json

def apply(s: str) -> str:
    i=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[i:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(w.count(a),a)
        w=w.replace(a,b)
    # Quarter-resolution moments were already clipped to the opaque surface at
    # each source ray. Reconstruct from that depth layer, including valid empty
    # taps. If no taps match, keep only safely foreground haze.
    edit('@fragment fn scatterFS(v:SkyV)->@location(0) vec4f{\nlet m=momentAt(v.uv);\nlet ray=eyeSlope(v.uv);\nlet stop=zView(v.uv);','''fn matched33(uv:vec2f,z:f32)->vec4f{
let dim=vec2i(textureDimensions(moments));
let p=uv*vec2f(dim)-.5;
let r=.095+z*.027;
var a=vec4f(0.);var b=vec4f(0.);var total=0.;
for(var i=0;i<4;i++){
let o=vec2i(i&1,i>>1);
let t=clamp(vec2i(floor(p))+o,vec2i(0),dim-1);
let d=zView((vec2f(t)+.5)/vec2f(dim));
let m=textureLoad(moments,t,0);
let w=mix(1.-fract(p),fract(p),vec2f(o));
let k=w.x*w.y;
let q=k*(1.-smoothstep(.4*r,1.8*r,abs(d-z)));
let h=m.w/max(.000001,m.x);
a+=q*m*(1.-smoothstep(.035,r,h-z));total+=q;
b+=k*m*(1.-smoothstep(.64*z,.96*z,h));
}
return mix(b,a/max(.00001,total),smoothstep(.0,.08,total));
}
@fragment fn scatterFS(v:SkyV)->@location(0) vec4f{
var m=momentAt(v.uv);
let ray=eyeSlope(v.uv);
let stop=zView(v.uv);
let grouped=C.wakeLo.x>1.5;
if(grouped&&m.x>.00012){m=matched33(v.uv,stop);}''')
    edit('let clip=1.-smoothstep(.025,.11+stop*.037,z-stop);','''if(grouped){shade*=smoothstep(.012,.22,m.x);}
let clip=select(1.-smoothstep(.025,.11+stop*.037,z-stop),1.,grouped);''')
    # Use the optical depth gradient in the projected sun direction. Preserve
    # the original driver visibility cone and skip extra reads at low angles.
    edit('let rim=(mass-block)/(.58+mass+block);','''var rim=(mass-block)/(.58+mass+block);
let high=smoothstep(.48,.95,-C.aim.y);
if(grouped&&high>.001){
let step33=toward*(.38/(C.aim.w*max(z,3.)));
let u=momentAt(v.uv+step33);
let v2=momentAt(v.uv-step33);
let up=u.x*(1.-smoothstep(.25,2.2,u.w/max(.0001,u.x)-stop));
let down=v2.x*(1.-smoothstep(.25,2.2,v2.w/max(.0001,v2.x)-stop));
rim=high*(down-up)/(.55+up+down+mass*.38);
tau*=1.+high*(.12+.14/(1.+mass));
}''')
    # Retain antialiasing and motion blur. Fade AO, contact shadows, sharpen
    # and reflection corrections under dense mist before premultiplied over.
    edit('var glow=vec3f(0);var adj=vec3f(0);var occ=0.;','let opaque33=c;\nvar glow=vec3f(0);var adj=vec3f(0);var occ=0.;')
    edit('let air=resolveMist(uv,center);\nc=c*(1.-air.a)+air.rgb;', '''let air=resolveMist(uv,center);
c=mix(c,opaque33,smoothstep(.43,.95,air.a))*(1.-air.a)+air.rgb;''')
    return s[:i]+json.dumps(w,ensure_ascii=False)+s[i+n:]
