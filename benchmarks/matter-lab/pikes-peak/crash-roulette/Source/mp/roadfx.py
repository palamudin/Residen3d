"""R15. Effect Lab optical pass on the game's persistent pressure history."""
from pathlib import Path
import json

def apply(s):
    start=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[start:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    anchor='@fragment fn shade(v:V)'
    edit(anchor,Path(__file__).with_suffix('.wgsl').read_text()+anchor)
    # Keep vehicle contact and cast shadows separate from occlusion baked
    # into the mineral bed. Only the former survive beneath silty water.
    vis=' var vis=flatVis*select(cloud,1.,C.apex.w>.5);'
    edit(vis,vis+'let fluidVis=vis;var tyreAO=1.;')
    body='(1.-.83*exp(-contact*contact*1.74))*(1.-.976*tyre)'
    edit('  ao='+body+'*','  tyreAO='+body+';ao*=tyreAO*')
    convoy='(1.-occlusion*down)*(1.-select(wheels,0.,(mask&(1u<<cornerId))!=0u)*down)'
    edit('   ao*='+convoy+';', '   let underCar='+convoy+';ao*=underCar;tyreAO*=underCar;')
    edit('  let lip=(tread(f+.065,s)', '''  if(projected<.015&&dist<14.&&C.wx.x<1.5){
   let reach=(1.-smoothstep(.003,.015,projected))*(1.-smoothstep(8.,14.,dist));
   let bite=ridgeGrain(localRoad,vec2f(72,115),vec2f(.65*stone.a,.48*chips.r));
   let curve=ridgeGrain(localRoad,vec2f(391,-311),bite.xx*.38);
   let close=1.-smoothstep(.00045,.0025,projected);
   let grit=(.53+.43*loose)*(1.-.44*cut-.28*marking);
   let fines=(1.-smoothstep(.0015,.007,projected))*reach*grit;
   fractureTooth-=(.00092*bite.yz+.00025*curve.yz*close)*fines;
   base*=1.+(.34*bite.x+.49*curve.x*close)*fines;
   let ground=normalize(v.n);
   let sun=vec2f(dot(across,L),dot(along,L))/max(.24,dot(ground,L));
   if(g>.5){
    let buried=sat(.36-.41*roughBed+.52*cut+.18*hardpan-.22*raised);
    let chip=gritHit(localRoad,vec2f(13,-8),-sight,sun,projected,buried);
    let live=reach*(1.-.75*cut);
    let fogged=live*chip.mask;
    let face=mix(vec3f(.114,.071,.043),vec3f(.59,.49,.39),chip.tone);
    base=mix(base,face*(.98+.33*bite.x+.32*curve.x*close),fogged*.84);
    ao*=1.-.51*live*chip.shade*(1.-chip.mask);
    vis*=1.-live*chip.shade*(1.-chip.mask);
    fractureTooth=mix(fractureTooth,chip.slope+.18*fractureTooth,fogged);
    crystals=max(crystals,fogged*chip.tone);
   }
   if(projected<.0038){
    let hit=gritHit(localRoad,vec2f(46,33),-sight,sun,projected,sat(.71-.58*g+.47*cut+.21*marking));
    let strength=(1.-smoothstep(.001,.0038,projected))*reach*sat(1.-.77*marking-.49*cut);
    let mask=hit.mask*strength;
    base*=1.+mask*(hit.tone-.51)*1.11;
    fractureTooth=mix(fractureTooth,hit.slope,mask*.83);
    vis*=1.-strength*hit.shade*(1.-hit.mask);
    crystals=max(crystals,mask*hit.tone);
   }
  }
  let lip=(tread(f+.065,s)''')
    edit('  var silt=vec4f(0.);var filmBreak=0.;var glazeEdge=0.;','''  var silt=vec4f(0.);var filmBreak=0.;var glazeEdge=0.;
  var wetCover=0.;var sedimentTint=vec3f(.053,.044,.036);
  var filmFace=normalize(v.n);''')
    edit('   var rut=RutRelief();','''   var rut=RutRelief();
   let resolve=1.-smoothstep(.0024,.009,roadSpan);
   let fineScale=1.-smoothstep(.0005,.0024,roadSpan);
   var gritFX=vec3f(0.);var saltFX=vec3f(0.);
   if(resolve>.001){
    gritFX=ridgeGrain(v.a.xy,vec2f(123,81),vec2f(.34,.56))*resolve;
    if(fineScale>.001){saltFX=ridgeGrain(v.a.xy,vec2f(438,-391),gritFX.xx*.39)*fineScale;}
   }
   let facetsFX=gritFX.yz*.00093+saltFX.yz*.00019;
   let toothFX=axis*facetsFX.x+tangent*facetsFX.y;
   let glitter=smoothstep(.31,.52,saltFX.x+.37*gritFX.x);''')
    edit('    let crystal=smoothstep(.42,.66,rut.grain)', '''    n=normalize(n-toothFX*(.85-.49*pack+.46*high));
    base*=1.+(.152*saltFX.x+.13*gritFX.x)*(1.-.75*pack);
    let crystal=.67*glitter+smoothstep(.42,.66,rut.grain)''')
    edit('    let glaze=C.wx.y<.006; sparkle*=select(.13,1.45,glaze);reflected*=select(.11,1.42,glaze);','''    let glaze=C.wx.y<.006;
    let polish=sat(.26+.81*pack+.23*marbling-.45*scatter);
    let frost=sat(scatter+.21*high-.43*pack);
    if(glaze){
     let vein=ridgeGrain(v.a.xy,vec2f(17,5),vec2f(.49*marbling,.74*grains));
     let scoring=1.-smoothstep(.009,.03+roadSpan*26.,abs(vein.x+.07*gritFX.x));
     base+=vec3f(.089,.125,.154)*resolve*scoring*(1.-.52*polish)*smoothstep(.28,.72,grains);
     n=normalize(mix(n,roadN,.76*polish)-toothFX*(.093+.43*frost));
     let r=reflect(ray,n);
     let grazing=pow(1.-sat(dot(-ray,n)),4.);
     reflected+=vec3f(.31,.43,.56)*(.068+.42*grazing)*polish;
     sparkle+=.54*pow(sat(dot(r,L)),104.)*polish+.041*glitter*frost;
    }
    sparkle*=select(.13,1.45,glaze);reflected*=select(.11,1.42,glaze);''')
    edit('    filmBreak=sat(.8*ridge+ledge+.71*rut.print.z);','''    filmBreak=sat(.8*ridge+ledge+.71*rut.print.z);
    // The tread and gritFX affect exposed clay. The larger cut, the heaped
    // banks and the drainage basin determine a separate free waterline.
    let level=select(.043,mix(.007,.016,pool),sealedMud);
    let trough=level*(stroke-.16)+.011*(pool-.49)-.009*ridge;
    let spill=select(.0,.006*smoothstep(.62,.91,pool),sealedMud);
    let residueFX=.0018*gritFX.x+.0009*saltFX.x+.003*clots+.0014*rut.grain;
    let run=trough+spill-residueFX;
    let edgeFX=.00069+min(.0039,.21*roadSpan);
    wetCover=smoothstep(-edgeFX,edgeFX,run);
    let tide=1.-smoothstep(.0,.0018+edgeFX,abs(run));
    n=normalize(n-toothFX*(1.06+.76*ridge));
    base*=1.+.21*gritFX.x+.26*saltFX.x-.23*tide;
    sparkle+=(.08*glitter+.16*tide)*pow(sat(dot(n,normalize(L-ray))),43.);
    sedimentTint=mix(vec3f(.100,.052,.029),vec3f(.173,.089,.044),pool);''')
    edit('   if(!sealedMud&&!snow){ao*=1.-.22*sat(stroke)-.13*ledge;}','''   if(C.wx.x==1.){
    // Rain leaves exposed chips above an otherwise opaque silty sheet.
    let hollow=.58*marbling+.38*noise(plane*.93)+.19*noise(plane*2.8);
    let depth=hollow-.618-.38*max(stroke,0.)-.31*(sediment.x-.52)-.11*gritFX.x;
    let aa=.016+.14*(1.-resolve);
    wetCover=smoothstep(-aa,aa,depth);
   }
   if(!sealedMud&&!snow){ao*=1.-.22*sat(stroke)-.13*ledge;}''')
    edit('  if(water>.005){\n   // Pits', '''  if(driving&&(mud||C.wx.x==1.)){
   let cover=wetCover*coat;
   water=mix(water,1.,cover);
   pooled=mix(pooled,1.,cover);
   base=mix(base,sedimentTint,cover);
   ao=mix(ao,tyreAO,cover);
   vis=mix(vis,fluidVis,cover);
   n=normalize(mix(n,filmFace,cover));
   sparkle*=1.-cover;
   reflected*=1.-cover;
  }
  if(water>.005){
   // Pits''')
    return s[:start]+json.dumps(w)+s[start+n:]
