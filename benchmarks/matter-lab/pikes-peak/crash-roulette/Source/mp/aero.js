let bolts;
function coachwork(){
 let p;
 const lens=rgb(199,226,242);
 wheel=0;material=6;
 const carbon=rgb(32,35,41),edge=rgb(60,67,74),flap=rgb(192,30,29),amber=rgb(250,167,14),ice=rgb(213,220,233),snow=rgb(238,239,244),navy=rgb(23,52,156),lamp=rgb(255,35,7),hook=rgb(255,72,10);
 const X=axisX,Y=axisY,Z=axisZ,both=[-1,1],seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
 function attach(part,mask,group){
  choose(mask);p=part;rows.clear();
  const {id,groups}=VIREK_RIG;
  bolts=[];
  for(let i=0;i<id.length;i++)if(groups[id[i]]===group)bolts.push(i);
  if(!bolts.length)throw Error(group)
 }
 draw=(a,b,c,col)=>tri(a,b,c,col,col===lens?5:col===lamp?4:col===zinc||col===alloy?3:col===carbon||col===edge||col===black||col===iron?6:0,0,p);
 const slab=(x,y,z,w,h,d,c,r=3)=>press([x,y,z+d/2],X,Y,Z,rect(w/2,h/2,r),d,c,c,.975);
 // Cambered foil with kicked trailing edge, angled endplates and milled cheek risers.
 function blade(w,y,z,d,h,c){
  press([w,y,z],Z,Y,X,[[.5,0],[.44,.28],[.18,.43],[-.45,1],[-.5,.99],[-.5,.74],[-.14,.04],[.26,-.25],[.46,-.19]].map(([i,j])=>[i*d,j*h]),w*2,c,edge,.98)
 }
 function cheek(x,y,z,path,d,c){
  const s=x<0?-1:1;
  press([x,y,z],Z,Y,[s,0,0],path,d,c,c===carbon?edge:c,.94)
 }
 for(const [k,w,y,z,c] of [[1,935,1337,-2220,carbon],[2,717,1176,-2105,amber],[16,793,1280,-2170,snow],[32,783,1204,-2182,ice]]){
  attach(334,k,'boot');
  const gt=k===1,r=k===2,winter=k===16;
  blade(w,y,z,gt?259:r?151:winter?208:167,gt?49:r?28:33,k===32?carbon:c);
  if(r)blade(572,1126,-2146,147,20,carbon);
  for(const s of both){
   const f=gt?427:r?524:winter?595:479;
   slab(s*f,1069,-2112,r?130:99,45,177,r?amber:carbon);
   cheek(s*(f+25),1070,-2120,[[83,-20],[102,14],[7,y-1070],[-123,y-1062],[-55,9],[-51,-12]],r?54:31,r?amber:carbon);
   cheek(s*(w+6),y,z,gt?[[-172,-81],[89,-88],[157,-58],[157,27],[120,56],[-139,76],[-175,54]]:r?[[-78,-28],[53,-65],[140,-46],[103,0],[64,28],[-88,35]]:winter?[[-125,-134],[97,-225],[199,-188],[109,-16],[77,26],[-132,44]]:[[-101,-79],[48,-47],[114,19],[89,34],[-96,41]],gt?17:r?52:winter?34:22,c);
   for(const t of [-1,1])pin([s*(f+22),y-24,z+t*23],[s*(f+31),y-24,z+t*23],7,zinc,6);
   if(gt){
    cheek(s*441,1218,-2180,[[-28,44],[-30,9],[44,-74],[42,-12]],6,iron);
    for(const t of [-1,1])pin([s*929,1340,z+t*78],[s*945,1340,z+t*78],6,zinc,6)
   }
   if(winter){
    cheek(s*779,1070,-2090,[[-166,80],[-39,-52],[126,-22],[25,144]],27,snow);
    for(const t of [-1,1])pin([s*797,1238,z+t*39],[s*803,1238,z+t*39],7,iron,6)
   }
  }
 }
 // Continuous swept wet-road ducktail. Follow the crown of the boot.
 attach(334,4,'boot');
 let prev;
 for(let i=-12;i<=12;i++){
  const t=i/12,q=t*t,x=t*659,h=1094-48*q,z=-2252+168*q,r=1-.35*q*q;
  const next=[[129,-84],[79,-10],[-27,74*r],[-61,78*r],[-52,32*r],[-8,-76]].map(([a,b])=>[x,h+b,z+a]);
  if(prev)for(let j=0;j<6;j++)flat([prev[j],next[j],next[(j+1)%6],prev[(j+1)%6]],j===2?carbon:navy);
  if(Math.abs(i)===12)flat(next,navy);
  prev=next
 }
 // Moulded rally roof duct, black intake and yellow separation vane.
 attach(366,2,'roof');
 press([0,1519,54],X,Y,Z,[[-189,-46],[-156,28],[-126,40],[126,40],[156,28],[189,-46]],237,carbon,edge,.96);
 slab(0,1518,54,275,51,20,black,19);
 for(const t of [-1,1])slab(t*63,1517,68,7,46,6,amber);
 // Rear diffuser, lamp grid and paired burnished exhaust tips.
 attach(363,5,'rear_valance');
 for(const x of [-645,-365,-190,190,365,645]){
  const dz=abs(x)>500?97:0;
  cheek(x,219,-2248+dz,[[-149,-54],[239,-59],[252,-28],[135,49],[-97,76],[-151,40]],15,carbon);
 }
 slab(0,229,-2371,836,26,64,carbon);
 for(const s of both)tube([[s*355,232,-2371],[s*574,222,-2307],[s*713,214,-2220],[s*810,211,-2038]],17,carbon,7);
 choose(4);
 slab(0,171,-2374,166,127,47,carbon,18);
 for(let x=-2;x<=2;x++)for(let y=-1;y<=1;y++)pin([x*25,170+y*26,-2397],[x*25,170+y*26,-2404],10,lamp,8);
 choose(55);
 for(const s of both)for(const u of [-1,1]){
  const x=s*484+u*56,z=-2380+u*s*19;
  pin([s*487,285,-2185],[x,285,z],46,carbon,16);
  pin([x,285,z+21],[x,285,z-9],52,alloy,22);
  pin([x,285,z-8],[x,285,z-11],45,black,22)
 }
 // Mud gets an open bumper cage at both ends, with braced stingers and
 // enamel D shackles hanging from a separate through-pin.
 for(const f of both){
  attach(f>0?341:362,8,f>0?'front_bumper':'rear_bumper');
  const z=f>0?2312:2401,h=f>0?360:427;
  const T=(x,b,d)=>[x,h+b,f*(z+d)];
  tube([T(-829,45,-544),T(-886,34,-425),T(-844,15,-290),T(-704,0,-103),T(-439,0,-11),T(0,0,12),T(439,0,-11),T(704,0,-103),T(844,15,-290),T(886,34,-425),T(829,45,-544)],26,edge,12);
  tube([T(-798,4,-312),T(-568,-87,-145),T(-365,-117,-95),T(365,-117,-95),T(568,-87,-145),T(798,4,-312)],19,carbon,9);
  for(const s of both){
   for(const v of [-1,1])pin(T(s*420,0,-9),T(s*(399+164*v),-103,-123),18,iron);
   pin(T(s*836,0,-273),T(s*656,0,-538),23,edge);
   pin(T(s*276,-102,-97),T(s*276,-53,-470),27,edge);
   const X=s*310;
   slab(X,h-36,f*z,54,123,82,carbon);
   pin(T(X-68,-65,31),T(X+68,-65,31),16,zinc,8);
   tube(seq(17,i=>T(X+57*cos(PI*i/16),-64-91*sin(PI*i/16),31+21*sin(PI*i/16))),14,hook,10);
   for(const k of [-1,1])pin(T(X+41*k,-65,31),T(X+66*k,-65,31),23,hook,10)
  }
 }
 for(const s of both){
  attach(s===1?370:369,8,s===1?'rocker_R':'rocker_L');
  tube([[s*798,230,-885],[s*954,202,-782],[s*964,202,814],[s*798,230,882]],31,edge,12);
  for(const z of [-620,0,620])pin([s*746,217,z],[s*954,202,z],24,iron);
  for(const f of both){
   attach((f===1?380:356)+(s===1?1:0),18,(f===1?'front_wing_':'rear_quarter_')+(s===1?'R':'L'));
   // Wide red splash guard with a tapered trailing tip, three fasteners.
   const z=1365*f-424;
   press([s*830,193,z],X,[0,.98,.19],[0,.19,-.98],[[-139,159],[-141,-142],[-129,-159],[127,-159],[142,-143],[142,149]],14,flap,flap,.99);
   slab(s*830,304,z+13,281,62,28,carbon);
   for(const d of [-106,0,106])pin([s*830+d,300,z+6],[s*830+d,300,z-5],8,zinc,7);
   // Wheel-arch extensions sweep back to the original steel. The mud
   // lip is wider to follow the increased track of the crawler.
   for(const wide of [false,true]){
    choose(wide?8:34);
    let last;
    const w=wide?1030:964;
    for(let j=0;j<=24;j++){
     const a=(j/24-.5)*3.18,S=sin(a),C=cos(a),dx=22*S*S+(f>0?16:8)*Math.max(S*f,0);
     const p=(x,r)=>[s*(x-dx),351+r*C,1365*f+r*S];
     const row=[p(851,418),p(w,411),p(w,433),p(w-22,wide?490:472),p(848,wide?521:487)];
     if(last)for(let k=0;k<4;k++)flat([row[k],last[k],last[k+1],row[k+1]],k===1?edge:carbon);
     if(j%4===2)pin(p(w-18,447),p(w+1,447),7,zinc,6);
     last=row
    }
   }
  }
 }
 // A kicked front skid joins the crawler's bumper under the original motor.
 attach(70,8,'front_carrier');
 for(const s of both){
  const q=(x,y,z)=>[s*x,y,z];
  flat([q(0,158,1286),q(417,158,1286),q(468,157,1732),q(0,157,1732)],iron);
  flat([q(0,157,1732),q(468,157,1732),q(569,261,2170),q(0,261,2170)],edge);
  flat([q(468,157,1732),q(569,261,2170),q(548,319,2140),q(448,210,1732)],carbon);
  for(const x of [81,258,401]){
   pin(q(x,152,1730),q(x,253,2158),10,iron,6);
   pin(q(x,248,2150),q(x,258,2150),10,zinc,6)
  }
 }
 attach(341,1,'front_bumper');
 // Twinned swept dive planes sit just outside the carbon splitter.
 for(const s of both){
  for(const h of [214,309]){
   const d=h>300?50:0;
   press([s*704,h,2109],[s,0,-.68],[0,.31,-1.0],[0,1,0],[[90,-62],[195,-52],[210,101-d],[166,159-d],[37,62]],11,carbon,edge,.94)
  }
  pin([s*712,173,2214],[s*649,394,2156],6,steel);
  pin([s*719,179,2214],[s*699,223,2201],8,zinc,7)
 }
 // Fog pods on gravel, inset winter driving lights and a slim ice bar.
 const lampBar=(n,d,y,z,c)=>{
  slab(0,y,z,n*d+27,d+27,62,carbon,17);
  for(let i=0;i<n;i++){
   const x=d*(i-(n-1)/2);
   slab(x,y,z+35,d*.86,d*.84,12,c,6);
   slab(x,y+2,z+42,d*.51,d*.41,4,lens,3)
  }
 };
 choose(2);
 for(const s of both){
  pin([s*369,393,2223],[s*369,544,2320],17,edge);
  for(const t of [0,1]){
   const x=s*(105+t*186),z=2385-t*31,y=538;
   pin([x,y,2188],[x,y,z-13],90,carbon,28);
   pin([x,y,z-23],[x,y,z+2],82,edge,28);
   pin([x,y,z],[x,y,z+4],73,alloy,30);
   pin([x,y,z+2],[x,y,z+8],63,lens,30);
   pin([x,y,z+6],[x,y,z+11],23,ice,16);
   for(const u of both)pin([x+u*32,y-55,z+8],[x+u*32,y+55,z+8],4,iron,7)
  }
 }
 tube([[-389,430,2318],[0,430,2353],[389,430,2318]],16,carbon);
 choose(16);lampBar(12,58,474,2321,hook);
 choose(32);lampBar(10,41,364,2297,ice);
 choose(4);
 for(const s of both){
  slab(s*448,315,2241,159,53,59,carbon,15);
  for(let j=-2;j<=2;j++)slab(s*448+j*24,315,2274,18,23,12,lens,4)
 }
 choose(0)
}
