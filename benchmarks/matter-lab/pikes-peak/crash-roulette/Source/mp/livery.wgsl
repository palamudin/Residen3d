// Race pack travels in the upper bits of the existing per-car slot.
// Use the uncrushed metal as a common vinyl chart across all exterior seams.
fn rrPack()->i32{return (i32(C.grid.x)>>4u)-1;}
fn rrEdge(a:f32)->f32{
 let w=max(.0007,.56*fwidth(a));
 return smoothstep(-w,w,a);
}
fn rrStripe(d:f32,h:f32)->f32{
 let w=max(.0008,.58*fwidth(d));
 return (1.-smoothstep(max(0.,h-w),h+w,abs(d)))*min(1.,h/w);
}
fn rrHalf(p:vec2f,a:vec2f,b:vec2f)->f32{
 let d=b-a;
 return dot(p-a,vec2f(-d.y,d.x));
}
fn rrTri(p:vec2f,a:vec2f,b:vec2f,c:vec2f)->f32{
 let f=sign(rrHalf(c,a,b));
 let edge=f*vec3f(rrHalf(p,a,b),rrHalf(p,b,c),rrHalf(p,c,a));
 let mask=smoothstep(-vec3f(1.),vec3f(1.),edge/max(.59*fwidth(edge),vec3f(.0005)));
 return min(mask.x,min(mask.y,mask.z));
}
// Last numeral on the HT15 plate follows the grid seat across swaps.
fn rrNumeral(p:vec2f,n:i32)->f32{
 let q=vec2f(p.x,abs(p.y));
 let arcs=abs(decalBox(q-vec2f(0.,34.),vec2f(33.,32.),23.))-14.;

 if(n==1){return min(decalBox(p,vec2f(16.,80.),1.),decalLine(p,vec2f(-27.,43.),vec2f(0.,65.))-14.);}
 if(n==2){
  let top=abs(decalBox(p-vec2f(0.,41.),vec2f(35.,32.),23.))-14.;
  return min(max(top,-max(p.y-41.,min(p.x-12.,p.y-12.))),min(decalLine(p,vec2f(28.,13.),vec2f(-35.,-55.))-14.,decalBox(p+vec2f(0.,66.),vec2f(48.,14.),2.)));
 }
 if(n==3){return max(arcs,min(4.-p.x,abs(q.y-35.)-10.));}
 if(n==4){
  let upright=decalBox(p-vec2f(21.,0.),vec2f(13.,80.),1.);
  return min(upright,min(decalLine(p,vec2f(-37.,-22.),vec2f(7.,65.))-13.,decalBox(p+vec2f(0.,22.),vec2f(48.,13.),1.)));
 }
 if(n==5){return min(max(arcs,max(min(p.y-14.,p.x-1.),min(-p.y-14.,min(-p.x,54.+p.y)))),min(decalBox(p-vec2f(0.,67.),vec2f(44.,13.),2.),decalBox(p+vec2f(31.,-32.),vec2f(13.,45.),1.)));}
 return min(max(arcs,min(p.x-1.,min(p.y-14.,-p.y+54.))),decalBox(p+vec2f(33.,0.),vec2f(14.,50.),4.));
}
fn rrVinyl(p:vec3f,k:i32)->vec3f{
 let x=abs(p.x);let y=p.y;let z=p.z;
 let rear=smoothstep(1.81,2.24,-z);let nose=smoothstep(1.75,2.21,z);
 let s= -z+rear*(.898-x);
 let q=vec2f(s,y);
 let hood=vec2f(2.26-z,x);
 let milk=vec3f(.926,.944,.958);
 let coal=vec3f(.012,.017,.023);
 let slate=vec3f(.088,.108,.135);
 let orange=vec3f(1.,.087,.006);
 let hoodLine=x-(.23+.29*(2.25-z));
 let skirt=rrEdge(.364-y);
 var c=vec3f(.51,.004,.012);
 if(k==0){
  let tail=max(rrEdge(s-.48-1.055*(y-.22)),rrEdge(y-1.323)*rrEdge(.52-x));
  let twill=sin(484.*(s+y))*sin(242.*(s-y))*(1.-smoothstep(.003,.012,length(fwidth(q))));
  c=mix(c,coal*(1.+.27*twill),tail);
  let slash=max(rrTri(q,vec2f(.25,.42),vec2f(1.33,.53),vec2f(1.86,.869)),rrTri(q,vec2f(.35,.215),vec2f(2.51,.644),vec2f(1.34,.305)));
  c=mix(c,vec3f(.56,.005,.012),tail*slash);
  c=mix(c,coal,rrTri(q,vec2f(.024,.331),vec2f(1.07,.626),vec2f(.47,.39)));
  c=mix(c,milk,rrStripe(x-.044,.029));
 }else if(k==1){
  c=vec3f(.96,.332,.003);
  let base=rrEdge(.415+.326*(s-.6)-y)*rrEdge(s-.12)*rrEdge(2.56-s+.53*(y-.44));
  c=mix(c,coal,base);
  let cut=max(rrTri(q,vec2f(.02,.251),vec2f(.592,.971),vec2f(.474,.568)),rrTri(q,vec2f(.02,.251),vec2f(.475,.568),vec2f(1.568,1.046)));
  let tip=max(rrTri(q,vec2f(.343,.698),vec2f(.822,.95),vec2f(.724,.825)),rrTri(q,vec2f(1.017,.767),vec2f(1.506,.986),vec2f(2.41,1.087)));
  c=mix(c,milk,max(cut,tip));
  c=mix(c,coal,rrTri(q,vec2f(1.661,.242),vec2f(2.3,.33),vec2f(2.835,.965)));
  let kick=max(rrTri(q,vec2f(1.422,.26),vec2f(2.064,.222),vec2f(2.56,.813)),rrTri(q,vec2f(2.022,.358),vec2f(2.45,.395),vec2f(2.652,.754)));
  c=mix(c,milk,kick);
  c=mix(c,coal,rrTri(hood,vec2f(-.25,.48),vec2f(1.32,.24),vec2f(.98,.79)));
  c=mix(c,milk,rrTri(hood,vec2f(.04,.54),vec2f(1.41,.368),vec2f(.74,.521)));
 }else if(k==2){
  c=vec3f(.009,.043,.412);
  let a=y-(.55+.09*sin(4.7*s+1.)+.028*sin(9.3*s)+.098*smoothstep(.2,1.3,s));
  let path=a-.046*sin(6.15*s+a*3.)+.019*sin(10.*s-6.*a);
  let thread=max(rrStripe(path-.128,.007),max(rrStripe(path+.068,.009),rrStripe(path+.146,.004)));
  let strand=max(rrStripe(path,.019),rrStripe(path-.043,.0065));
  let crest=y-1.02-.045*sin(5.5*s)-.35*min(s-.95,0.);
  let fin=rrEdge(s-.55)*rrEdge(2.2-s)*max(rrStripe(crest,.012),rrStripe(crest+.048,.005));
  c=mix(c,vec3f(.012,.263,.892),thread*rrEdge(s-.25+.19*sin(y*9.)));
  c=mix(c,vec3f(.018,.758,1.),max(fin,strand*rrEdge(s+.18-1.85*(y-.21))));
  let wave=x-.366-.097*sin(5.*z)-.027*cos(13.*z);
  c=mix(c,vec3f(.023,.61,.96),rrEdge(z-1.01)*max(rrStripe(wave,.013),rrStripe(wave+.044,.005)));
 }else if(k==3){
  c=vec3f(.425,.728,.003);
  let rake=s-.61*(y-.32);
  let camo=max(rrStripe(rake-.344,.155)*rrEdge(.825-y),rrStripe(rake-1.006,.16)*rrEdge(y-.55));
  let low=max(skirt,rrEdge(.28+.197*floor(s*2.07-y)-y)*rrEdge(2.54-s));
  let bark=max(rrTri(q,vec2f(-.35,.477),vec2f(.875,.481),vec2f(1.702,1.08)),rrTri(q,vec2f(.134,.833),vec2f(1.066,1.25),vec2f(.699,.86)));
  c=mix(c,coal,max(max(camo,bark),low));
  c=mix(c,coal,max(rrEdge(x-.28)*nose,rrEdge(.264-x)*rrEdge(z-1.16)));
  c=mix(c,coal,rrEdge(.683-y)*rear);
 }else if(k==4){
  c=milk;
  let rake=s-1.02*(y-.22);
  c=mix(c,slate,max(rrStripe(rake-1.26,.042),max(rrStripe(rake-1.978,.084),skirt)));
  let rail=rrStripe(rake-1.103,.078)*rrEdge(1.1-y);
  let flash=max(rrStripe(rake-.457,.094)*rrEdge(.737-y),rrStripe(y-.346,.069)*rrEdge(.582-s)*rrEdge(s+.545));
  let cap=rrEdge(y-1.06+.02*s);
  let bonnet=rrEdge(z-.91)*max(rrStripe(hoodLine,.083),rrStripe(hoodLine-.16,.022));
  let sash=max(rrStripe(p.x+.112,.095),rrStripe(p.x-.031,.016))*rear;
  c=mix(c,orange,max(max(cap,bonnet),max(sash,max(rail,flash))));
 }else{
  c=vec3f(.197,.012,.472);
  let t=vec2f(s-.89*y,y);
  let crystal=vec2f(t.x*2.77,t.y*4.52-.83*t.x);
  let cell=floor(crystal);
  let uv=fract(crystal);
  let aa=max(vec2f(.004),.6*fwidth(crystal));
  let v=fract(.373*cell.x+.618*cell.y);
  let width=uv.y-.077-(.32+.44*v)*uv.x;

  let blade=min(min(uv.x-.04,.99-uv.x),min(width-.03,.23*(1.-uv.x)+v*.31-width));
  let jewel=min(min(uv.x-.16,.935-uv.x),min(.76-uv.y-.78*uv.x,.66*uv.x+uv.y-.43));
  let glint=mix(vec3f(.319,.243,.619),milk,smoothstep(-aa.y,aa.y,width-.142*(1.-uv.x)));
  let bank=rrEdge(s-.064-.955*(y-.24))*rrEdge(1.269-y)*rrEdge(2.16+1.12*(y-.23)-s);
  let shard=select(blade,jewel,v>.63);
  let cover=smoothstep(-aa.y,aa.y,shard)*(1.-smoothstep(.13,.66,aa.y));
  c=mix(c,glint,cover*bank*(.54+.46*v));
  let longCut=max(rrTri(q,vec2f(.325,.362),vec2f(1.524,1.202),vec2f(1.095,.815)),rrTri(q,vec2f(.421,.222),vec2f(.81,.47),vec2f(.788,.339)));
  c=mix(c,milk,longCut);
  c=mix(c,slate,rrTri(hood,vec2f(.087,.545),vec2f(.926,.327),vec2f(1.248,.735)));
  c=mix(c,milk,rrTri(hood,vec2f(.445,.635),vec2f(1.244,.566),vec2f(.944,.504)));
 }
 return c;
}
