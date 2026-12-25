"""Road support, local cambers and patch movement shared by the chassis and ribbon.
Only the rough districts are known. This is a deterministic synthesis, not a survey.
"""
import json

# Three spare words in the one-metre spine. No new buffers, per-frame uploads
# or changes to the centreline. Generate once, when the road is first needed.
profile = """
let rippleTable;
function roadProfiles(){
 if(rippleTable)return rippleTable;
 const p=rippleTable=new Float32Array(20200*3);
 for(let k=0;k<20200;k++){
  const s=k-24,upper=smooth(16660,16940,s);
  const boulder=smooth(17400,17580,s)*(1-smooth(19610,19680,s));
  const cog=smooth(19350,19485,s)*(1-smooth(19610,19655,s));
  const i=Math.floor(s/43),d=s-(43*i+12+19*hash01(i,127)),r=2.9+3.4*hash01(i,333);
  const m=smooth(.29,.47,hash01(i,138))*(.51+.49*upper);
  const u=Math.abs(d)/r;
  const rise=m*(.009+.011*upper+.012*boulder+.014*cog)*(.64+.36*hash01(i,93));
  const seam=rise*(1-smooth(0,1,u)-.19*(1-smooth(0,.53,Math.abs(u-1.11))));
  const n=(w,t)=>valnoise((s+23.7*t)/w,t)-.5;
  const roll=n(18.1,6)*(.025+.012*upper)+n(7.92,8)*(.011+.011*upper);
  const top=roll+seam+n(3.54,11)*(.003+.004*upper);
  const hard=roll+.39*seam+n(5.27,14)*.018+n(2.34,15)*.007;
  p[3*k]=top;p[3*k+1]=hard;
  p[3*k+2]=.0028*n(10.8,31)+.0016*n(4.41,29)+seam*.087*(2*hash01(i,4)-1)
 }
 return p
}
function profileAt(s,x,gravel){
 if(Math.abs(x)>=5.1)return 0;
 const p=roadProfiles(),y=lim(s+24,1,20197),k=y|0,t=y-k,j=3*k,f=j+(gravel?1:0);
 const a=p[f-3]+x*p[j-1],b=p[f]+x*p[j+2],c=p[f+3]+x*p[j+5],d=p[f+6]+x*p[j+8];
 return (b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))*(1-smooth(3.5,5.1,Math.abs(x)))
}
"""

shader = """
fn frostPatch(s:f32)->vec4f{
 let id=i32(floor(s/43.));
 let d=s-(43.*f32(id)+12.+19.*sealedHash(vec2i(id,127)));
 let r=2.9+3.4*sealedHash(vec2i(id,333));
 let m=smoothstep(.29,.47,sealedHash(vec2i(id,138)))*mix(.51,1.,smoothstep(16660.,16940.,s));
 return vec4f(m,d,r,f32(id));
}
fn profileRow(k:u32)->vec2f{
 let a=spine[k];
 return vec2f(mix(a.pos.w,a.x.w,C.up.w),a.n.w);
}
fn profileAt(s:f32,x:f32)->vec3f{
 let y=clamp(s+24.,1.,20197.);
 let k=u32(y);let t=fract(y);
 let a=profileRow(k-1u);let b=profileRow(k);
 let c=profileRow(k+1u);let d=profileRow(k+2u);
 let h=vec4f(a.x,b.x,c.x,d.x);
 let m=vec4f(a.y,b.y,c.y,d.y);
 let w=pressBasis(t);
 let z=dot(h+x*m,w);
 let f=sat((abs(x)-3.5)/1.6);
 let r=1.-f*f*(3.-2.*f);
 return vec3f(z*r,dot(m,w)*r-3.75*f*(1.-f)*sign(x)*z,dot(h+x*m,pressSlope(t))*r);
}
fn profileNormal(n:vec3f,a:vec3f,g:vec3f)->vec3f{
 return normalize(n-n.y*(a*g.y+cross(n,a)*g.z));
}
"""

def apply(s):
    j=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[j:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)

    edit('fn patchVertex(',shader+'fn patchVertex(')
    edit(' let n=mix(a.n.xyz,b.n.xyz,f);',""" let lift=profileAt(s,x);
 let n=profileNormal(mix(a.n.xyz,b.n.xyz,f),mix(a.x.xyz,b.x.xyz,f),lift);""")
    edit('+bed*edgeWeight(x)+skinLift(x,s)', '+bed*edgeWeight(x)+skinLift(x,s)+lift.x')
    edit(' if(i.a.w==1.&&C.wx.x>.5){v.p.y+=skinLift(i.a.x,i.a.y);v.clip=worldClip(v.p);}',""" if(i.a.w==1.){
  let lift=profileAt(i.a.y,i.a.x);
  v.n=profileNormal(v.n,spine[u32(round(i.a.y+24.))].x.xyz,lift);
  v.p.y+=lift.x+skinLift(i.a.x,i.a.y);v.clip=worldClip(v.p);
 }""")
    edit(' let h=level.w-.012*abs(t.x)', ' let h=level.w+profileAt(t.y,t.x).x-.012*abs(t.x)')
    edit(' let pos=i.p-vec3f(0.,select(0.,.035,i.a.w==1.),0.);',""" var pos=i.p;
 if(i.a.w==1.){pos.y+=profileAt(i.a.y,i.a.x).x-.035;}""")

    s=s[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+s[j+n:]
    def js(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    js("make('shadowGeo',null,geo,'shadow',[0,42])","make('shadowGeo',null,geo,'shadow',[0,15,42])")
    js('const bedCells=32768,',profile+'const bedCells=32768,')
    js('return {cut,height:bed-d,grit,fines,','return {cut,height:bed-d+profileAt(s,x,gravel),grit,fines,')
    js('const gap=planeHeight(x)-depth+rise+softRadius','const gap=planeHeight(x)+profileAt(z,x,g)-depth+rise+softRadius')
    js('push(gap,p,r,Vnorm([-slope,1,0]),slope?', """const sx=(profileAt(z,x+.05,g)-profileAt(z,x-.05,g))*10;
            const sz=(profileAt(z+.05,x,g)-profileAt(z-.05,x,g))*10;
            push(gap,p,r,Vnorm([-slope-sx,1,-sz]),slope?""")
    js('const spine=new Float32Array(20200*12);','const spine=new Float32Array(20200*12),rp=roadProfiles();')
    js('spine.set([...r.p,0,...r.right,0,...Vnorm(cross3(r.right,r.d)),0],k*12)',
       'spine.set([...r.p,rp[3*k],...r.right,rp[3*k+1],...Vnorm(cross3(r.right,r.d)),rp[3*k+2]],k*12)')
    js('row.push(project(at(r,x,-.012*Math.abs(x)-depth+powder)', 'row.push(project(at(r,x,-.012*Math.abs(x)-depth+powder+profileAt(k,x,gravel))')
    js('if(close)for(let j=1;j<2*alongGrid;j++)section(k+j/alongGrid,road(k+j/alongGrid),true);',
       'if(close)for(let j=1;j<2*alongGrid;j++)section(k+j/alongGrid,road(k+j/alongGrid),true);else if(Math.abs(k-car.s)<70)section(k+1,road(k+1),false);')
    return s
