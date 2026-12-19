// Residen3d — explicit SDF solids and a radial procedural distance estimator.
// Coordinates are metres relative to the starting valley. Only a screen triangle
// is rasterized. All world surfaces are evaluated directly at ray positions.
struct Camera {
  eye: vec4f, look: vec4f, right: vec4f, up: vec4f,
  view: vec4f, scene: vec4f, flags: vec4f, padding: vec4f
}
@group(0) @binding(0) var<uniform> cam: Camera;
@group(0) @binding(1) var pigment: texture_2d<f32>;
@group(0) @binding(2) var material: texture_2d<f32>;
@group(0) @binding(3) var wrap: sampler;
@group(0) @binding(4) var density: texture_3d<f32>;
@group(0) @binding(5) var porphyry: texture_3d<f32>;
@group(0) @binding(8) var valleyMap: texture_2d<f32>;
override reuseTerrain:bool=false;
const extent=1024.;

@vertex fn vertex(@builtin(vertex_index) id:u32) -> @builtin(position) vec4f {
  return vec4f( f32(id & 1u)*4.-1., f32(id & 2u)*2.-1., 0., 1.);
}

const sun=vec3f(-.7881104,.503959,-.353003);
const center=vec3f(0.,-32000.,0.);
const sea=-65.;
const skyTint=vec3f(.48,.67,.89);
const air=vec3f(.29,.50,.83);

fn noise(q:vec3f)->f32{
  return textureSampleLevel(density,wrap,(q+vec3f(.5+cam.scene.x,.5,.5))*(1./128.),0.).r;
}
fn soft(q:vec3f)->f32{
  let t=fract(q);
  return noise(floor(q)+t*t*(3.-2.*t));
}
fn fb(p:vec3f)->f32{
  return .53*noise(p)+.27*noise(2.07*p.zxy+7.4)+.14*noise(4.35*p.yzx+10.3)+.06*noise(9.31*p);
}
fn altitude(p:vec3f)->f32{
  // Avoid subtracting 32 kilometres from another large float at the landing site.
  return (dot(p,p)+64000.*p.y)/(length(p-center)+32000.);
}
fn hash3(cell:vec2f)->vec3f{
  var q=fract(vec3f(cell.xyx)*vec3f(.1031,.103,.0973)+cam.scene.x*.0117);
  q+=dot(q,q.yzx+33.33);
  return fract((q.xxy+q.yzz)*q.zyx);
}
fn shapeBox(q:vec3f,b:vec3f,r:f32)->f32{
  let d=abs(q)-b;
  return length(max(d,vec3f(0.)))+min(max(d.x,max(d.y,d.z)),0.)-r;
}
fn smin(a:f32,b:f32,k:f32)->f32{
  let h=max(k-abs(a-b),0.)/k;
  return min(a,b)-.25*k*h*h;
}

// The asymmetric buttresses and eroded cap form a true opening under the arch.
fn arch(p:vec3f)->f32{
  var q=p-vec3f(17.,0.,-25.);
  q=vec3f(.90*q.x+.436*q.z,q.y,-.436*q.x+.90*q.z);
  let shear=.75*sin(q.y*.74+.29*q.z)+.16*cos(1.8*q.y+.6*q.x);
  q+=vec3f(.13*q.y-.6+.35*shear,-.08*q.x+.12*shear,.4*shear);
  let a=shapeBox(q-vec3f(6.,3.,0.),vec3f(2.9,5.3,3.7),1.1);
  let b=shapeBox(q-vec3f(-5.5,2.1,0.),vec3f(1.6,4.3,2.),1.5);
  let c=shapeBox(q-vec3f(.2,8.3,.7),vec3f(7.7,1.2,2.9),1.45);
  let cap=shapeBox(q-vec3f(3.2,10.7,.6),vec3f(3.25,.77,1.8),1.45);
  let raw=smin(smin(a,b,1.6),smin(c,cap,2.),2.1);
  let rough=.86*(noise(q*.45)-.5)+.22*(noise(q*2.2)-.5)+.05*(noise(q*8.)-.5);
  return (raw+rough)*.58;
}

// Each level has one deterministic rock candidate per cell. Its horizontal
// support fits inside that cell. Jitter, tilt and squash vary in world space.
fn stones(p:vec3f,h:f32,span:f32,foot:f32)->f32{
  let uv=vec2f(.853*p.x-.522*p.z,.522*p.x+.853*p.z)/span+span*.7;
  let key=floor(uv);
  let rnd=hash3(key+span);
  let cluster=select(1.,.08+.92*smoothstep(.28,.65,noise(vec3f(key.x,2.,key.y)*span*.061)),span>1.);
  let r=(.009+.259*rnd.z*rnd.z*rnd.z*cluster)*span;
  let xz=(fract(uv)-.5-(rnd.xy-.5)*(.91-2.29*r/span))*span;
  var q=vec3f(xz.x,h-r*(.04+.31*rnd.x),xz.y);
  q.y=q.y*(1.16+.43*rnd.y)+q.z*(rnd.y-.5)*.47+q.x*(rnd.x-.5)*.57;
  q.x*=1.+rnd.x*.44;
  let d=length(q)-r;
  let chips=(noise((p+span)*(.84/r))-.5)*.29*r;
  // A tiny candidate can sit next to a large one. Limit travel across
  // the cell edge by the empty margin plus a vertical clearance term.
  let edge=abs(fract(uv)-.5);
  let guard=max(h-.41*span,(.544-max(edge.x,edge.y))*span);
  return min((d+chips)*.62,max(max(guard*.83,foot*1.15),.14*span));
}

// Base radial displacement and curved, progressively smaller folds.
// World coordinates wrap at the noise lattice, without a latitude seam.
fn terrainTerms(q:vec3f,dist:f32,foot:f32)->vec2f{
  let range=length(q);
  let fast=cam.flags.z>.5;
  let outer=smoothstep(1800.,7400.,range);
  var continent=95.;
  var warp=0.;
  if range>16. {warp=(noise(q*.00042)-.5)*.48;}
  if outer>0. {
    let landmass=soft(q*.000103+7.36+warp)*.58+soft(q.zxy*.000194+4.3)*.24+
                 noise(q.yzx*.00051+warp)*.12+noise(q*.00137)*.06;
    continent=mix(95.,(landmass-.519)*6100.,outer);
  }
  let rise=smoothstep(570.,4300.,range);
  let base=continent*rise;
  // Each ridge term below lies between 0 and 1. The tail amplitude
  // bounds all remaining positive contributions independent of noise.
  let peak=rise*min(1.,max(0.,(continent+260.)/330.));
  let bend=(soft(q*.0031)-.5)*min(range*.55,285.);
  let shoulder=smoothstep(24.,450.,abs(q.x+bend)+.045*abs(q.z));
  let valley=1.-outer;
  var amp=peak*470.+shoulder*valley*49.;
  var height=base;
  var axis=q.zxy*.00053+vec3f(1.93,8.13,2.7)+warp;
  var period=1590.;
  let count=clamp(i32(cam.scene.z),3,10);
  for(var i=0;i<10;i++){
    if i>=count || amp<.012 || period<foot*1.6 { break; }
    // The bound is a step only. Never accept a coarse estimate as a hit
    // or use it to compute finite differences at the surface.
    if fast && dist-height>2.01*amp+130.+6.*foot {return vec2f(height+2.01*amp+88.,0.);}
    let ridge=1.-abs(soft(axis)*2.-1.);
    height+=amp*ridge*ridge;
    axis=axis.yzx*2.03+vec3f(3.7,6.1,1.);
    amp*=.49;
    period*=.4926;
  }
  // The dry valley flattens at the flight path, leaving room for stones.
  let slopes=smoothstep(12.,135.,abs(q.x+bend*.57)+.05*abs(q.z));
  let gorge=valley*slopes;
  let hills=23.*gorge;
  let local=q*vec3f(.009,.002,.012);
  if hills>0. {height+=hills*(.21+soft(local)*.75+noise(local*3.2)*.31);}
  let relief=1.+gorge*6.6+outer*4.;
  return vec2f(height,relief);
}

// Build in reference-sphere coordinates. Only base elevation and relief
// amplitude survive across draws. No camera, lighting or output size enters.
@fragment fn buildValley(@builtin(position) pos:vec4f)->@location(0) vec2f{
  let xz=(pos.xy*cam.padding.x-.5)*extent;
  let r2=dot(xz,xz);
  let y= -r2/(32000.+sqrt(32000.*32000.-r2));
  return terrainTerms(vec3f(xz.x,y,xz.y),0.,0.);
}

fn coverage(q:vec3f,dist:f32,foot:f32)->f32{
  // The last possible octave has a period above 2.75 m. Stay below
  // its cutoff and the first possible high-altitude early return.
  let edge=max(abs(q.x),abs(q.z));
  if !reuseTerrain || q.y< -10. || dist>128. || foot>1.6 || edge>=extent*.5-1. {return 0.;}
  return cam.padding.y*(1.-smoothstep(extent*.5-9.,extent*.5-1.,edge));
}
fn land(q:vec3f,dist:f32,foot:f32)->f32{
  let weight=coverage(q,dist,foot);
  var terms=vec2f(0.);
  if weight<1. {terms=terrainTerms(q,dist,foot);}
  if weight>0. {
    let stored=textureSampleLevel(valleyMap,wrap,q.xz/extent+.5,0.).xy;
    terms=mix(terms,stored,weight);
  }
  var height=terms.x;
  let relief=terms.y;
  if relief==0. {return height;}
  height+=relief*(2.4*(soft(q*.047)-.50)+.95*(noise(q.yzx*.113)-.5)+.32*(noise(q*.37)-.5));
  if foot<1.2 {
    height+=(1.-smoothstep(.25,1.2,foot))*(noise(q*1.2)-.5)*.12;
  }
  return height;
}

// x is a world-distance estimate, y identifies the closest surface.
// The radial field is not a Euclidean SDF. Keep slopes damped, and
// refine every candidate near the zero crossing.
fn field(p:vec3f,foot:f32)->vec2f{
  let rad=altitude(p);
  let q=p-rad*normalize(p-center);
  let h=rad-land(q,rad,foot);
  let rock=cam.scene.w>.5;
  let local=abs(q.x)<800. && abs(q.z)<800. && q.y> -2000.;
  let factor=select(.46,.78,length(q)<340.);
  var d=h*factor;
  var kind=0.;
  if rock && local {
    let bound=length(p-vec3f(17.,5.,-25.))-15.;
    if bound<d {
      let a=arch(p);
      if a<d { d=a;kind=2.; }
    }
    if h<6. && foot<1.3 {
      var rocks=stones(p,h,8.4,foot);
      if h<2. && foot<.6 {rocks=min(rocks,stones(p,h,2.1,foot));}
      if h<.6 && foot<.14 {
        rocks=min(rocks,stones(p,h,.58,foot));
        if h<.16 && foot<.036 {rocks=min(rocks,stones(p,h,.144,foot));}
      }
      if rocks<d { d=rocks;kind=1.; }
    }
  }
  if rad-sea<d {return vec2f(rad-sea,3.);}
  return vec2f(d,kind);
}
fn normal(p:vec3f,foot:f32,eps:f32)->vec3f{
  let e=vec2f(1.,-1.)*eps;
  let g=e.xyy*field(p+e.xyy,foot).x+e.yyx*field(p+e.yyx,foot).x+
        e.yxy*field(p+e.yxy,foot).x+e.xxx*field(p+e.xxx,foot).x;
  return normalize(g+vec3f(0.,1e-9,0.));
}
fn interval(o:vec3f,r:vec3f,radius:f32)->vec2f{
  let b=dot(o,r);
  let h=b*b-dot(o,o)+radius*radius;
  if h<0. {return vec2f(1.,-1.);}
  let root=sqrt(h);
  return vec2f(-b-root,-b+root);
}
fn shadow(p:vec3f,eps:f32,foot:f32,up:vec3f)->f32{
  if cam.flags.y<.5 || dot(up,sun)< -.15 {return 1.;}
  var t=max(.032,eps*2.);
  var v=1.;
  let limit=mix(180.,5000.,smoothstep(.2,12.,foot));
  let steps=select(16,30,cam.view.w>1.);
  for(var j=0;j<steps;j++){
    if t>limit {break;}
    let d=field(p+sun*t,max(foot,t*.0025)).x;
    v=min(v,10.*d/t);
    if v<.012 {return 0.;}
    t+=max(d*1.09,eps*.8);
  }
  return smoothstep(.015,.89,v);
}

// A single Matter tile is 128², stored alongside the other cut.
fn tileUV(uv:vec2f,lod:f32,id:f32)->vec2f{
  let inset=.5*exp2(ceil(lod))/128.;
  let t=fract(uv);
  return vec2f(.5*(clamp(t.x,inset,1.-inset)+id),t.y);
}
fn sky(o:vec3f,r:vec3f)->vec3f{
  let height=max(0.,length(o)-32000.);
  let v=dot(normalize(o),r);
  let mu=max(0.,dot(sun,r));
  let glow=pow(mu,9.)*.15+pow(mu,425.)*.4+2.8*smoothstep(.99993,.99998,mu);
  let dusk=smoothstep(-.28,.29,dot(normalize(o),sun));
  let closest=length(o+r*max(0.,-dot(o,r)))-32000.;
  let atm=exp(-max(closest,0.)/mix(3300.,460.,smoothstep(2100.,9000.,height)));
  let haze=mix(vec3f(.032,.135,.36),vec3f(.83,.925,1.02),pow(clamp(1.-v,0.,1.),4.3));
  let airColour=mix(haze,air*.94,smoothstep(1300.,6500.,height));
  let stars=pow(max(0.,noise(floor(r*1350.))),520.)*.14*smoothstep(3500.,9500.,height);
  return mix(vec3f(.001,.002,.004)+stars,airColour*mix(.026,1.,dusk),atm)+vec3f(1.,.87,.64)*glow;
}
fn shade(p:vec3f,rd:vec3f,kind:f32,t:f32,foot:f32)->vec3f{
  let up=normalize(p-center);
  if cam.view.z==4. {
    let h=altitude(p);
    return mix(vec3f(.16,.21,.29),vec3f(.14,.88,.71),coverage(p-h*up,h,foot));
  }
  let eps=max(.003,foot*.63);
  var n=normal(p,foot,eps);
  let slope=clamp(dot(n,up),0.,1.);
  let height=altitude(p);
  let mottle=fb(p*.047);
  let biome=fb(p*.0012);
  let cutoff=cam.flags.x+560.*smoothstep(1100.,6500.,length(p))-760.*abs(up.z)+490.*(biome-.5);
  let snow=smoothstep(cutoff-130.,cutoff+30.,height+mottle*85.)*smoothstep(.20,.76,slope+.35*(mottle-.5));
  var ao=1.;
  var rough=.88;
  var albedo=vec3f(.28,.241,.183);
  let volcanic=kind==1. || kind==2.;
  let moss=smoothstep(.45,.8,slope)*smoothstep(.29,.56,.65*mottle+.35*biome)*(1.-smoothstep(70.,650.,height));
  if !volcanic {
    let mossTint=mix(vec3f(.084,.109,.066),vec3f(.221,.186,.093),biome);
    albedo=mix(mix(vec3f(.093,.081,.073),vec3f(.455,.342,.236),slope*.81),mossTint,moss);
    albedo*=.58+.68*mottle;
  }else{
    let stratum=.5+.5*sin(p.y*2.1+p.x*.28+mottle*4.);
    albedo=mix(vec3f(.128,.113,.096),vec3f(.51,.391,.29),.18+.35*mottle+.18*stratum);
  }
  if foot<1.4 && kind!=3. {
    let an=abs(n);
    var uv=select(p.xz,p.xy,an.z>an.y);
    uv=select(uv,p.zy,an.x>max(an.y,an.z))*.82;
    let lod=clamp(log2(max(1.,128.*foot)),0.,7.);
    let a=tileUV(uv,lod,0.);
    let b=tileUV(vec2f(-uv.y,uv.x)*.69+3.7,lod,1.);
    let blend=clamp(mottle*.91-.21,0.,1.);
    let c=mix(textureSampleLevel(pigment,wrap,a,lod).rgb,textureSampleLevel(pigment,wrap,b,lod).rgb,blend);
    let m=mix(textureSampleLevel(material,wrap,a,lod),textureSampleLevel(material,wrap,b,lod),blend);
    let micro=(1.-smoothstep(.28,1.4,foot))*(1.-snow*.8);
    let grain=noise(p*20.);
    let patina=clamp(vec3f(.68)+c*1.72,vec3f(.56),vec3f(1.67));
    albedo*=mix(vec3f(1.),patina*(.82+.31*grain),micro);
    n=normalize(n+vec3f(m.x-.5,0.,m.y-.5)*micro*.37);
    rough=mix(.88,m.z,micro);
    ao=mix(1.,m.w,micro);
    if volcanic {
      // Sample the inside of one grown rock in world metres, independent
      // of the exposed face. Fade the unfiltered volume before aliasing.
      let phase=textureSampleLevel(porphyry,wrap,p*vec3f(.33,.33,.314),0.);
      let weight=(1.-smoothstep(.022,.090,foot))*.58;
      albedo*=mix(vec3f(1.),vec3f(.65,.77,.85)+phase.rgb*.86,weight);
      rough=mix(rough,phase.a,weight);
    }
  }
  albedo=mix(albedo,vec3f(.81,.868,.905)*(.77+.38*mottle),snow);
  if kind==3. {
    albedo=mix(vec3f(.010,.044,.089),vec3f(.032,.19,.24),smoothstep(.42,.71,biome));
    n=up;
    rough=.15;
  }
  let dbg=cam.view.z;
  if dbg==2. {return n*.5+.5;}
  if dbg==3. {return select(select(select(vec3f(.39,.34,.19),vec3f(.94,.58,.21),kind==1.),vec3f(.75,.23,.105),kind==2.),vec3f(.11,.39,.59),kind==3.);}
  let ndl=max(dot(n,sun),0.);
  var lit=smoothstep(-.06,.11,dot(up,sun));
  if ndl>0. && lit>0. {lit*=shadow(p+n*(.028+eps*2.5),eps,foot,up);}
  if foot<1.0 && cam.flags.y>.5 {
    let s=.33+foot*7.;
    let a=field(p+n*s,foot).x/s;
    let b=field(p+n*s*3.8,foot).x/(3.8*s);
    ao*=mix(.32,1.,smoothstep(.02,.49,(a+.56*b)*.70));
  }
  let global=smoothstep(-.29,.21,dot(up,sun));
  let indirect=global*(skyTint*(.125+.25*slope)+vec3f(.175,.113,.063)*(1.-slope))*ao;
  let shine=pow(max(0.,dot(n,normalize(sun-rd))),mix(170.,19.,rough));
  var c=albedo*(vec3f(.006,.009,.015)+indirect+vec3f(1.78,1.42,1.06)*ndl*lit)+lit*shine*(1.-rough)*vec3f(.37,.34,.3);
  // Aerial perspective fades toward limb scattering as the camera leaves the valley.
  let altitudeEye=altitude(cam.eye.xyz);
  let space=smoothstep(3200.,22000.,altitudeEye);
  let rim=pow(1.-max(0.,dot(-rd,up)),3.);
  let fog=1.-exp(-min(t,14000.)*(.000188*exp(-max(0.,height)/2400.)));
  let haze=mix(skyTint,vec3f(.97,.86,.73),pow(max(0.,dot(rd,sun)),4.));
  c=mix(c,haze*global,fog*(1.-space)*.66);
  c=mix(c,(air+vec3f(.07))*global,space*(.13+.83*rim));
  return c;
}

fn ray(pos:vec2f)->vec3f{
  let screen=(2.*pos-cam.view.xy)/cam.view.y;
  return normalize(cam.look.xyz+cam.look.w*(screen.x*cam.right.xyz-screen.y*cam.up.xyz));
}
struct Hit {t:f32,kind:f32,steps:i32}
fn trace(rd:vec3f)->Hit{
  let origin=cam.eye.xyz;
  let bounds=interval(origin-center,rd,36100.);
  let limit=select(128,224,cam.view.w>1.);
  var t=max(0.,bounds.x);
  var kind=-1.;
  var count=0;
  var last=0.;
  var previousD=0.;
  let pixel=2.*cam.look.w/cam.view.y;
  // Reproject to the actual root when we bracket a crossing.
  for(var i=0;i<limit;i++){
    if t>bounds.y {break;}
    count++;
    let foot=t*pixel;
    let value=field(origin+t*rd,foot);
    let refine=smoothstep(.15,.60,foot)*select(0.,1.,cam.view.w>1.);
    let eps=max(.0014,foot*mix(.31,.11,refine));
    if value.x<eps {
      kind=value.y;
      if value.x<0. && i>0 {
        var lo=last;
        var hi=t;
        var a=previousD;
        var b=value.x;
        for(var j=0;j<4;j++){
          let mid=mix(lo,hi,clamp(a/(a-b),.23,.77));
          let hit=field(origin+mid*rd,foot);
          if hit.x<0. {hi=mid;b=hit.x;kind=hit.y;} else {lo=mid;a=hit.x;}
        }
        t=mix(lo,hi,a/(a-b));
      }else if i>0 && previousD>value.x {
        // Finish on the local secant instead of the edge of the hit band.
        t+=refine*value.x*clamp((t-last)/(previousD-value.x),.5,4.);
      }
      break;
    }
    previousD=value.x;
    last=t;
    // Footprint growth is the lower limit for grazing traversal. When
    // close detail consumes the budget, advance to the next terrain fold.
    let late=smoothstep(.43,.78,f32(i)/f32(limit));
    t+=max(value.x*1.24,foot*(1.05+22.*late));
  }
  return Hit(t,kind,count);
}
fn display(pos:vec2f,colour:vec3f)->vec3f{
  let c=max(colour,vec3f(0.));
  // Soft shoulder, then display transfer.
  let film=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  let grain=(hash3(pos).x-.5)/255.;
  return pow(clamp(film,vec3f(0.),vec3f(1.)),vec3f(.454545))+grain;
}
fn resolveHit(pos:vec2f,rd:vec3f,surface:Hit)->vec4f{
  let origin=cam.eye.xyz;
  let pixel=2.*cam.look.w/cam.view.y;
  let t=surface.t;
  let kind=surface.kind;
  if cam.view.z==1.{
    let f=f32(surface.steps)/select(128.,224.,cam.view.w>1.);
    let palette=mix(vec3f(.021,.065,.13),vec3f(.24,.89,.73),min(1.,f*2.));
    return vec4f(mix(palette,vec3f(1.,.21,.074),smoothstep(.45,.98,f)),1.);
  }
  var c=vec3f(0.);
  if kind<0. {
    c=sky(origin-center,rd);
    if cam.view.z>1. && cam.view.z<=4. {return vec4f(.027,.052,.084,1.);}
  }else{
    let hit=origin+t*rd;
    c=shade(hit,rd,kind,t,t*pixel);
    if cam.view.z>1. && cam.view.z<=4. {return vec4f(c,1.);}
  }
  return vec4f(display(pos,c),1.);
}
@fragment fn fragment(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let rd=ray(pos.xy);
  return resolveHit(pos.xy,rd,trace(rd));
}
