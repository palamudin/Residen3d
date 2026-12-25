"""Transfer Camp Mlaska 19 rainfall, wet stone and coastal gusts to the mountain."""
import json

def apply(s):
    def patch(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)

    # Keep gravel and impact random streams intact. Share noise, routing,
    # cockpit attenuation and pause handling with the driver's existing bus.
    patch('      this.lastImpact=0;', '''      this.rainRoof=layer('bandpass',3870,.81);
      this.washPan=ctx.createStereoPanner();this.washPan.connect(bus);
      this.archWash=layer('bandpass',1440,.75,noise,this.washPan);
      this.lastImpact=0;''')
    patch('      let left=0,right=0,scrub=0,looseWork=0;', '''      const cover=typeof coating==='undefined'?0:coating.mode;
      const rain=cover===1?.92:cover===2?.78:cover===4&&gravel?.21:0;
      const liquid=cover===1?625:cover===2?42:cover===4?65:0;
      const soften=cover===1?.69:cover===2?.45:cover===4?.36:cover?.23:1;
      let left=0,right=0,scrub=0,looseWork=0,lWash=0,rWash=0;''')
    patch('''        if(!(w.load>0))continue;
        const grit=clamp(w.grit??car.grit??0);''','''        if(w.lost||!(w.load>0))continue;
        const dose=clamp((w.layer||0)*liquid)*(1-.66*clamp(w.sweep||0));
        const wash=dose*Math.min(1.5,Math.sqrt(w.load/3250))*.25;
        if(w.x<0)lWash+=wash;else rWash+=wash;
        const grit=clamp(w.grit??car.grit??0);''')
    patch('''      const spray=ground*clamp(Math.sqrt(looseWork/125000));
      const roll=material*motion, rush=roll+.45*spray;''','''      const spray=ground*soften*clamp(Math.sqrt(looseWork/125000));
      const roll=material*motion*soften, rush=roll+.45*spray;
      const wash=ground?clamp(lWash+rWash):0, mud=cover===4;
      set(this.rainRoof.gain,rain*(.043+.007*Math.sin(t*2.8)+.004*Math.cos(t*5.1)),.19);
      set(this.rainRoof.hz,(inCar?1960:3350)+480*motion,.13);
      set(this.washPan.pan,.71*(rWash-lWash)/(.1+rWash+lWash),.08);
      set(this.archWash.gain,wash*motion*(.17+.08*slide),wash?.055:.029);
      set(this.archWash.hz,(mud?460:cover===2?890:1450)*(1+.56*motion),.125);''')
    patch('.038*slide**2*(1-dirt)', '.038*slide**2*(1-dirt)*soften')

    j=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[j:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)

    # World-space rain hits from Mlaska 19. Reduce the high frequency ring
    # first when the projection is too small to resolve in a chase camera.
    edit(w[w.index('// Adapted from Camp Mlaska 14.'):w.index('fn frostTint')],'''// Camp Mlaska 19. The smaller rings travel in a second rotated grid.
fn coveRand(q:vec2f)->vec3f{
 var p=fract(q.xyx*vec3f(.1031,.1030,.0973));
 p+=dot(p,p.yxz+33.33);
 return fract((p.xxy+p.yxx)*p.zyx);
}
fn coveRing(p:vec2f,clock:f32)->vec3f{
 let cell=floor(p);
 let cycle=clock+coveRand(cell).z;
 let seed=coveRand(cell+vec2f(11.,29.)*floor(cycle));
 let age=fract(cycle);
 let delta=fract(p)-.5-(seed.xy-.5)*.50;
 let len=length(delta);
 let edge=len-.235*sqrt(age);
 let mask=(1.-smoothstep(.19,.25,len))*smoothstep(.0,.025,age)*(1.-age);
 let ring=mask*sin(185.*edge)*exp(-1220.*edge*edge);
 let splash=mask*(1.-smoothstep(.02,.16,age))*(1.-smoothstep(.0,.045,len));
 return vec3f(ring*delta/max(.001,len),splash);
}
fn rainNormal(p:vec2f,px:f32)->vec3f{
 let rain=C.wx.y;
 if(C.wx.x==3.||rain<.001||px>=.014){return vec3f(0.);}
 let t=C.eye.w;
 let a=coveRing(p*3.17,t*2.6);
 var b=vec3f(0.);
 if(px<.008){
  b=coveRing(vec2f(.8*p.x-.6*p.y,.6*p.x+.8*p.y)*5.79+71.,t*3.53)*(1.-smoothstep(.001,.008,px));
 }
 let slope=a.xy+.82*rain*vec2f(.8*b.x+.6*b.y,.8*b.y-.6*b.x);
 return vec3f(slope,a.z+b.z*rain)*rain*(1.-smoothstep(.002,.014,px));
}
''')
    edit('rainNormal(p.xz)*(1.-smoothstep(5.,19.,dist))*(1.-smoothstep(.003,.012,wetFoot))','rainNormal(p.xz,wetFoot)*(1.-smoothstep(6.,20.,dist))')
    edit('let canopy=tableLight(n).a;', 'let skyAccess=tableLight(n).a;')
    edit('let mirror=mix(cloud,vec3f(.043,.072,.068),.75*(1.-canopy)*smoothstep(.05,.55,1.-skyRay.y));','''var mirror=mix(cloud,vec3f(.043,.072,.068),.75*(1.-skyAccess)*smoothstep(.05,.55,1.-skyRay.y));
   if(C.tune.x>.5&&pooled>.10&&skyRay.y>-.23&&dist<36.){
    let elev=asin(clamp(skyRay.y,-1.,1.));
    let uvp=vec2f(.5+.15915494*atan2(skyRay.x,skyRay.z+1e-7),.5-.46*(elev-.45));
    let spread=vec2f(.0023,.0047)*(1.4-.70*pooled);
    let probe=.5*textureSampleLevel(canopy,sm,uvp,0.)+.25*(textureSampleLevel(canopy,sm,uvp+spread,0.)+textureSampleLevel(canopy,sm,uvp-spread,0.));
    let amount=smoothstep(.10,.71,pooled)*smoothstep(-.23,.01,skyRay.y)*(1.-smoothstep(1.21,1.5,elev))*(1.-smoothstep(15.,36.,dist));
    mirror=mix(mirror,cloud*(1.-sat(probe.a))+probe.rgb,amount);
   }''')
    edit('film*mirror*1.49+', 'film*mirror*1.49+drops.z*cloud*water*(.14+.37*pooled)+')

    # Camp's travelling gust projected onto the same axes as the grass.
    # A cheaper periodic polynomial replaces sin at the pine vertex count.
    edit('// Match pigment in the live crown', '''fn groveWind(root:vec3f,h:f32,seed:f32)->vec3f{
 let p=dot(root.xz,vec2f(.819,.574));
 let side=dot(root.xz,vec2f(-.574,.819));
 let t=C.eye.w;
 let gust=.56+.30*pineGust(.030*p-.063*t)+.14*pineGust(.062*p+.021*side-.131*t);
 let low=.031*p+.019*side-.167*t;
 let bend=.12+gust*(.53+.43*pineGust(low)+.19*pineGust(1.7*low-.13*t+.26*seed));
 let crosswind=.23*pineGust(.91*low+.04*seed)*gust;
 let motion=vec3f(.819,-.065,.574)*bend+vec3f(-.574,0.,.819)*crosswind;
 return motion*h*(.009+.005*C.wx.y)*(1.-.44*C.wx.w);
}
// Match pigment in the live crown''')
    for seed in ('tree.spin.w','fract(v.b.w)'):
        edit('''  let phase=dot(root.xz,vec2f(.013,.038))+.14*C.eye.w;
  let wind=vec3f(.0019,0.,-.00072)*h*(pineGust(phase)+.32*pineGust(2.31*phase+'''+seed+'''));''',
             '  let wind=groveWind(root,h,'+seed+');')
    edit(' let px=select(x,x-select(-2.,2.,az>0.),i>=6u);',''' if(C.tune.x>.5&&v.b.z>=0.){
  let tip=groveWind(v.a.xyz,v.a.w,fract(v.b.w))*(1.-uv.y);
  x+=dot(tip.xz,vec2f(dir.z,-dir.x))*.318309886/d2;
  y+=tip.y/dist;
 }
 let px=select(x,x-select(-2.,2.,az>0.),i>=6u);''')
    edit('let drift=vec2f(.86,.49)*(.17*wind','let drift=vec2f(.819,.574)*((.17+.05*C.wx.y)*wind')
    edit('let wind=vec2f(.86,.49)*(.135*gust','let wind=vec2f(.819,.574)*((.135+.04*C.wx.y)*gust')

    # Reuse the four faces and grit window. Adjacent facets must choose the
    # same edge radius, even where the last face wraps back to the first.
    edit(' let a=(f32(v/3u)+f32(corner))*1.570796+6.28*rnd.x;', ''' let edge=f32((v/3u+corner)%4u);
 let a=edge*1.570796+6.28*rnd.x;
 let shell=.74+.49*fract(.618*edge+grain*57.);''')
    edit('vec2f(cos(a),sin(a)*.74),.49*(rnd-.5),top','vec2f(cos(a),sin(a)*(.50+.39*rnd.x))*shell,.54*(rnd-.5),top')
    edit('shade*select(.41,1.39,top)*level.z','shade*select(.32+.17*shell,1.28+.23*rnd.x,top)*level.z')
    edit(' let color=gradeLight(select(v.tint,v.tint*vec3f(.47,.33,.24),C.wx.x==4.),n,1.-.84*exp(-foot*foot*1.61),light(v.p,vec3f(0,1,0)));',''' let vis=light(v.p,vec3f(0,1,0));
 let occlusion=1.-.84*exp(-foot*foot*1.61);
 var color=gradeLight(select(v.tint,v.tint*vec3f(.47,.33,.24),C.wx.x==4.),n,occlusion,vis);
 let wet=C.wx.z*(1.-sat(C.wx.w));
 if(wet>.01){
  let view=normalize(C.eye.xyz-v.p);
  let fres=.035+.31*pow(1.-sat(dot(view,n)),5.);
  let sparkle=pow(sat(dot(n,normalize(C.sun.xyz+view))),49.);
  color=mix(color,.68*color+occlusion*(vec3f(.11,.15,.18)*fres+.26*C.beam.rgb*vis*sparkle),wet);
 }''')
    # Four world-space depth bands instead of twelve triplanar hash probes
    # per output pixel. Match Mlaska's mass, drag, flutter and line profile.
    edit(w[w.index(' let flakes=select(0.,1.,snow);'):w.index('fn frostPatch')],''' let sleet=C.wx.x==2.;
 let time=C.eye.w;
 let uv=QUAD[v]*2.-1.;
 if(snow){
  let band=select(0u,1u,id>=460u)+select(0u,1u,id>=2460u)+select(0u,1u,id>=9510u);
  let lo=array<f32,4>(.72,2.47,5.23,10.37)[band];
  let hi=array<f32,4>(3.24,6.68,12.61,20.55)[band];
  let mass=array<f32,4>(.63,.18,.93,.42)[band];
  let diameter=.006+.012*mass;
  let fall=(.68+.97*mass)*(.91+.18*seed.y);
  let drag=.77+.22*(1.-mass);
  let breeze=.22*C.met.y;
  let velocity=vec3f(.819*breeze*drag,-fall,.574*breeze*drag);
  let gust=sin(time*1.71+3.9*mass)*breeze*.106;
  let drift=velocity*time+vec3f(.37,0.,-.83)*gust+vec3f(.026*sin(2.1*time+50.*seed.y),0.,0.);
  let box=hi*2.;
  let rel=(fract(seed+(drift-C.eye.xyz)/box+.5)-.5)*box;
  let z=length(rel);
  if(z>=hi||z<=lo||dot(rel,C.aim.xyz)<viewNear()){
   return Flurry(vec4f(2.,2.,1.,1.),uv,vec4f(0.));
  }
  let fade=smoothstep(lo,lo*1.24,z)*(1.-smoothstep(hi*.827,hi,z));
  let side=cross(velocity,C.aim.xyz);
  let dx=normalize(side+.0001*C.right.xyz);
  let dy=cross(C.aim.xyz,dx);
  let radius=diameter*(.35+.37*seed.x);
  let blur=.59*z*C.aim.w/540.;
  let width=sqrt(radius*radius+blur*blur);
  let span=length(side)*.0039*(.67+.43*seed.y);
  let q=uv*1.87;
  let offset=rel+dx*q.x*width+dy*q.y*(width+span);
  let density=select(C.wx.w,C.wx.y,sleet);
  let alpha=min(1.,density*radius/width)*fade*mix(1.,.52,smoothstep(5.,22.,z));
  let rgb=C.fill.rgb*2.23+C.beam.rgb*.42;
  return Flurry(relativeClip(offset),q,vec4f(rgb,-alpha));
 }
 let box=vec3f(40.,26.,40.);
 let wind=vec3f(1.1+seed.z,-select(11.,7.5,sleet)*(.73+.51*seed.y),.56);
 let relative=(fract(seed+(wind*time-C.eye.xyz)/box+.5)-.5)*box;
 let distance=length(relative);
 let axis=normalize(wind+.001*C.aim.xyz);
 let width=normalize(cross(axis,C.aim.xyz)+.0001*C.right.xyz);
 let scale=.61+.56*seed.z;
 let trail=select(.106,.048,sleet);
 let offset=relative+scale*(width*uv.x*.0043+axis*uv.y*trail);
 let fade=smoothstep(1.45,3.35,distance)*(1.-smoothstep(11.,19.5,distance))*(1.-smoothstep(10.,13.,abs(relative.y)));
 let opacity=.32*C.wx.y*fade;
 return Flurry(relativeClip(offset),uv,vec4f(vec3f(.71,.83,.95)*(.64+.36*seed.z),opacity));
}
@fragment fn precipitationFS(f:Flurry)->@location(0) vec4f{
 let r=dot(f.q,f.q);
 if(f.tint.w<0.){return vec4f(f.tint.rgb,-f.tint.w*exp(-1.68*r));}
 return vec4f(f.tint.rgb,f.tint.w*(1.-smoothstep(.02,1.,r)));
}
''')
    return s[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+s[j+n:]
