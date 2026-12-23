// Printed dial markings and the LCD use a compact 4 by 7 font. One hex
// digit per row, read top-to-bottom. Labels pack five bits per character.
const dashFont=array<u32,32>(
 // 0123456789
 0x6999996u,0x2622227u,0x691248fu,0xe11611eu,0x1399f11u,0xf88e11eu,0x688e996u,0xf112244u,0x6996996u,0x6997116u,
 // ABCDEFGHIKLMNOPRSTUV/ and space
 0x699f999u,0xe99e99eu,0x7888887u,0xe99999eu,0xf88e88fu,0xf88e888u,0x788b997u,0x999f999u,0x7222227u,0x99aca99u,0x888888fu,0x9ff9999u,0x9ddbb99u,0x6999996u,0xe99e888u,0xe99ea99u,0x788611eu,0xf666666u,0x9999996u,0x9999966u,0x1122244u,0x0000000u);
const LCD_KMH=588467u;
const LCD_RPM=22297u;
const LCD_ALT_M=23064202u;
const LCD_TO_GO=24674043u;
const LCD_KM=691u;
const LCD_NAV=30038u;

fn dashBit(glyph:u32,x:i32,y:i32)->f32{
 let bit=u32(27-y*4-x)&31u;
 return select(0.,f32((glyph>>bit)&1u),x>=0&&x<4&&y>=0&&y<7);
}
fn dashText(p:vec2f,h:f32,bits:u32,count:u32)->f32{
 // Filter the printed ink at fractional pixel positions. No derivatives
 // here, since the instrument face is one branch of the car material.
 let r=p*vec2f(7.,-7.)/h+vec2f(2.75*f32(count),3.);
 if(r.y< -1.||r.y>=7.||r.x<0.||r.x>=5.5*f32(count)){return 0.;}
 let idx=u32(r.x/5.5);
 let glyph=dashFont[(bits>>(idx*5u))&31u];
 let uv=r-vec2f(5.5*f32(idx)+1.25,0.);
 let f=smoothstep(vec2f(.06),vec2f(.94),fract(uv));
 let x=i32(floor(uv.x));let y=i32(floor(uv.y));
 return mix(mix(dashBit(glyph,x,y),dashBit(glyph,x+1,y),f.x),
            mix(dashBit(glyph,x,y+1),dashBit(glyph,x+1,y+1),f.x),f.y);
}
fn dashNumber(p:vec2f,h:f32,value:u32)->f32{
 let v=min(value,9999u);
 let count=1u+u32(v>=10u)+u32(v>=100u)+u32(v>=1000u);
 var bits=0u;
 var n=v;
 for(var i=0u;i<count;i++){
  bits=(bits<<5u)|(n%10u);n/=10u;
 }
 return dashText(p,h,bits,count);
}
fn dashRule(d:f32,w:f32)->f32{
 return 1.-smoothstep(w-.52,w+.52,abs(d));
}

// Large segmented digits use a separate, slightly oblique face. Coordinates
// are in units of half the display cap height.
fn digitLamp(q:vec2f,g:i32)->f32{
 let p=vec2f(q.x-.083*q.y,q.y);
 let width=.138;
 if(g<0){
  let stem=lineDist(p,vec2f(-.5,-.87),vec2f(-.5,.87));
  let topHalf=max(abs(p.x)-.48,abs(p.y-.46)-.4);
  let leg=lineDist(p,vec2f(-.16,.04),vec2f(.53,-.89));
  return 1.-smoothstep(.087,.178,min(stem,min(abs(topHalf),leg)));
 }
 let mask=array<u32,10>(63u,6u,91u,79u,102u,109u,125u,7u,127u,111u)[clamp(g,0,9)];
 let v=abs(p);
 let horizontal=select(select(8u,1u,p.y>0.),64u,v.y<.43);
 let vertical=select(select(16u,32u,p.y>0.),select(4u,2u,p.y>0.),p.x>0.);
 let y=abs(v.y-select(.86,0.,v.y<.43));
 let a=select(1.,max(y,v.x-.50+y*.64),(mask&horizontal)!=0u);
 let b=select(1.,max(abs(v.x-.47),abs(v.y-.43)-.44+.53*abs(v.x-.47)),(mask&vertical)!=0u);
 let corner=select(1.,lineDist(p,vec2f(.41,.85),vec2f(.11,.64)),g==1);
 return 1.-smoothstep(width-.045,width+.045,min(a,min(b,corner)));
}

fn dialFace(p:vec2f,tach:bool,rpm:f32,kph:f32)->vec3f{
 let r=length(p);
 let radial=p/max(.01,r);
 let a=atan2(p.x,p.y+.00001);
 let t=(a+2.34)/4.68;
 let divisions=select(7.,8.,tach);
 let value=select(sat(kph/280.),sat(rpm/8000.),tach);
 let hot=tach&&t>=.90;
 let white=vec3f(.63,.76,.815);let oxide=vec3f(1.21,.041,.006);
 let ink=select(white,oxide,hot);
 let edge=.5+.5*dot(radial,vec2f(-.55,.82));
 // Charcoal face, recessed flange, fine highlight from the turned rim.
 var col=vec3f(.0042,.0064,.0096)*(1.+.74*edge+.2*cos(r*3.1));
 col+=vec3f(.019,.024,.031)*(1.-smoothstep(0.,35.,r));
 col+=vec3f(.036,.044,.061)*smoothstep(48.,52.,r);
 col+=vec3f(.45,.48,.52)*(.07+.79*edge*edge)*dashRule(r-53.8,.64);
 col+=vec3f(.063,.077,.09)*dashRule(r-50.6,.45)*edge;
 let major=clamp(round(t*divisions),0.,divisions);
 if(t>=-.006&&t<=1.006){
  let minor=round(t*divisions*5.);
  let d=abs(t*divisions-major)*r*4.68/divisions;
  let f=abs(t*divisions*5.-minor)*r*.936/divisions;
  let longMark=dashRule(d,.87)*smoothstep(39.,40.,r);
  let shortMark=dashRule(f,.41)*smoothstep(44.,45.,r);
  col+=ink*max(longMark,.64*shortMark)*(1.-smoothstep(48.,49.,r));
  if(hot){col+=oxide*.83*dashRule(r-49.1,1.);}
 }
 let theta=major*4.68/divisions-2.34;
 // Leave room to each side of the three-digit labels at noon and 3 o'clock.
 let spacing=select(select(29.5,27.5,major==6.),32.,tach||major==3.||major==4.);
 let label=p-vec2f(sin(theta),cos(theta))*spacing;
 let number=u32(major)*select(40u,1u,tach);
 col+=select(white,oxide,tach&&major==8.)*dashNumber(label,select(8.,9.4,tach),number);
 let caption=select(LCD_KMH,LCD_RPM,tach);
 col+=vec3f(.235,.34,.41)*dashText(p+vec2f(select(2.,0.,tach),17.),6.4,caption,select(4u,3u,tach));
 if(tach){
  let j=p+vec2f(8.,25.);
  let times=dashRule(lineDist(abs(j),vec2f(0.),vec2f(1.5)),.38);
  col+=white*.4*(times+dashText(j-vec2f(10.4,0.),5.,1u,4u));
 }
 // A tapered red pointer has a contrasting ridge and a shadow cast on the print.
 let angle=value*4.68-2.34;
 let dir=vec2f(sin(angle),cos(angle));
 let q=vec2f(dot(p,vec2f(dir.y,-dir.x)),dot(p,dir));
 let width=1.5-.88*sat(q.y/45.);
 let beam=smoothstep(-8.,-7.,q.y)*(1.-smoothstep(45.,46.,q.y));
 col*=1.-.78*beam*dashRule(q.x-1.74,width+.45);
 col+=beam*(oxide*dashRule(q.x,width)+vec3f(.71,.21,.04)*dashRule(q.x+.43,.4));
 let cap=vec3f(.014,.017,.02)+vec3f(.26,.31,.36)*edge*dashRule(r-4.8,.6);
 return mix(cap,col,smoothstep(5.2,6.,r));
}
fn panelGauges(p:vec2f)->vec3f{
 // Coordinates in millimetres on the original HT15 binnacle.
 let q=(p-vec2f(-.364,.911))*1000.;
 let rpm=C.bx.w;let kph=abs(C.extra.y)*3.6;
 let local=q-vec2f(select(-100.,100.,q.x>0.),0.);
 let r=length(local);
 var col=vec3f(.003,.0055,.0085);
 if(r<56.5){col=mix(dialFace(local,q.x<0.,rpm,kph),col,smoothstep(54.8,56.5,r));}
 if(abs(q.x)<41.){
  let white=vec3f(.81,.949,1.);
  let v=vec2f(q.x+4.,q.y);
  let led=v-vec2f(0.,47.);
  let bulb=clamp(round(led.x/6.8),-4.,4.);
  let distance=length(led-vec2f(bulb*6.8,0.));
  let colour=select(select(vec3f(.042,1.,.58),vec3f(1.5,.49,.02),bulb>=1.),vec3f(1.5,.04,.013),bulb>=3.);
  let on=smoothstep(5180.,5300.,rpm-bulb*410.);
  col+=colour*(.042+.98*on)*(1.-smoothstep(1.7,2.65,distance));
  col+=colour*.095*on*(1.-smoothstep(0.,5.8,distance));
  let gear=i32(C.hubs[0].w);
  let g=v-vec2f(0.,23.);
  let edge=max(abs(g.x)-15.,abs(g.y)-14.);
  col+=vec3f(.14,.172,.18)*dashRule(edge,.43);
  let amber=select(vec3f(1.3,.44,.08),vec3f(1.4,.063,.008),rpm>6760.||gear<0);
  if(gear==0){
   col+=amber*dashText(g,18.,22u,1u);
  }else{
   let off=select(0.,.32,gear==1);
   col+=amber*digitLamp(g/10.8+vec2f(off,0.),gear);
  }
  let speed=min(i32(round(kph)),999);
  let n=1+i32(speed>=10)+i32(speed>=100);
  let offset=f32(n-1)*.5;
  let slot=clamp(i32(round(v.x/20.7+offset)),0,n-1);
  let power=array<i32,3>(1,10,100)[n-1-slot];
  let dp=(v-vec2f((f32(slot)-offset)*20.7,-8.6))/13.6;
  col+=white*digitLamp(dp,speed/power%10);
  col+=vec3f(.28,.415,.5)*dashText(v+vec2f(0.,30.4),7.8,LCD_KMH,4u);
 }
 return col;
}

// Heading-up preview centred on the actual car. The readout shows altitude
// and kilometres to the road end in the current direction of travel.
fn cornerPreview(uv:vec2f)->vec3f{
 let p=(uv-.5)*vec2f(274.,128.);
 let way=select(-1.,1.,C.opts.w>=0.);
 let white=vec3f(.68,.798,.835);
 let muted=vec3f(.20,.321,.398);
 let gold=vec3f(1.05,.33,.044);
 var col=vec3f(.005,.011,.018);
 if(p.x>49.){
  let x=p.x-92.;
  let metres=u32(max(0.,round(C.body.y)));
  let remain=select(C.extra.x,19988.-C.extra.x,way>0.);
  let tenths=u32(max(0.,round(remain*.01)));
  col+=muted*dashText(vec2f(x,p.y-43.),9.,LCD_ALT_M,5u);
  col+=white*dashNumber(vec2f(x,p.y-20.),17.8,metres);
  col+=muted*dashText(vec2f(x,p.y+15.),9.,LCD_TO_GO,5u);
  let pad=select(-6.,-12.,tenths>=100u);
  col+=white*dashNumber(vec2f(x-pad,p.y+37.),16.4,tenths/10u);
  col+=white*(1.-smoothstep(1.,2.,length(vec2f(x-2.,p.y+43.))));
  col+=white*dashNumber(vec2f(x-11.,p.y+37.),16.4,tenths%10u);
  col+=muted*dashText(vec2f(x-28.,p.y+39.),8.4,LCD_KM,2u);
  col+=vec3f(.047,.064,.083)*dashRule(p.y,.54)*step(abs(x),32.);
  col+=vec3f(.081,.117,.155)*dashRule(p.x-50.,.77);
 }else{
  let m=(p+vec2f(44.,27.))*1.88;
  let grid=abs(fract(m*.01+.5)-.5);
  let ring=length(m);
  var d=10000.;var last=vec2f(0.);var ahead=1.;
  for(var i=-5;i<=25;i++){
   let station=clamp(C.extra.x+way*f32(i)*14.,0.,19988.);
   let j=u32(station)+24u;
   let dp=mix(spine[j].pos.xyz,spine[j+1u].pos.xyz,fract(station))-C.body.xyz;
   let next=vec2f(dot(dp,C.bx.xyz),dot(dp,C.bz.xyz));
   if(i> -5){
    let e=lineDist(m,last,next);
    if(e<d){d=e;ahead=select(.42,1.,i>0);}
   }
   last=next;
  }
  col=vec3f(.008,.018,.029)+.009*(1.-smoothstep(.0,.015,min(grid.x,grid.y)));
  col+=vec3f(.014,.019,.023)*dashRule((ring-100.)*.53,.61);
  col+=vec3f(.28,.36,.42)*dashText(p-vec2f(-114.,46.),9.6,LCD_NAV,3u);
  col*=.42+.58*smoothstep(5.,8.,d);
  col+=ahead*vec3f(.054,.435,.751)*(1.-smoothstep(3.,5.,d));
  col+=ahead*vec3f(.27,.286,.263)*(1.-smoothstep(.4,2.2,d));
  let arrow=max(abs(m.x)-.49*(21.-m.y),-m.y-12.+abs(m.x)*.45);
  col=mix(col,vec3f(.003,.005,.007),1.-smoothstep(2.,4.,arrow));
  col=mix(col,gold,1.-smoothstep(-1.,1.,arrow));
 }
 // Keep the glass cut-line dark at the recessed edge of the screen.
 return col*(.56+.44*smoothstep(.0,.065,min(.5-abs(uv.x-.5),.5-abs(uv.y-.5))));
}
