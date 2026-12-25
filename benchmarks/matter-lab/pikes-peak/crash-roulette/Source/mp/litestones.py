"""Rasterize static rock contacts directly in Lite's terrain depth buffer."""


def apply(html):
    def change(a, b):
        nonlocal html
        assert html.count(a) == 1, a
        html = html.replace(a, b)

    start = html.index(' const stones=[];\n for(let k=0;k<6;k++){', html.index('async function makeLite('))
    end = html.index(' // Bunchgrass on the cut bank.', start)
    html = html[:start] + ''' // Static rocks share the collision index. The support of each sheared
 // ellipsoid in a camera axis bounds its projection, including near clips.
 const geology=[];
 let gridX=Infinity,gridZ=Infinity;
 function rockSpan(o,v){
  const x=v[0]+o.tx*v[1],z=v[2]+o.tz*v[1];
  const a=o.a*(o.c*x+o.s*z),b=o.b*(o.c*z-o.s*x),h=o.h*v[1];
  return Math.sqrt(a*a+b*b+h*h)
 }
''' + html[end:]
    change('[...trees,needles,stones,tufts,grassTips]', '[...trees,needles,tufts,grassTips]')
    change('     else if(t<2&&b<.67)foliage.push([p,.16+u*u*1.68,-1,t+hash01(k,sign*42)*3|0]);\n', '')
    change('''   else if(type<0){
    ctx.drawImage(stones[side],x-h*.94,y-h*.86,h*1.88,h*1.27);
   }else if(type===8){''', '''   else if(type===8){''')
    sky = '  drawSky(cam.light,sunDir,eye,aim,right,top,F);'
    change(sky, '''  // Cache a guard ring around the camera. A refresh never removes a
  // visible rock and is independent of the player's station in drone mode.
  if((eye[0]-gridX)**2+(eye[2]-gridZ)**2>144){
   gridX=eye[0];gridZ=eye[2];geology.length=0;
   road.rocksNear(gridX,gridZ,174,geology)
  }
  for(const o of geology){
   const dx=o.x-eye[0],dy=o.y-eye[1],dz=o.z-eye[2],range2=dx*dx+dy*dy+dz*dz;
   if(range2>=160*160)continue;
   const d=dx*aim[0]+dy*aim[1]+dz*aim[2],rd=rockSpan(o,aim);
   const far=d+rd,near=Math.max(.16,d-rd);
   if(far<.16)continue;
   const x=dx*right[0]+dy*right[1]+dz*right[2],rx=rockSpan(o,right);
   if((Math.abs(x)-rx)*F>W*.5*far)continue;
   const y=-dx*top[0]-dy*top[1]-dz*top[2],ry=rockSpan(o,top);
   if((Math.abs(y)-ry)*F>H*.5*far)continue;
   const i0=Math.max(0,Math.ceil(W*.5+F*(x-rx)/(x<rx?near:far)));
   const i1=Math.min(W-1,Math.floor(W*.5+F*(x+rx)/(x>-rx?near:far)));
   const j0=Math.max(0,Math.ceil(H*.5+F*(y-ry)/(y<ry?near:far)));
   const j1=Math.min(H-1,Math.floor(H*.5+F*(y+ry)/(y>-ry?near:far)));
   if(i0>i1||j0>j1)continue;
   // Undo the world-space shear, rotate and scale into a unit sphere.
   // Advance the ray by one pixel at a time in this coordinate system.
   const {c,s,a,b,h,tx,tz}=o;
   const X=-(dx*c+dz*s)/a,Y=(dx*tx+dz*tz-dy)/h,Z=(dx*s-dz*c)/b;
   const K=X*X+Y*Y+Z*Z-1;
   if(K<=0)continue;
   const du=(right[0]*c+right[2]*s)/(F*a),dv=(right[1]-tx*right[0]-tz*right[2])/(F*h),dw=(right[2]*c-right[0]*s)/(F*b);
   const left=(i0-W*.5)/F,lx=aim[0]+left*right[0],ly=aim[1]+left*right[1],lz=aim[2]+left*right[2];
   const tint=32*(hash01(o.x*21,o.z*21)-.5),fade=smooth(130*130,160*160,range2);
   const maxDepth=1/near;
   for(let j=j0;j<=j1;j++){
    const t=(H*.5-j)/F,px=lx+t*top[0],py=ly+t*top[1],pz=lz+t*top[2];
    let u=(px*c+pz*s)/a,v=(py-px*tx-pz*tz)/h,w=(pz*c-px*s)/b;
    for(let i=i0,k=j*W+i0;i<=i1;i++,k++,u+=du,v+=dv,w+=dw){
     if(zs[k]>=maxDepth)continue;
     const B=-(X*u+Y*v+Z*w),disc=B*B-K*(u*u+v*v+w*w);
     if(B<=0||disc<0)continue;
     const iz=(B+Math.sqrt(disc))/K;
     if(iz<=zs[k]||iz>6.25)continue;
     // Transform the normal by the inverse transpose. Grain and pores
     // stay attached to the stone through both pitch and yaw changes.
     const depth=1/iz,U=X+depth*u,V=Y+depth*v,T=Z+depth*w;
     const ny=V/h,nx=c*U/a-s*T/b-tx*ny,nz=s*U/a+c*T/b-tz*ny;
     const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz),up=ny*inv;
     const sun=Math.max(0,(nx*sunDir[0]+ny*sunDir[1]+nz*sunDir[2])*inv);
     const light=.51+.15*up+.54*sun,cap=snowStill?smooth(.38,.9,up):0;
     const p=o.x+a*U+.37*h*V,q=o.z+b*T+.73*h*V;
     const grain=filtered[pixels+(q*34*texScale&wrap)*tile+(p*34*texScale&wrap)];
     const tone=tint+field[((q*14&511)<<9)+(p*14&511)]*49+grain*Math.min(.58,12*iz);
     const fog=depth/(1190+depth);
     let red=lerp(lerp(164+tone,210,cap)*light*(warm?1.11:1),fogR,fog);
     let green=lerp(lerp(143+tone,222,cap)*light,fogG,fog);
     let blue=lerp(lerp(126+tone,237,cap)*light*(warm?.89:1),fogB,fog);
     if(fade&&zs[k]){
      const bg=pix[k];
      red=lerp(red,bg&255,fade);green=lerp(green,(bg>>8)&255,fade);blue=lerp(blue,(bg>>16)&255,fade)
     }
     zs[k]=iz;pix[k]=0xff000000|lim(red,0,255)|lim(green,0,255)<<8|lim(blue,0,255)<<16
    }
   }
  }
''' + sky)
    return html
