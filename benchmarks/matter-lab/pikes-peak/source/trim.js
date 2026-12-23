// Detail fittings for the HT15 cabin. Dimensions below are millimetres in
// component space. The last axis points towards the exposed face of each
// fitting. Positions share damage weights across split normal seams.
function buildTrim(tri){
 const {rest}=VIREK_RIG;
 const ink=[12,15,19],coal=[32,36,42],rubber=[43,46,49],grey=[69,76,83];
 const alloy=[126,142,158],silver=[185,198,205],white=[211,235,241];
 const red=[235,54,26],amber=[233,156,47],mint=[83,234,186];
 const dash=[1858,1861,1862,1868,1869,1872,1873,1876,1880,1882,1886,1887,
             1893,1894,1895,1896,1901,1903,1905,1908,1910,1911,1912,1913,1920];
 const cowl=[976,966,962,958,954,919,949,945,941,937,927,923];
 const {cos,sin,PI,min,abs}=Math;
 let chart,part;
 function skin(v){
  if(part===81)return [48,.5,140,.5];
  // The steering wheel turns on one welded hub. Its controls travel
  // together under crush instead of being pulled apart as the rim rotates.
  if(part===89)return [1910,.37,1894,.31,1860,.17,1911,.15];
  const candidates=part===336?cowl:dash,weights=[];
  for(const i of candidates){
   const j=i*3;
   const d=(v[0]-rest[j])**2+(v[1]-rest[j+1])**2+(v[2]-rest[j+2])**2;
   weights.push([i,1/(.003+d)])
  }
  weights.sort((a,b)=>b[1]-a[1]);
  const sum=weights[0][1]+weights[1][1]+weights[2][1]+weights[3][1];
  const row=[];
  for(let i=0;i<4;i++)row.push(weights[i][0],weights[i][1]/sum);
  return row
 }
 function point(x,y,z){
  const p=chart(x,y,z).map(t=>t*.001);
  p.skin=skin(p);return p
 }
 function face(a,col,inside){
  const u=Vsub(a[1],a[0]),v=Vsub(a[2],a[0]);
  let n=Vnorm(cross3(u,v));
  if(dot3(n,Vsub(a[0],inside))<0){a.reverse();n=Vmul(n,-1)}
  const verts=a.map(p=>{const q=[...p,...n];q.skin=p.skin;return q});
  const tint=col.map(c=>c/255);
  for(let j=2;j<a.length;j++)tri(verts[0],verts[j-1],verts[j],tint,6,0,part)
 }
 // Closed convex fittings, with an optional turned or chamfered lip.
 function fixture(x,y,z,d,outline,col,edge,b=0){
  const inside=chart(x,y,z-d*.5).map(t=>t*.001);
  const ring=(k,h)=>outline.map(([u,v])=>point(x+k*u,y+k*v,h));
  let prev=ring(1,z-d);
  face(prev.slice(),col,inside);
  const join=(to,tint)=>{
   for(let j=0;j<prev.length;j++){
    const k=(j+1)%prev.length;
    face([prev[j],prev[k],to[k],to[j]],tint,inside)
   }
   prev=to
  };
  if(b>0){
   join(ring(1,z-min(.9,d*.32)),col);
   join(ring(1-b,z),edge)
  }else join(ring(1,z),edge||col);
  face(prev,col,inside)
 }
 function panel(x,y,z,w,h,d,col,corner=0,edge=null){
  const a=w*.5,b=h*.5,c=min(corner,a*.94,b*.94);
  const path=c?[[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c],[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c]]:
          [[a,b],[-a,b],[-a,-b],[a,-b]];
  fixture(x,y,z,d,path,col,edge,edge ? .085 : 0)
 }
 function disk(x,y,z,r,d,col,edge=null,n=12){
  fixture(x,y,z,d,Array.from({length:n},(_,i)=>[r*cos(2*PI*i/n),r*sin(2*PI*i/n)]),col,edge,edge ? .13 : 0)
 }
 function bar(x,y,X,Y,z,w,d,col){
  const dx=X-x,dy=Y-y,k=.5*w/Math.hypot(dx,dy),u=-dy*k,v=dx*k;
  fixture((x+X)/2,(y+Y)/2,z,d,[[-dx/2+u,-dy/2+v],[dx/2+u,dy/2+v],[dx/2-u,dy/2-v],[-dx/2-u,-dy/2-v]],col)
 }
 // Column attitude and pivot coincide with driveColumn in the vertex pass.
 const shaft=(x,y,z)=>[-380+x,877+.92718385*y+.37460659*z,331+.37460659*y-.92718385*z];
 for(const s of [-1,1]){
  part=89;chart=shaft;
  // Brushed shift paddles with a return folded behind the spoke.
  fixture(s*88,16,-38,7,[[-42,-25],[21,-25],[21,-9],[-42,-9]].map(([x,y])=>[x*s,y]),grey,alloy,.05);
  fixture(s*101,17,-32,8,[[-11,-54],[7,-48],[16,8],[7,52],[-3,64],[-19,58],[-18,10]]
   .map(([x,y])=>[x*s,y]),alloy,silver,.055);
  bar(93*s,64,104*s,64,-31.3,2.2,1,ink);
  if(s>0)bar(98.5,58.5,98.5,69.5,-31.2,2.2,1.1,ink);
  bar(103*s,76,109*s,68,-31.4,2,1,red);
  // Raise the membrane controls over the original spoke inlays.
  panel(108*s,0,22.4,65,37,12,coal,6,grey);
  panel(108*s,0,23.1,61,32,1.3,ink,5);
  for(const y of [-8,8]){
   panel(88*s,y,24.8,17,13,2,grey,2,rubber);
   if(s<0){
    const t=y>0?1:-1;
    bar(-92,y-t*1.5,-88,y+t*1.5,25.3,1.3,.65,white);
    bar(-88,y+t*1.5,-84,y-t*1.5,25.3,1.3,.65,white)
   }else{
    bar(84,y,92,y,25.3,1.4,.65,white);
    if(y>0)bar(88,y-4,88,y+4,25.35,1.4,.7,white)
   }
  }
  if(s<0){
   disk(-119,0,24.5,13,2,grey,alloy,20);
   disk(-119,0,26,10.5,1.8,red,coal,20);
   disk(-119,0,26.6,7.8,1,rubber,ink);
   bar(-121,3,-121,-3,27,1,.6,white);bar(-117,3,-117,-3,27,1,.6,white)
  }else{
   panel(117,0,25,26,21,2.2,alloy,3);
   panel(117,0,25.6,23,19,1,coal,2);
   // Raised flutes of the thumb roller.
   for(let k=-3;k<=3;k++)panel(117+3*k,0,28-.23*k*k,1.1,15,2.7,k===0?amber:grey)
  }
  for(const y of [-25,25]){
   disk(56*s,y,19,4.5,12,alloy,grey);
   disk(56*s,y,19.5,2.4,1,ink,null,6)
  }
  // Stalks remain attached to the column jacket as the wheel turns.
  part=76;
  chart=(x,y,z)=>shaft(s*z,35+y+.09*(z-174),x-108);
  disk(0,0,202,17,38,coal,grey,14);
  for(const [d,tone] of [[174,alloy],[179,ink],[196,ink],[200,grey]])disk(0,0,d,17.6,1.7,tone,null,14);
  disk(0,0,205,11,4,s>0?rubber:grey,ink);
  chart=shaft;
  for(let k=0;k<3;k++)bar(s*(182+k*4),33,s*(182+k*4),37+k*2,-90.5,1.25,5,s>0?white:k===2?amber:white)
 }
 // HVAC vanes sit in the long original slot at the base of the dash.
 // Narrow, tilted leading edges catch the sun between the vent ribs.
 part=76;
 for(const [x,width,depth] of [[-639,136,504],[-90,129,534],[90,129,534],[638,136,504]]){
  const z0=depth,sign=x<0?-1:1;
  chart=(u,v,w)=>[x+u,856+v,z0-w+sign*u*(abs(x)>300?.06:-.098)];
  panel(0,0,0,width,56,29,coal,8,alloy);
  panel(0,0,.9,width-8,48,2,ink,6);
  for(let i=-2;i<=2;i++){
   const y=8*i;
   panel(0,y,4.5,width-16,3.5,4,grey,1);
   panel(0,y+1.25,4.95,width-18,.8,1,alloy)
  }
  const u=13*sign;
  panel(u,0,8,29,10,5,rubber,2,grey);
  panel(u,.5,8.7,25,3,1.1,silver);
  for(let i=-3;i<=3;i++)panel(u+i*3,.5,9.2,1,2.9,1,grey)
 }
 // Emergency switch and its inset warning mark on the centre strip.
 chart=(x,y,z)=>[x,y,-z];
 panel(0,855,-529,39,40,27,ink,4,grey);
 panel(0,855,-526,33,34,4,coal,3);
 bar(-9,849,0,864,-525.2,2.4,1.2,red);
 bar(9,849,0,864,-525.1,2.4,1.3,red);
 bar(-9,849,9,849,-525,2.4,1.3,red);
 // Machined climate controls, knurled annulus and contrasting detents.
 part=75;
 for(const s of [-1,1]){
  chart=(x,y,z)=>[s*105+x,728+.961*y+.275*z,431+.275*y-.961*z];
  disk(0,0,9,34,27,ink,grey,32);
  disk(0,0,11,31,3,alloy,silver,32);
  disk(0,0,15,29,5,rubber,coal,32);
  disk(0,0,16,21,3,grey,ink,32);
  disk(0,0,17,18,3,coal,grey,32);
  for(let i=0;i<31;i++){
   const a=(i-15)*.16,x=sin(a),y=cos(a),major=i%5===0;
   bar(x*(major?22:25),y*(major?22:25),x*28,y*28,15.5,major?1.85:1,.8,
       major?(i===30?red:i===0?mint:white):grey)
  }
  bar(s*3,6,s*8,16,17.6,2,1,amber);
 }
 // A shallow inset tray between the controls.
 chart=(x,y,z)=>[x,723+.961*y+.275*z,431+.275*y-.961*z];
 panel(0,0,3,122,38,9,ink,4,grey);
 for(let k=-1;k<=1;k++){
  panel(k*37,0,5,34,29,4,coal,3,grey);
  panel(k*37,8,6,8,1.6,1.3,k===0?amber:alloy);
  for(let j=-1;j<=1;j++)bar(k*37-6,j*3.5-2,k*37+6,j*3.5,6.5,1.1,2,white);
 }
 // Fixed anti-glare mirror bezel, scalloped switch bank and status LED.
 part=81;chart=(x,y,z)=>[x,y,376-.211*x-z];
 panel(-5,1202,8,83,13,18,coal,3,grey);
 for(let i=-1;i<=1;i++){
  panel(-5+i*17,1201,10,14,9,3,grey,1.5);
  panel(-5+i*17,1201,10.7,5,1.2,.9,i===0?white:alloy)
 }
 disk(28,1202,9.4,1.75,2,mint,null,8);
 // Parked wipers follow the curvature of the lower windscreen (part 97).
 // Each blade has a flexible lower edge, dorsal spine and a sprung arm.
 part=336;
 const glass=(x,y,z)=>[x,1008+y,1093-.000278*x*x-1.45*y+z];
 for(const [start,finish,low,high,pivot] of [[-606,24,32,16,154],[49,591,17,29,602]]){
  chart=glass;
  const y=x=>low+(high-low)*(x-start)/(finish-start);
  const cx=(start+finish)*.5,cy=y(cx);
  function blade(offset,z,w,d,col){
   let prev;
   const dx=(finish-start)/14;
   for(let i=0;i<=14;i++){
    const x=start+i*dx,h=y(x)+offset;
    const ring=[point(x,h-w/2,z),point(x,h+w/2,z),point(x,h+w/2,z-d),point(x,h-w/2,z-d)];
    const mid=x+dx*(i===0?.5:-.5);
    const inside=chart(mid,y(mid)+offset,z-d*.5).map(t=>t*.001);
    if(prev)for(let j=0;j<4;j++){
     const k=(j+1)%4;
     face([prev[j],prev[k],ring[k],ring[j]],col,inside)
    }
    if(i===0||i===14)face(ring.slice(),col,inside);
    prev=ring
   }
  }
  blade(0,15,5.4,11,ink);
  blade(1,22,3.4,8,coal);
  panel(cx,cy,29,48,10,16,coal,2,grey);
  const hinge=pivot-51;
  bar(hinge,3,cx+11,cy,31,7,9,rubber);
  bar(pivot,-6,hinge,3,25,11,10,coal);
  panel(hinge,3,31.5,17,11,17,rubber,2);
  disk(pivot,-6,26,10,35,coal,grey);
  disk(pivot,-6,29,5.8,4,grey,null,6)
 }
}
