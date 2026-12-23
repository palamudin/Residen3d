// The software driver view uses a cached, layered projection of the Virek
// fascia. The wheel is separate from the binnacle so the gauge stays fixed
// and a hand-over-hand turn can pass in front of it. No work until camera 7.
function makeLiteCockpit(){
 const circle=2*Math.PI;
 function sheet(w,h){
  const el=document.createElement('canvas');el.width=w;el.height=h;return el
 }
 const dash=sheet(2304,904),wheel=sheet(600,600);
 let g=dash.getContext('2d');
 function stops(gradient,tints){
  for(let i=0;i<tints.length;i++){
   const color=tints[i];
   if(Array.isArray(color))gradient.addColorStop(...color);
   else gradient.addColorStop(i/(tints.length-1),color)
  }
  return gradient
 }
 const grad=(x,y,u,v,...tints)=>stops(g.createLinearGradient(x,y,u,v),tints);
 const vert=(a,b,...colors)=>grad(0,a,0,b,...colors);
 const halo=(x,y,r,...colors)=>stops(g.createRadialGradient(x,y,0,x,y,r),colors);
 function path(commands,fill,stroke,width=1){
  const p=new Path2D(commands);
  if(fill){g.fillStyle=fill;g.fill(p)}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke(p)}
  return p
 }
 function line(x,y,u,v,color,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.lineWidth=width;g.strokeStyle=color;g.stroke()
 }
 function rect(x,y,w,h,color,r=0){
  g.fillStyle=color;
  if(!r){g.fillRect(x,y,w,h);return}
  g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
 }
 function disc(x,y,r,color,edge,width=1){
  g.beginPath();g.arc(x,y,r,0,circle);
  if(color){g.fillStyle=color;g.fill()}
  if(edge){g.lineWidth=width;g.strokeStyle=edge;g.stroke()}
 }
 function text(t,x,y,size,color,font='Bar, Arial',align='center'){
  g.fillStyle=color;g.font='bold '+size+'px '+font+', sans-serif';
  g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y)
 }
 function screw(x,y,r=6){
  disc(x,y+1,r+1.7,'#020509');
  disc(x,y,r,vert(y-r,y+r,'#afb3b6','#42474d','#202127','#6a6c70'));
  g.save();g.translate(x,y);g.rotate((x+y)*.1);g.scale(r*.46,r*.46);
  path('M-1 0L-.5 -.866H.5L1 0L.5 .866H-.5Z','#101116');g.restore()
 }
 // Fine pressed grain for the dash and a deeper suede pile on the rim.
 // Apply once, leaving the transparent windscreen and instrument glass clean.
 function grain(layer,power){
  const data=g.getImageData(0,0,layer.width,layer.height),p=data.data;
  let rng=71;
  for(let i=0;i<p.length;i+=4){
   if(p[i+3]<249||p[i+1]<8)continue;
   rng=Math.imul(rng,1664525)+1013904223;
   const n=((rng>>>24)-128)*power;
   p[i]+=n;p[i+1]+=n;p[i+2]+=n
  }
  g.resetTransform();g.putImageData(data,0,0)
 }
 function carbon(){
  const tile=sheet(12,12),h=tile.getContext('2d');
  h.fillStyle='#0d1015';h.fillRect(0,0,12,12);
  for(let i=-2;i<5;i++)for(let j=0;j<4;j++){
   const x=i*3,y=j*3;
   if(((i+j)&3)>1)continue;
   h.fillStyle='#22272d';h.fillRect(x,y,5,2);
   h.fillStyle='#363c42';h.fillRect(x+1,y,3,1)
  }
  return g.createPattern(tile,'repeat')
 }
 const weave=carbon();
 function wordmark(x,y,w,ink){
  g.save();g.translate(x,y);g.transform(1,0,-.19,1,0,0);
  // Geometric VIREK script, stamped on the hub and passenger inlay.
  g.scale(w/100,w/100);
  path('M0 0H6L12 12L18 0H24L15 17H9ZM26 0H31V17H26ZM35 0H52Q57 0 57 5V7Q57 11 52 11L58 17H51L44 9V8H51V4H40V17H35ZM61 0H79V4H66V6.5H78V10.5H66V13H79V17H61ZM82 0H87V6L94 0H101L91 8L102 17H94L87 10V17H82Z',ink);
  g.restore()
 }
 g.translate(352,0);g.lineJoin='round';g.lineCap='round';
 // Laminated strip, red bonnet, black washer rail and two parked wipers.
 rect(-352,0,2304,578,vert(0,574,'#14253785',[.20,'#2948622e'],[.52,'#71939103'],[.84,'#dae5f708'],'#d6edff21'));
 path('M322 624Q550 499 949 505Q1390 502 1630 568L1660 666H325Z',
   vert(505,584,'#ff887c','#e33929','#bd1a19','#70201c','#190f11'),'#510709',2);
 path('M360 597Q495 529 740 516Q640 527 599 611ZM1420 559Q1356 509 1186 515Q1266 527 1304 567Z',
   grad(350,541,1347,547,'#ff9584','#ffe2e286','#f7452988','#ff9697'));
 path('M406 585Q650 504 805 512M1545 567Q1460 514 1260 517',null,'#6f1616',2);
 for(let j=0;j<3;j++){
  path('M'+(614-j*10)+' '+(535+j*7)+'l127 -8l-7 5l-126 9Z','#241b1c','#ffaaa360',1)
 }
 path('M310 589Q800 504 1700 558L1642 656H310Z','#16151a');
 path('M360 561Q834 514 1451 551',null,'#07080a',8);
 path('M361 557Q830 510 1450 547',null,'#6f7173',1.3);
 path('M570 564L783 533L803 534L584 575ZM1170 559L1321 543L1351 544L1181 570Z','#222427','#08090c',3);
 // A-pillar, cage tubes, header and left side glass.
 path('M-352 0H1952V118Q1612 65 1133 59Q435 53 16 107L-352 156Z',
   vert(0,123,'#030407','#0e1319','#323740','#0a0e11'));
 path('M-352 0H1952V34Q982 -4 -352 89Z','#06090d');
 path('M-72 85Q758 -11 1799 55',null,'#61667399',2);
 path('M-112 0H125L414 595L265 613Z',
   grad(102,270,201,212,'#030508','#313841','#161b21','#030608','#272f35'));
 path('M-90 0L286 589L273 600L-104 1Z',vert(0,560,'#581317','#ea3522','#952019'));
 path('M31 -5L363 593',null,'#030409',67);
 path('M38 -5L370 593',null,grad(148,251,214,215,'#101117','#303339','#535961','#181b21','#07080b'),54);
 path('M49 -3L376 586',null,'#b2b9c738',2);
 for(let y of [126,438]){
  const x=38+y*.555;
  g.save();g.translate(x,y);g.rotate(-.506);
  rect(-39,-28,78,56,vert(-28,28,'#040507','#4c4f50','#0a0c0e'),6);
  rect(-39,-25,78,48,grad(-39,0,39,0,'#0b0d0f','#4a4b4e','#17181c','#0a0b0e'),4);
  screw(-19,0,5);screw(22,0,5);g.restore()
 }
 path('M1758 0L1548 605L1679 618L1928 0Z',grad(1662,268,1788,319,'#050609','#363c41','#15161d','#06070a'));
 path('M1789 4L1572 597',null,'#69747e',3);
 // Light-catching bevels, rounded door skins and red stitched insert.
 path('M-352 510L320 592L511 909H-352ZM1630 575L1952 532V904H1460Z',
   vert(517,879,'#373f47','#101215','#181d23','#080a0e'));
 path('M-352 553L331 632M1687 626L1952 593',null,'#0b0c0e',16);
 path('M-324 566L306 643M1705 637L1952 604',null,'#63666a',1.6);
 path('M-352 687L356 731L402 900H-352Z',weave,'#080b0f',3);
 path('M-352 687L353 731L405 907H-352Z',grad(-35,658,23,905,'#49586442','#090a0dac','#0a0b0fee'));
 path('M-22 762L273 775L309 803L4 796Z',vert(757,801,'#911c15','#f14834','#87140f','#481612'));
 path('M13 761L253 770L246 805L2 802Z',grad(13,757,174,764,'#e74429','#741813','#250c0c'));
 g.setLineDash([3,3]);line(28,768,208,775,'#ff927c77',1.4);line(37,792,208,799,'#ff927c66',1.4);g.setLineDash([]);
 rect(19,748,45,60,vert(749,806,'#6a7378','#191b20','#090a0c'),6);
 rect(21,753,41,51,grad(21,0,62,0,'#13171a','#484b4e','#131417'),4);
 screw(42,779,10);
 rect(226,766,89,47,vert(766,810,'#616263','#16171c','#07080a'),10);
 rect(235,774,70,24,'#020306',6);
 line(266,782,315,785,'#8a8e92',5);
 // The padded, matte dash deck has a curved highlight running out toward
 // the far end of the passenger side. Panel joins sit on the tangent below.
 const dashOutline=path('M215 904L246 696Q272 550 446 548Q996 519 1592 551Q1764 559 1874 693L1940 904Z',
   vert(535,907,'#2a2d30','#41464a','#222730','#06070b','#101217'));
 path('M258 657Q479 582 735 601Q1405 599 1808 654L1897 905H193Z',
   vert(623,901,'#25272b','#0e1013','#08090e'),'#060709',4);
 path('M261 644Q545 550 805 585Q1406 572 1793 640',null,'#16191c',2);
 g.setLineDash([5,3]);
 path('M260 640Q551 547 802 581Q1406 568 1796 636',null,'#c3422c',1.6);
 g.setLineDash([]);
 path('M1093 657Q1410 623 1847 672L1895 847Q1490 815 1089 867Z',weave,'#030509',6);
 path('M1095 657Q1470 624 1852 680L1898 860Q1497 804 1081 893Z',
   vert(630,826,'#768ba030','#090c114e','#040407b0'));
 path('M1090 649Q1499 616 1836 662',null,'#777b80',1.6);
 path('M1240 816Q1501 778 1860 809',null,'#9d251a',5);
 path('M1252 812Q1501 775 1861 805',null,'#e1422f',1.4);
 wordmark(1428,699,109,'#9ea0a2');
 text('MOTORSPORT',1480,729,10,'#929392');
 function vent(x,y,r,tilt){
  g.save();g.translate(x,y);g.rotate(tilt);g.scale(.91,1);
  disc(0,4,r+9,'#040507');disc(0,0,r+6,vert(-r,r,'#080b0e','#55585a','#1e2224','#999b9b'));
  disc(0,0,r+3,grad(-r,-r,r,r,'#6e7175','#27292b','#15181d','#363b41'));
  disc(0,0,r,vert(-r,r,'#aaadb1','#50585d','#292b2d','#55575b','#161a20'));
  disc(0,0,r-7,'#080a0d','#3a3c3f',2);
  disc(0,0,r-14,halo(0,0,r-15,'#000','#080b0e','#16181c','#030507'));
  for(let j=-3;j<=3;j++){
   const y=j*r*.203,w=Math.sqrt((r-12)**2-y*y);
   path('M'+(-w)+' '+y+'h'+2*w+'l-4 6h'+(8-2*w)+'Z',vert(y,y+6,'#57595d','#16181b','#07090c'))
  }
  rect(-6,10,23,9,vert(10,19,'#b1b5b9','#393f43','#14161a'),2);
  g.restore()
 }
 vent(378,731,70,.18);vent(1179,707,60,-.1);vent(1320,701,54,-.14);
 // Inclined aluminium switch panel. Switches are physical cabin trim.
 g.save();g.transform(1,-.038,-.105,1,1100,800);
 rect(-5,-6,293,151,'#030508',12);
 rect(0,0,283,140,vert(0,110,'#676767','#14171c','#43474b'),9);
 rect(2,2,279,137,grad(0,0,284,82,'#12151b','#2d333a','#101319'),8);
 for(const x of [11,272])screw(x,11,4);
 for(const [i,label] of ['IGN','PUMP','FAN','LIGHTS'].entries()){
  const x=39+i*67;
  text(label,x,25,12,'#c7c9c9');
  disc(x,58,17,'#0b0d11','#17191b',5);
  disc(x,56,14,vert(41,70,'#c6c6c7','#45474b','#16171a'));
  disc(x,56,9,'#06080a');line(x,59,x-1,48,'#979797',7);
  rect(x-5,36,9,19,grad(x-5,0,x+4,0,'#82190d','#ff6237','#9e1d0e'),3);
  for(const sign of [-1,1])rect(x+sign*23-2,37,4,41,grad(x+sign*23-2,0,x+sign*23+2,0,'#302e2d','#bdbbbb','#383738'),2)
 }
 g.restore();
 // Instrument binnacle. Leave a high, clear arc for the shift lights.
 path('M449 904L472 690Q494 568 625 556Q800 537 977 556Q1113 570 1139 721L1121 904Z',
   vert(545,761,'#616570','#282e34','#080a0d','#080a0d'),'#15191d',2);
 path('M469 904L489 705Q510 589 621 577Q790 551 972 576Q1086 591 1121 727L1092 904Z',weave);
 path('M469 904L489 705Q510 589 621 577Q790 551 972 576Q1086 591 1121 727L1092 904Z',
   vert(548,762,'#56627064','#0c0d10a4','#07080bef'),'#171920',3);
 path('M517 900L542 695Q551 627 631 610Q798 584 960 609Q1029 621 1050 688L1076 900Z',
   vert(594,770,'#050609','#181a1e','#05060b'),'#47494a',2);
 path('M511 653Q566 545 803 560Q1023 549 1080 662',null,'#0b0b0c',2);
 g.setLineDash([5,4]);
 path('M513 649Q565 542 803 557Q1025 547 1080 658',null,'#a33720',1.8);
 g.setLineDash([]);
 for(const x of [593,1008])screw(x,648,5);
 rect(657,569,286,28,vert(569,597,'#1a1d22','#040508','#525862'),9);
 rect(660,571,280,23,'#040507',7);
 for(let i=0;i<13;i++)disc(680+i*20,582,6.2,i<7?'#19312c':i<10?'#392916':'#3b1415','#0d0e10',1.5);
 rect(600,659,400,196,vert(659,850,'#15171a','#595b5e','#111215'),18);
 rect(603,663,394,187,vert(660,842,'#1b2128','#060710','#10141c'),16);
 path('M609 668H983L786 842H610Z',grad(600,640,916,833,'#8aafdc19','#738ba701'));
 // 0–8000 rpm. The red sector starts at the 7200 rpm cut.
 const dx=740,dy=765,angle=value=>-3.805+4.47*value/8000;
 disc(dx,dy,80,vert(681,841,'#070b0f','#45494e','#12151b'));
 disc(dx,dy,76,halo(dx,dy,75,'#222932','#101720','#080b12'));
 g.save();g.translate(dx,dy);
 for(let i=0;i<=40;i++){
  const a=angle(i*200),x=Math.cos(a),y=Math.sin(a),major=i%5===0;
  const hot=i>=36?'#ff5037':major?'#edf2fb':'#758598',r=major?57:64;
  line(71*x,71*y,r*x,r*y,hot,major?3:1.2);
  if(major)text(i/5,x*48,y*48,15,hot)
 }
 g.beginPath();g.arc(0,0,73,angle(7200),angle(8000));g.lineWidth=4;g.strokeStyle='#e93626';g.stroke();
 text('RPM × 1000',0,28,10,'#c8cbd1');g.restore();
 rect(825,705,53,72,'#090d12',6);
 text('GEAR',851,702,10,'#f3a679');
 text('KM/H',912,774,12,'#c5d0d7');
 line(830,791,947,791,'#485c68',1.6);text('RPM',930,806,10,'#b9c1c6');
 grain(dash,.035);
 // Deep dish three-spoke wheel, suede with a hand-stitched inner return.
 g=wheel.getContext('2d');g.translate(300,300);g.lineJoin='round';
 const wx=800,wy=914,diameter=1.15,tilt=.934;
 disc(0,0,249,null,'#040507',77);
 disc(0,0,249,null,halo(0,0,288,'#000',[.724,'#0a0c0e'],[.762,'#171a20'],[.833,'#373b41'],[.891,'#26292e'],[.95,'#13161d'],'#090b10'),71);
 disc(0,0,281,null,'#67696b80',1.6);
 disc(0,0,224,null,'#05070a',4);
 g.setLineDash([6,4]);disc(0,0,224,null,'#a73f29',2);g.setLineDash([]);
 // Small wear marks along the inner rim stand out under the sunlight.
 for(let i=0;i<175;i++){
  const a=circle*i/175,x=Math.cos(a),y=Math.sin(a);
  line(221*x,221*y,227*x+3*y,227*y-3*x,'#080a0c9e',1)
 }
 for(const sign of [-1,1]){
  g.save();g.scale(sign,1);
  path('M214 -162Q250 -161 272 -86Q305 36 249 150L191 111Q213 61 194 20L180 -44Q183 -67 190 -74Q175 -130 214 -162Z',
    grad(184,-12,286,-30,'#080a0c','#22242b','#353b42','#1b1d23','#06090f'),'#07080c',3);
  path('M215 -156Q203 -128 210 -91Q219 -64 202 -46M235 115Q266 50 255 16',null,'#a4a6aa4e',2);
  path('M190 -82Q223 -59 282 -98M191 111Q221 116 251 149',null,'#050609',3);
  // Perforated leather and recessed lever paddles.
  for(let j=-9;j<15;j++)for(let i=0;i<6;i++){
   const y=j*9,x=Math.sqrt(233**2-y*y)+i*8+((j&1)?4:0);
   if(y< -71&&i<4||y>109&&i<3)continue;
   disc(x,y+1,1.7,'#888b8e48');disc(x,y,1.8,'#07090a')
  }
  path('M117 -7L156 -116L175 -124L185 -115L161 51L119 54Z',grad(129,0,184,12,'#111418','#484a50','#171a1e'),'#06090d',3);
  line(158,-94,173,-94,'#eee',2.7);
  if(sign===1)line(165,-101,165,-87,'#eee',2.7);
  // Sculpted metal spokes and the shallow button housings.
  path('M23 -49L171 -68Q217 -67 219 -27L219 17Q216 37 191 45L83 58Q48 77 46 147L39 241H0V-48Z',
    vert(-62,109,'#3e464e','#11161a','#0e0f14','#1d1e22','#090a0b'),'#050609',5);
  path('M43 45L204 15L219 -24L202 -54L38 -39Z',weave,'#090c0e',4);
  path('M79 -41L162 -51L135 -28L82 -16Z','#08090b','#393f46',2);
  path('M49 58L190 35Q213 30 216 5',null,'#50535a',4);
  path('M72 25L125 23L97 10L74 7Z','#08090c','#46484c',1.5);
  disc(172,-24,25,'#11161c','#494e50',2);
  disc(172,-24,20,vert(-45,-1,'#030305','#2d3237','#141517'));
  disc(172,-26,14,vert(-41,-13,sign>0?'#ffb36a':'#ff7770',sign>0?'#f46626':'#d02514','#641916'));
  screw(101,-7,6);screw(203,12,4);g.restore()
 }
 path('M-25 64L0 52L25 64L16 194L0 214L-16 194Z',weave,'#343942',3);
 disc(0,0,89,vert(-88,85,'#383c43','#15171b','#0a0b0d'),'#06070a',5);
 disc(0,0,80,halo(-9,-16,87,'#55585b','#22252b','#15191e','#363a41'));
 for(let i=0;i<6;i++)screw(Math.cos(i*circle/6)*69,Math.sin(i*circle/6)*69,7);
 disc(0,0,56,'#04070a','#454c54',2);
 disc(0,-1,50,vert(-51,49,'#41474d','#141820','#080b0e'));
 wordmark(-31,-31,62,'#eeeef0');path('M-23 -17H23L17 -14H-29Z','#d74120');
 function stripe(yellow){
  g.beginPath();g.arc(0,0,286,-1.631,-1.511);g.arc(0,0,210,-1.511,-1.631,true);g.closePath();
  g.fillStyle=yellow;g.fill();g.strokeStyle='#141315';g.lineWidth=2;g.stroke()
 }
 stripe(vert(-286,-210,'#684416','#f5a11e','#ffe464','#e79b18','#58360b'));
 grain(wheel,.059);
 // Project the same advancing fracture tips used on the body into the
 // illustrated windscreen and side windows. Keep cracks behind the pillars,
 // seat-side trim and dashboard. No extra surface until the first strike.
 const windows=[
  [7,'M126 0H1757L1566 548Q998 517 418 548L387 538Z'],
  [1,'M-352 155L-27 114L262 584L-352 510Z'],
  [4,'M1890 110L1952 119V532L1709 563Z']
 ];
 let film,owner,painted=0,finished=0,stamp=0,mask=0,amber;
 function panePoint(p,u,v){
  // Perspective along the sloping laminate, with the bottom edge curving
  // over the instrument panel and its far lip meeting the bonnet.
  if(p===7){
   const t=1.75*v/(1+.75*v);
   return [152+221*t+u*(1594-377*t),46+137*(u-.57)**2+t*(498-68*(u-.39)**2)]
  }
  return [p===1?-91+390*v-(1-u)*1000:1930-235*v+(1-u)*720,93+482*v]
 }
 function glaze(cage,warm){
  let count=0,bits=0;
  for(const [p] of windows){
   const n=cage.fractures[p]?.segments.length;
   if(!n||p!==7&&cage.glass[p]>.66)continue;
   count+=n;bits|=1<<p
  }
  if(!count){owner=null;return}
  // The simulation appends new branches. Once the tips settle a single
  // cached image survives orbit, camera switches and surface changes.
  const time=cage.time;
  if(owner!==cage||count!==painted||mask!==bits||warm!==amber||stamp>time||stamp<finished&&stamp!==time){
   film??=sheet(2304,594);
   const h=film.getContext('2d');
   h.clearRect(0,0,2304,594);h.save();h.translate(352,0);h.lineCap='round';
   h.clip(new Path2D('M-352 157L16 108Q435 54 1133 60Q1612 66 1952 119V594H-352Z'));
   owner=cage;painted=count;mask=bits;amber=warm;stamp=time;finished=0;
   for(const [p,outline] of windows){
    if(!(bits&(1<<p)))continue;
    h.save();h.clip(new Path2D(outline));
    const strokes=Array.from({length:8},()=>new Path2D());
    for(const [u,v,s,t,birth,end,width,shine] of cage.fractures[p].segments){
     finished=Math.max(finished,end);
     if(time<=birth)continue;
     const k=end<=time?1:(time-birth)/(end-birth);
     const [x,y]=panePoint(p,u,v),[a,b]=panePoint(p,u+(s-u)*k,v+(t-v)*k);
     // Tilted facets throw short flashes along the bright lip. Heavier
     // stems get more width, leaving the fine side branches translucent.
     const incidence=Math.abs((a-x)*.45+(b-y)*.89)/Math.max(.1,Math.hypot(x-a,y-b));
     const weight=lim(Math.round(width*3.6+shine*(1.5+1.3*incidence)-.75),0,7);
     strokes[weight].moveTo(x,y);strokes[weight].lineTo(a,b)
    }
    for(let i=0;i<8;i++){
     const w=.54+i*.16;
     h.save();h.translate(.32,.64);h.strokeStyle='#102632';h.globalAlpha=.24+.047*i;
     h.lineWidth=w+.58;h.stroke(strokes[i]);h.restore();
     h.strokeStyle=warm?'#fff7e5':'#e6f5ff';h.globalAlpha=.41+.083*i;
     h.lineWidth=w;h.stroke(strokes[i])
    }
    h.restore()
   }
   h.restore()
  }
  g.drawImage(film,-352,0)
 }
 // Keep the gauge and shift lights fixed as the rack turns the spokes.
 return function paint(ctx,W,H,car,cam,sunSide,sunAhead){
  g=ctx;
  const scale=Math.max(H/900,W/2304);
  g.save();g.translate(W*.5,H);g.scale(scale,scale);g.translate(-800,-900);
  g.save();g.translate(-352,0);g.drawImage(dash,0,0);g.restore();
  if(car.structure?.fractures)glaze(car.structure,cam.light===1);
  const glass=lim((sunAhead-.44)*1.6);
  const hit=800+sunSide*880;
  if(glass>.01){
   g.globalAlpha=glass*.53;
   rect(hit-470,14,940,548,halo(hit,115,452,cam.light===1?'#ffd3a695':'#e8f2ff85','#d2eaff00'));
   g.globalAlpha=1
  }
  // Moving skylight falls across the shoulders of the dashboard.
  g.globalAlpha=.48+.38*glass;
  g.save();g.clip(dashOutline);
  rect(hit-282,274,564,564,halo(hit,553,282,cam.light===1?'#ffd6a431':'#d8edff2a','#8dbdff00'));
  g.restore();
  g.globalAlpha=1;
  const rpm=lim(car.rpm||0,0,8000);
  for(let i=0;i<13;i++){
   if(rpm<2970+337*i)break;
   const x=680+i*20,col=i<7?'#46ffc1':i<10?'#ffc841':'#ff4032';
   disc(x,582,16,halo(x,582,16,col+'af',col+'00'));disc(x,582,5.2,col);disc(x-1,581,2.4,'#ffffffbb')
  }
  const gear=car.gear===-1?'R':car.gear||'N';
  text(gear,851,741,58,'#ff9b4b','Race, Arial');
  text(Math.round(Math.abs(car.speed)*3.6),911,742,42,'#e6f9ff','Race, Arial');
  text(Math.round(rpm),885,806,17,'#e6f9ff','monospace');
  g.save();g.translate(dx,dy);g.rotate(angle(rpm));
  path('M-11 -3L70 -1L70 1L-11 3Z','#ff4e31','#b91a10',1.4);
  line(17,-1,68,-1,'#ffd0b2',1);
  disc(0,0,9,'#181d20','#606770',2);disc(0,0,4,'#ea4429');g.restore();
  g.translate(wx,wy);g.scale(diameter,diameter*tilt);
  g.rotate(steeringRotation(car));g.drawImage(wheel,-300,-300);
  g.restore()
 }
}
