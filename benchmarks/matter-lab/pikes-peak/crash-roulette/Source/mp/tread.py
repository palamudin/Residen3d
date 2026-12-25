# Keep the source wheel in mould coordinates so the sidewall and rotor art
# travel with each rotating wheel. Both car shadow and convoy share getWorld.
def treadShader(html):
    j=html.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(html[j:])
    def sub(a,b):
        nonlocal w
        assert w.count(a)==1, ('tread',a[:60],w.count(a))
        w=w.replace(a,b)
    def interval(a,b,r):
        i=w.index(a)
        sub(w[i:w.index(b,i)],r)
    sub('fn getWorld(i:WIn)->V{','''// Loaded radius, width, rim diameter, tread family.
fn tyreKit()->vec4f{
 let kit=C.info.x;
 if(kit==8.){return vec4f(.366,.255,16.,6.);}
 if(kit==7.){return vec4f(.355,.225,16.,5.);}
 if(kit==5.||kit==6.){return vec4f(.325,.202,15.,4.);}
 if(kit==4.){return vec4f(.338,.205,16.,3.);}
 if(kit==2.||kit==3.){return vec4f(.325,.220,15.,2.);}
 if(kit==1.){return vec4f(.338,.245,18.,1.);}
 return vec4f(.338,.265,19.,0.);
}
fn treadRepeat(x:f32,step:f32)->f32{
 return (fract(x/step+.5)-.5)*step;
}
// Signed distance to the groove in the unwound 356 mm mould. Integer
// repeats close across the seam. The tyre uses its own moving polar chart.
fn treadSlot(x:f32,a:f32,k:f32)->f32{
 let u=abs(x);
 let offset=select(0.,1.,x<0.);
 let canals=min(abs(u-22.5)-4.5,abs(u-68.5)-4.0);
 if(k==0.){
  let slash=abs(treadRepeat(a-.40*u+17.*offset,2236.814/42.))-1.65;
  return min(canals,max(slash,56.-u));
 }
 if(k==1.){
  let pitch=2236.814/52.;
  let inlet=a-.56*u-.0026*u*u+offset*4.;
  let vee=abs(treadRepeat(inlet,pitch))-3.5;
  let drain=abs(treadRepeat(inlet+19.-.37*max(0.,u-83.),pitch))-1.74;
  return min(min(canals-.65,max(vee,6.-u)),max(drain,38.-u));
 }
 if(k==6.){
  let pitch=2236.814/32.;
  let outer=u>66.;
  let rake=select(.65*u,65.-.34*u,outer);
  let z=treadRepeat(a-rake+offset*32.+select(0.,28.,outer),pitch);
  let groove=abs(z)-select(9.,12.,outer);
  let channel=abs(u-63.-.25*z)-8.;
  let mid=abs(u-6.)-7.;
  let notch=max(abs(z-23.)-3.4,95.-u);
  return min(min(groove,channel),min(mid,notch));
 }
 if(k==2.){
  let pitch=2236.814/48.;
  let z=treadRepeat(a-.32*u+offset*18.+select(0.,17.,u>63.),pitch);
  let gap=abs(z)-5.3;
  let saw=min(abs(u-24.-.20*z),abs(u-67.+.22*z))-5.;
  return min(min(saw,gap),max(abs(z-15.)-2.,86.-u));
 }
 let pitch=2236.814/52.;
 let vee=a-.64*u+offset*9.;
 let sipe=abs(treadRepeat(vee+2.*sin(.57*u),pitch/4.))-.66;
 let centre=abs(treadRepeat(vee,pitch))-3.3;
 return min(min(abs(u-58.)-3.5,max(centre,4.-u)),sipe);
}
// Alternate flat and edge-on oval links. Distances are in mould mm.
fn linkWire(along:f32,across:f32,pitch:f32)->f32{
 let t=treadRepeat(along,2.*pitch);
 let d=length(vec2f(max(0.,abs(t)-.31*pitch),across))-6.25;
 let e=length(vec2f(max(0.,pitch-abs(t)-.42*pitch),across));
 return min(abs(d)-2.75,e-2.98);
}
fn netDistance(u:f32,r:f32)->f32{
 // Bridge the drain channels. Follow the arc as the rubber rolls
 // through the shoulder and return the keeper inside the lettering.
 return u*.922+1.25*max(0.,342.-r);
}
fn cableNet(u:f32,r:f32,a:f32)->f32{
 let d=netDistance(u,r);
 let z=abs(treadRepeat(a,2236.814/8.));
 let y=min(d,139.8009);
 let diag=linkWire(.707107*(y+z),.707107*(z-y),19.771);
 let hook=linkWire(d-139.8009,z-139.8009,18.33);
 let keeper=linkWire(a,d-213.,2236.814/112.);
 return min(keeper,min(max(diag,d-142.),max(hook,max(137.-d,d-216.))));
}
fn getWorld(i:WIn)->V{''')
    sub('    let roll=select(0.,wheel.x,part<4);','''    let kit=tyreKit();
    let bead=kit.z*.0127/.239;
    let sx=kit.y/.2496;
    if(part>=1&&part<=4){
     // Disc, fasteners, fixed calliper and barrel share the same fit.
     let scale=vec3f(sx,bead,bead);
     p*=scale;n=normalize(n/scale);
    }
    let roll=select(0.,wheel.x,part<4);''')
    interval('     // Inflate away from the footprint','     let pressure=(1.-C.bz.w)', '''     let radius=length(p.yz);
     let width=abs(p.x);
     let stretch=(kit.x-.020-.239*bead)/.089;
     // Leave the last 28 mm at native scale so radiused shoulder and
     // drain channels keep their real depth on tall sidewalls.
     var rr=kit.x+.008+(radius-.356);
     if(radius<.328){rr=.239*bead+(radius-.239)*stretch;}
     if(radius<.239){rr=radius*bead;}
     if((kit.w==2.||kit.w==6.||kit.w==5.)&&radius>select(.319,.247,kit.w==5.)){
      let arc=atan2(p.z,p.y)*356.;
      let u=width*1000.;
      if(kit.w==2.||kit.w==6.){
       let mud=kit.w==6.;
       let gap=treadSlot(p.x*1000.,arc,kit.w);
       let bevel=1.-smoothstep(-5.,3.,gap);
       rr-=bevel*smoothstep(.323,.35,radius)*select(.005,.013,mud);
       p.x+=sign(p.x)*select(.002,.006,mud)*(1.-bevel)*smoothstep(.318,.34,radius)*smoothstep(.091,.12,width);
      }else if(kit.w==5.){
       let wire=cableNet(u,radius*1000.,arc);
       let draught=(1.-smoothstep(-2.,6.,wire))*.004;
       let crownMix=smoothstep(.318,.346,radius);
       rr+=crownMix*draught;
       p.x+=sign(p.x)*(1.-crownMix)*draught;
      }
     }
     spin*=rr/max(.001,radius);
     p.x*=sx;
     n.x/=sx;
     ns/=select(stretch,1.,radius>=.328);
''')
    sub('     let shoulder=smoothstep(.069,.119,abs(p.x));','     let shoulder=smoothstep(.069,.119,width);')
    sub('     let lift=max(0.,-.348-spin.x);','     let lift=max(0.,-kit.x-spin.x);')
    sub('smoothstep(.326,.348,-spin.x)','smoothstep(kit.x-.022,kit.x,-spin.x)')
    sub(' let arc=theta*356.;',''' let arc=theta*356.;
 let kit=tyreKit();
 let k=kit.w;
 let handed=sign(dot(p-C.body.xyz,C.bx.xyz));
 let a=arc*handed;''')
    interval(' if(r>332.){',' if(r<338.){',''' var pin=0.;var steel=0.;var relief=0.;var clasp=0.;
 let winter=k>=3.&&k<=5.;
 let mud=k==6.;
 let crown=select(332.,311.,mud);
 let band=smoothstep(crown,crown+13.,r);
 if(r>crown){
  let pitchCut=treadSlot(q.x*1000.*handed,a,k);
  let openness=select(.105,select(.34,.42,mud),k>=1.);
  let slot=1.-smoothstep(-aa,aa,pitchCut);
  cut=band*mix(openness,slot,1.-smoothstep(4.,21.,span));
  surface+=band*(1.-smoothstep(.3,1.8+aa,abs(pitchCut-1.5)))*.30*close;
  raised+=(1.-smoothstep(.2,.64+aa,abs(width-43.)))*superFine*.26;
  if(k==4.){
   let stripe=select(36.,92.,width>63.);
   let pitch=2236.814/26.;
   let shift=select(0.,9.,q.x*handed<0.);
   let slotArc=.64*stripe-shift+select(21.51,64.52,width>63.);
   let d=length(vec2f(width-stripe,treadRepeat(a-slotArc,pitch)));
   let collar=1.-smoothstep(4.2-aa,5.3+aa,d);
   pin=1.-smoothstep(1.1-aa*.5,1.95+aa*.5,d);
   steel=band*(1.-smoothstep(3.25-aa,4.23+aa,d));
   cut=mix(cut,.8,collar);
   relief=.0027*steel+.0015*pin;
  }
 }
''')
    sub(' let wall=vec3f(.021,.022,.024);',''' if(k==5.&&r>242.){
  let wire=cableNet(width,r,arc);
  let halo=1.-smoothstep(0.,5.+aa,wire);
  let ring=1.-smoothstep(-aa,aa,wire);
  steel=ring*(1.-smoothstep(12.,33.,span));
  let clipGap=length(vec2f(abs(treadRepeat(arc,2236.814/8.))-139.8009,netDistance(width,r)-213.));
  clasp=1.-smoothstep(8.-aa,11.+aa,clipGap);
  cut=mix(cut,1.,.77*halo);
  relief=.003*ring+.0038*sqrt(sat(-wire*.32));
  ink*=1.-halo;safety*=1.-halo;
 }
 let wall=vec3f(.021,.022,.024);''')
    sub(' let occ=open*(1.-.78*recesses);',''' let film=smoothstep(.16,.88,.58*scuff+.22*silt+.36*gritBand+.24*cut);
 if(winter){
  let packed=vec3f(.68,.768,.82)*(.84+.15*fleck);
  colour=mix(colour,packed,film*(.05+.45*cut+.12*gritBand)*select(1.,.29,k==4.));
 }else if(mud){
  colour=mix(colour,vec3f(.145,.077,.039)*(.74+.58*silt),sat(film+.29*cut));
 }
 let occ=open*(1.-.78*recesses);''')
    sub(' let h=(raised*.00065-cut*.0023+.00018*fleck*close+.00011*grain*superFine);',''' let h=relief+raised*.00065-cut*select(.0023,.0047,k==2.||mud)+.00018*fleck*close+.00011*grain*superFine;''')
    sub(' let normal=normalize(n-grad*min(1.,.62/max(.001,length(grad))));',' let normal=normalize(n-grad*min(1.,(.62+.75*steel)/max(.001,length(grad))));')
    sub(' return gradeLight(colour,normal,occ,vis)+spark*occ;',''' let wet=select(0.,1.,C.wx.x==1.||mud||k==4.);
 let rubber=gradeLight(colour,normal,occ,vis)+spark*occ*(1.+1.28*wet);
 if(steel>.001){
  let glint=pow(sat(dot(normal,normalize(v+L))),94.);
  let sky=smoothstep(-.44,.35,reflect(-v,normal).y);
  let tint=mix(vec3f(.34,.36,.39),vec3f(.77,.81,.86),sky);
  let metal=gradeLight(tint*.47,normal,open,vis)+open*(env*.56+C.beam.rgb*vis*glint*.95);
  let linkTint=mix(vec3f(1.),vec3f(1.68,.37,.067),clasp);
  return mix(rubber,metal*linkTint*(1.+.5*pin),steel);
 }
 return rubber;''')
    sub('   let footprint=d/vec2f(.149+gap,.224+gap);','''   let tyreHalf=.50*tyreKit().y;
   let footprint=d/vec2f(tyreHalf+.023+gap,.224+gap);''')
    sub('abs(d)-vec2f(.126,.061+.038*treadLoad)','abs(d)-vec2f(tyreHalf,.061+.038*treadLoad)')
    sub('abs(offset-vec2f(.791,1.365))-vec2f(.122,.082)','abs(offset-vec2f(.791,1.365))-vec2f(.49*tyreKit().y,.082)')
    return html[:j]+json.dumps(w,ensure_ascii=False)+html[j+n:]
s=treadShader(s)
