// Skew bases with integer station steps keep the global chip ID exact.
// xy is the facet slope, z is contact shade and w is the mineral tone.
fn splitGrit(q:vec2f,r:vec2f,pix:f32,chip:f32)->vec4f{
 let size=length(r);
 let aa=.6*pix*size;
 if(aa>=.25){return vec4f(0);}
 let mat=mat2x2f(r,vec2f(-r.y,r.x));
 let v=mat*q;
 let id=vec2i(floor(v))+vec2i(roadOrigin()*mat[1]);
 // Each point can fall anywhere in the central nine tenths of its
 // cell. Four candidates cover the footprint, including cell seams.
 let x=fract(v);
 let signs=vec2i(select(vec2f(-1.),vec2f(1.),x>vec2f(.5)));
 var pos=vec2f(0.);var dist=1.;var seed=.1;
 for(var i=0;i<4;i++){
  let off=signs*vec2i(i&1,i>>1u);
  let a=sealedHash(id+off);
  let y=x-.05-.9*fract(vec2f(a,a*167.))-vec2f(off);
  let side=vec2f(.81*sign(a-.5),.58*sign(fract(47.*a)-.5));
  let radius=.064+.192*fract(a*91.);
  let b=max(max(abs(y.x),abs(y.y)*1.26),max(dot(abs(y),vec2f(.67)),dot(y,side)+.076)) - radius;
  let hit=b<dist;
  pos=select(pos,y,hit);seed=select(seed,a,hit);dist=min(dist,b);
 }
 dist+=.057*chip;
 let side=vec2f(.81*sign(seed-.5),.58*sign(fract(47.*seed)-.5));
 let d=dot(pos,side);
 let fade=1.-smoothstep(.046,.25,aa);
 let skin=1.-smoothstep(-.016-aa,.018+aa,dist);
 let rim=(1.-smoothstep(.013,.068+aa,abs(dist)))*(.061/(.061+aa));
 let wall=pos*(rim*1.63);
 let facet=side*(skin*.29)*sign(d+.051);
 let normal=transpose(mat)*(wall+facet)/size;
 return fade*vec4f(normal,.68*max(0.,rim-.72*skin),skin*(fract(seed*439.)-.47));
}
// Signed cross-section changes, square feet, USDA 2003–2005.
// Map their direction and strength to appearance, never elevation.
fn oldBed(s:f32)->f32{
 if(s<4952.||s>15783.||(s>7683.&&s<12442.)){return 0.;}
 let surveys=array<vec2f,11>(vec2f(4980,4.56),vec2f(5290,2.83),vec2f(5655,3.32),
   vec2f(5760,-4.78),vec2f(6590,1.23),vec2f(7010,.59),vec2f(7655,1.54),
   vec2f(12470,-2.71),vec2f(14435,.03),vec2f(15360,21.05),vec2f(15755,-1.91));
 var change=0.;
 for(var i=0;i<11;i++){
  let row=surveys[i];
  change+=row.y*(1.-smoothstep(7.,28.,abs(s-row.x)));
 }
 return change/(2.1+abs(change));
}
// SURFACE
  var fractureTooth=vec2f(0.);
  let visible=(1.-smoothstep(32.,84.,dist))*(1.-smoothstep(5.31,5.87,side));
  if(visible>0.){
   let r=localRoad;
   let grit=.67*(rock.r-.51)+.33*(chips.a-.52);
   let fines=clodField(r,vec2f(13,17),vec2f(.27,.71))*(1.-smoothstep(.014,.055,projected));
   let crumbs=clodField(r,vec2f(43,41),vec2f(.2,-.4))*(1.-smoothstep(.004,.018,projected));
   let bite=.64*fines.x+.47*crumbs.x+.82*grit;
   let tooth=fines.yz*.0032+crumbs.yz*.0023;
   let frost=smoothstep(16660.,16940.,s);
   let sealable=(1.-smoothstep(4.06,4.36,side))*visible;
   var spall=0.;
   if(g<.5&&sealable>0.){
    let bedPatch=frostPatch(s);
    let id=i32(bedPatch.w);
    let handed=sealedHash(vec2i(id,654));
    let centre=sign(handed-.5)*(.78+1.65*sealedHash(vec2i(id,95)));
    let halfSpan=.71+1.38*sealedHash(vec2i(id,417));
    let off=f-centre;
    let run=bedPatch.y+(r.y-(s-roadOrigin()))+off*(handed-.5)*.52;
    let crosscut=abs(run)-bedPatch.z;
    let saw=abs(off+.028*run*(handed-.5))-halfSpan;
    let kerf=max(saw,crosscut)+.026*bite+.035*(patchTone-.5);
    let span=mix(roadFoot.x,roadFoot.y,smoothstep(-.045,.045,crosscut-saw));
    let fresh=bedPatch.x*sealable*(1.-smoothstep(-.01-span*.59,.01+span*.59,kerf));
    let join=bedPatch.x*sealable*roadStrip(kerf,.018+.014*grit,.55*span);
    var mill=vec3f(0.);
    if(fresh>0.&&roadFoot.x<.015){
     mill=clodField(r,vec2f(73,4),vec2f(1.2*patchTone,.42))*(1.-smoothstep(.003,.015,roadFoot.x));
    }
    let millFace=vec3f(.086,.092,.102)*max(.45,.89+.53*grit+.19*bite+.21*mill.x);
    base=mix(base,millFace,.96*fresh*(1.-.74*marking));
    base*=1.-.51*join;
    binderFilm=sat(binderFilm+.47*fresh+.81*join);
    let facing=select(vec2f(sign(off),0.),vec2f(0.,sign(run)),crosscut>saw);
    fractureTooth+=facing*.34*join*sign(-kerf)+vec2f(mill.y*.0019,0.)*fresh;
    let cell=floor(r.y*.125);
    let k=i32(cell+roadOrigin()*.125);
    let a=sealedHash(vec2i(k,15));let b=sealedHash(vec2i(34,k));
    let ramp=b-.5;
    let weak=clodField(r,vec2f(2,1),vec2f(.42,.29));
    let shift=r.y-8.*cell-4.+(a-.5)*2.1+f*ramp*.57;
    let gap=shift+.39*weak.x+.063*fines.x+.019*crumbs.x+.022*grit;
    let rise=.57*ramp+.39*weak.y+.063*fines.y+.019*crumbs.y;
    let crossWind=vec2f(rise,1.);
    let pixel=.58*length(vec2f(dot(pu,crossWind),dot(pv,crossWind)));
    let beam=sealable*(1.-fresh)*smoothstep(.19,.47,a+.29*frost)*smoothstep(.12,.54,wash+.33*weak.x);
    let open=.007+.009*frost+.009*sat(bite+.28);
    let cutLine=roadStrip(gap,open,pixel);
    let tape=roadStrip(gap,.033+.015*weak.x,pixel);
    let tarFilm=smoothstep(.28,.73,b+.52*weak.x+.27*bite);
    let alongCrack=(f-sign(ramp)*(a-.45)*5.1)*sign(ramp);
    let split=gap-.61*alongCrack+.13*clamp(alongCrack,0.,1.)*weak.x;
    let leg=roadStrip(split,.007+.006*frost,pixel+.28*roadFoot.x)*smoothstep(.0,.09,alongCrack)*(1.-smoothstep(.42,1.43,alongCrack));
    let seam=beam*max(cutLine,leg);
    let tarBand=beam*tarFilm*tape;
    spall=beam*roadStrip(gap,.069+.047*bite,pixel)*(1.-tarFilm);
    base*=1.-sat(.77*seam*(1.-.69*tarBand)+.62*tarBand+.16*spall);
    binderFilm=sat(binderFilm+.8*tarBand);
    fractureTooth+=normalize(crossWind)*sign(gap)*(.27*tarBand-.51*seam)+tooth*(.53+spall)*sealable;
    // Fatigue damage in the wheel paths and the failed outside edge.
    let basin=smoothstep(.67,1.08,.51*runoff+.32*wide+.39*weathering+.15*frost+.28*smoothstep(3.4,4.16,side)+.19*ribbon);
    let crack=weak.x+.18*fines.x+.048*crumbs.x+.073*grit;
    let grad=weak.yz+.18*fines.yz+.048*crumbs.yz;
    let shade=roadStrip(crack,min(.036,.0063*length(grad)),.56*length(vec2f(dot(grad,pu),dot(grad,pv))))*basin*sealable*(1.-fresh)*(1.-smoothstep(.013,.054,projected));
    base*=1.-.78*shade;
    fractureTooth-=sign(crack)*grad*.058*shade;
    spall+=basin*.65*sealable;
   }
   let amount=select(.051+.78*spall+.48*loose,.46+.75*roughBed+.47*raised+.25*runoff,g>.5)*visible*(1.-.76*cut);
   var angular=vec4f(0.);
   if(amount>.07){
    angular=splitGrit(r,vec2f(16,12),projected,grit)+.72*splitGrit(r,vec2f(-23,39),projected,grit);
    angular*=smoothstep(.07,.14,amount);
   }
   fractureTooth+=angular.xy*amount;
   base*=clamp(1.+amount*(.89*angular.w-.64*angular.z),.39,1.74);
   crystals=sat(crystals+.64*amount*max(0.,angular.w));
   if(g>.5){
    let refill=oldBed(s);
    let spread=min(abs(s-8185.),min(abs(s-8335.),abs(s-8575.)));
    let reclaim=1.-smoothstep(29.,43.,spread+(wash-.5)*7.+(rock.a-.5)*1.3);
    let vein=smoothstep(.31,.68,.58*tendril+.28*patchTone+.24*runoff+.17*bite);
    let raw=splitGrit(r,vec2f(9,-7),projected,bite);
    let marks=(.43+.39*vein+.31*roughBed+.23*margin+.24*reclaim+.21*refill)*(1.-.85*cut)*visible;
    let gleam=max(0.,raw.w);
    let dull=max(0.,-raw.w);
    base*=clamp(1.+marks*(1.13*gleam-.92*dull-.7*raw.z),.32,1.71);
    let bitumen=sat(1.08*dull+1.12*abs(angular.w)+.43*vein+.16+.69*max(0.,grit));
    base=mix(base,base*vec3f(.28,.36,.46),bitumen*reclaim*visible);
    fractureTooth+=raw.xy*marks*1.43;
    base*=1.+refill*visible*(.059+.28*vein+.17*bite);
    let coarse=smoothstep(.47,.69,runoff+.29*(rock.a-.53)+.21*bite+.2*roughBed-.13*sweptBed);
    let facets=(.88+.23*coarse+.41*bite+.52*grit)*vec3f(.95,1.,1.05);
    base*=mix(vec3f(1.),max(facets,vec3f(.58)),visible*(1.-.89*cut));
    fractureTooth+=tooth*(.86+.73*coarse)*(1.-.65*cut)*visible;
   }
  }
