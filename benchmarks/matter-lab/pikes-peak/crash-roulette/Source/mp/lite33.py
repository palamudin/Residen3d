"""Canvas fallback for vertical drone shots. Changes are local to makeLite."""
def apply(s):
    start=s.index('async function makeLite(')
    end=s.index('function telemetryMarkup(',start)
    part=s[start:end]
    def edit(a,b):
        nonlocal part
        assert part.count(a)==1,(a[:90],part.count(a))
        part=part.replace(a,b)
    edit('function drawBody(car,cam,sun,view,F,gravel){','function drawBody(car,cam,sun,view,F,gravel,stamp=false){')
    edit('width=W*scale,height=H*scale;', 'width=stamp?120:W*scale,height=stamp?240:H*scale;')
    edit('if(z<=depth[o]||z<zs[row+(scale===1?px:px>>1)]-.002)', 'if(z<=depth[o]||!stamp&&z<zs[row+(scale===1?px:px>>1)]-.002)')
    edit('body.ctx.putImageData(img,0,0);ctx.drawImage(layer,0,0,W,H)', '''body.ctx.putImageData(img,0,0);
  if(stamp){
   const tile=document.createElement('canvas');tile.width=width;tile.height=height;
   tile.getContext('2d').drawImage(layer,0,0);return tile
  }
  ctx.drawImage(layer,0,0,W,H)''')
    edit(' let cockpit;', ''' const roofs33=new Map(),pine33=new Map();
 function crown33(type,snow,i){
  const key=type*3+i+64*snow;
  if(pine33.has(key))return pine33.get(key);
  const tile=document.createElement('canvas');tile.width=tile.height=192;
  const g=tile.getContext('2d');g.translate(96,96);let n=0;
  const rand=()=>hash01(++n+51,type*17+9*i);
  const base=g.createRadialGradient(0,0,6,0,0,78);
  base.addColorStop(0,'#0f1916');base.addColorStop(.7,'#0f1d17d9');base.addColorStop(1,'#0e1b1400');
  g.fillStyle=base;g.fillRect(-79,-79,158,158);
  for(let j=0;j<41;j++){
   const a=j*2.4+rand()*.21,L=(.63+.37*rand())*(93-j*.79);
   const lit=15+6*i+6*Math.sin(a)+4*rand();
   g.save();g.rotate(a);
   g.fillStyle='hsl(117 20% '+Math.max(8,lit-11)+'%)';
   g.beginPath();g.moveTo(0,-6);g.lineTo(L,0);g.lineTo(0,6);g.fill();
   for(let k=0;k<58;k++){
    const t=rand(),x=L*t,y=(rand()<.5?1:-1)*(.5+rand())*(1-t*.73);
    const v=lit+12*rand()-4;
    g.fillStyle=snow&&rand()>.24?'hsl(207 22% '+(53+v)+'%)':'hsl('+(96+21*rand())+' 25% '+v+'%)';
    g.beginPath();g.moveTo(x,0);g.lineTo(x+4,y*1.7);g.lineTo(x+rand()*9+5,y*12);g.fill()
   }
   g.restore()
  }
  pine33.set(key,tile);return tile
 }
 let cockpit;''')
    edit('  const current=road(car.s),warm=', '''  const aerial33=!!cam.drone&&aim[1]<-.99999;
  const current=road(car.s),warm=''')
    edit('  zs.fill(0);','''  function roof33(c,pose){
   const q=project(Vadd(pose.p,Vmul(pose.y,.92))),h=q[2]*F;
   if(q[5]<.35)return;
   const foot=project(pose.base),k=(c.rrKit??6)+cam.light*8;
   const a=Math.atan2(dot3(pose.f,right),dot3(pose.f,top));
   ctx.save();ctx.translate(foot[0],foot[1]);ctx.rotate(a);
   ctx.scale(foot[2]*F,foot[2]*F);
   ctx.fillStyle='#090a0ea8';ctx.beginPath();ctx.roundRect(-1.01,-2.41,2.08,4.88,.56);ctx.fill();
   ctx.fillStyle='#07091149';ctx.beginPath();ctx.roundRect(-1.16,-2.5,2.28,5.1,.55);ctx.fill();ctx.restore();
   loadBody();
   if(c.crashing||Math.abs(pose.y[1])<.72||c.hubMask||c.damage>.14||cam.inspect||cam.section){
    body.mesh.update(c,pose);
    drawBody(c,cam,sunDir,{...view,...pose},F,gravel);return
   }
   let tile=roofs33.get(k);
   if(!tile){
    const x=[1,0,0],y=[0,1,0],f=[0,0,-1];
    const model={x,y,f,p:[0,0,0],eye:[0,72,0],aim:[0,-1,0],top:f,right:x};
    body.mesh.update(c,pose);
    tile=drawBody(c,cam,sunDir,model,2880,gravel,true);
    if(!c.damage)roofs33.set(k,tile)
   }
   ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(a);ctx.scale(h,h);
   ctx.drawImage(tile,-1.5,-3,3,6);
   if(c.brake>.03){
    ctx.fillStyle='#ff3b25';
    for(const j of [-1,1])ctx.fillRect(.63*j-.24,2.17,.48,.1)
   }
   ctx.restore()
  }
  zs.fill(0);''')
    edit('z[1]>=0&&z[1]-h<H)items.push([z,h,type,idx])\n   }\n   for(let sign', 'z[1]>=(aerial33?-h*.24:0)&&z[1]-(aerial33?h*.24:h)<H)items.push([z,h,type,idx])\n   }\n   for(let sign')
    # An overhead projection needs both halves of the map, independent of pitch.
    edit('''  prev=null;const cols=32;
  for(let d=1.35;d<3460;d=d*1.19+1.8){
   let row=[];
   for(let i=0;i<=cols;i++){
    const t=2*i/cols-1,dx=(.62+.38*t*t)*t*d*W/F;
    const xx=eye[0]+right[2]*d+right[0]*dx,zz=eye[2]-right[0]*d+right[2]*dx;''','''  prev=null;const cols=32;
  const extent33=(Math.max(22,eye[1]-base[1])+22)*H/(2*F);
  for(let row33=aerial33?0:1.35;aerial33?row33<=24:row33<3460;row33=aerial33?row33+1:row33*1.19+1.8){
   let row=[];
   for(let i=0;i<=cols;i++){
    const t=2*i/cols-1,along=aerial33?(row33/12-1)*extent33:row33;
    const dx=aerial33?t*extent33*W/H:(.62+.38*t*t)*t*along*W/F;
    const d=aerial33?Math.hypot(along,dx):along;
    const xx=eye[0]+right[2]*along+right[0]*dx,zz=eye[2]-right[0]*along+right[2]*dx;''')
    edit('  drawSky(cam.light,sunDir,eye,aim,right,top,F);','''  if(aerial33){
   for(let j=0,n=0;j<H;j++)for(let i=0;i<W;i++,n++)if(!zs[n]){
    const a=(eye[1]-base[1])/F,u=a*(i-W*.5),v=a*(H*.5-j);
    const x=eye[0]+right[0]*u+top[0]*v,z=eye[2]+right[2]*u+top[2]*v;
    const m=field[((z*3&511)<<9)+(x*3&511)]*31;
    const r=snowStill?195:139-73*canopy,g=snowStill?212:127-44*canopy,b=snowStill?233:75-31*canopy;
    pix[n]=0xff000000|(r+m)|((g+m)<<8)|((b+m)<<16)
   }
  }else drawSky(cam.light,sunDir,eye,aim,right,top,F);''')
    edit('   if(type===88){','''   if(aerial33)ctx.globalAlpha=1;
   if(type===88){''')
    edit('    const {other,pose}=side;', '''    const {other,pose}=side;
    if(aerial33){roof33(other,pose);continue}''')
    # Draw top and inner branches at their real projected heights.
    edit('   const tilted=q2&&type!==7;', '''   if(aerial33&&type>=0&&type<4&&!q2){
    const size=h*z/F;
    ctx.save();ctx.translate(x,y);
    ctx.rotate(Math.atan2(-dot3(sunDir,right),dot3(sunDir,top)));
    ctx.scale(.21*h,.41*h);
    const ao=ctx.createRadialGradient(0,.68,.17,0,.68,1.1);
    ao.addColorStop(0,'#071416a3');ao.addColorStop(1,'#06101300');
    ctx.fillStyle=ao;ctx.fillRect(-1.1,-.45,2.2,2.3);ctx.restore();
    const r=Math.atan2(right[2],right[0]);
    for(let i=0;i<3;i++){
     const s=z/Math.max(2,z-size*(.18+.28*i));
     const b=h*s*(.225-.047*i);
     ctx.save();ctx.translate(W*.5+(x-W*.5)*s,H*.5+(y-H*.5)*s);
     ctx.rotate(-r+type*1.6);ctx.drawImage(crown33(type,snowStill,i),-b,-b,b*2,b*2);ctx.restore()
    }
    count++;continue
   }
   if(aerial33&&type===7){
    const s=z/(z-.67),t=q2[5]/(q2[5]-.67);
    const a=W*.5+(x-W*.5)*s,b=H*.5+(y-H*.5)*s;
    const c=W*.5+(q2[0]-W*.5)*t,d=H*.5+(q2[1]-H*.5)*t;
    line(x,y,q2[0],q2[1],'#11131675',.31*h);
    line(a,b,c,d,'#595a5c',.23*h);
    line(a,b,c,d,'#d4d1c5',.124*h);continue
   }
   if(aerial33&&type!==8&&type>=4&&!q2){
    const height=type===6?4.08:type===5?1.44:.86;
    const k=z/Math.max(.3,z-height);
    const px=W*.5+(x-W*.5)*k,py=H*.5+(y-H*.5)*k;
    line(x,y,px,py,'#eadccb',.15*h);ctx.fillStyle='#fb652a';ctx.fillRect(px-.08*h,py-.08*h,.16*h,.16*h);continue
   }
   const tilted=q2&&type!==7;''')
    edit('  if(meshView&&body){', '''  if(aerial33){roof33(car,view)}
  else if(meshView&&body){''')
    return s[:start]+part+s[end:]
