"""Keep visual terrain construction identical in the worker and the direct path."""
def terrain(s):
    def change(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    change(' function box(a,id,p,R,U,F,col,kind=3){',''' // A common rim replaces a white box buried inside a red one. No
 // internal faces. The small bevel under the cap has its own normals.
 function markerPost(a,id,r,x,radius,bottom,top,right,f){
  const stem=[.86,.84,.75],cap=[.98,.26,.025];
  const centre=at(r,x),ring=(h,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
   Vadd(Vadd(centre,[0,h,0]),Vadd(Vmul(right,u*w),Vmul(f,v*d))));
  const foot=ring(bottom,.065,.055),rim=ring(.615,.065,.055);
  const lip=ring(.625,radius,.062),tip=ring(top,radius,.062);
  function face(A,B,C,D,col,kind){
   const n=Vnorm(cross3(Vsub(B,A),Vsub(C,A))),j=a.length/10;
   for(const p of [A,B,C,D])vert(a,p,n,...col,kind);
   id.push(j,j+1,j+2,j,j+2,j+3);
  }
  for(let i=0;i<4;i++){
   const j=(i+1)%4;
   face(foot[i],foot[j],rim[j],rim[i],stem,3);
   face(rim[i],rim[j],lip[j],lip[i],stem,3);
   face(lip[i],lip[j],tip[j],tip[i],cap,5);
  }
  face(tip[0],tip[1],tip[2],tip[3],cap,5);
  face(foot[3],foot[2],foot[1],foot[0],stem,3);
 }
 function box(a,id,p,R,U,F,col,kind=3){''')
    change('''      box(bits,bidx,at(r,x,.28),Vmul(right,.065),[0,.6,0],Vmul(f,.055),[.86,.84,.75]);
      box(bits,bidx,at(r,x,.79),Vmul(right,radius),[0,.165,0],Vmul(f,.062),[.98,.26,.025],5)''','''      markerPost(bits,bidx,r,x,radius,bottom,top,right,f)''')
    change('[-6.6,-5.6,-4.85,','[-6.6,-5.95,-5.825,-5.7,-5.575,-5.45,-5.1,-4.85,')
    change(',4.56,4.85,5.6,6.6];',',4.56,4.85,5.1,5.45,5.575,5.7,5.825,5.95,6.6];')
    change('-.11*smooth(5.6,6.6,Math.abs(u))','-.17*smooth(5.95,6.6,Math.abs(u))')
    change('const height=-apronDrop(width)-(width>7.75?.215:0);','''// Two hidden skirts seal the 5.95 m join without competing for depth.
     const height=-apronDrop(width)-(width>7.75?.45:width<5.95?.085:0);''')
    change('   if(soil&&regular){','''   // Hide coarse DEM triangles under the narrower shoulder on bends.
   const recess=.20*smooth(3.4,5.45,p[0])*(1-smooth(7.6,8.5,p[0]));
   if(soil&&regular){''')
    change('Math.round(lim(h-1024,0,4095)*512)','Math.round(lim(h-recess-1024,0,4095)*512)')
    change('return vert(a,[x,h,z],Vnorm([u,14,v])','return vert(a,[x,h-recess,z],Vnorm([u,14,v])')
    change('  const [height,gx,gz]=footing(x,z);','''  let [height,gx,gz]=footing(x,z);
  const [dist,deck]=nearest(x,z);
  if(dist<11.4){
   // Anchor chips on the visible upper envelope of the skirt and DEM.
   const X=Math.floor(x/2)*2,Z=Math.floor(z/2)*2;
   let u=(x-X)/2,v=(z-Z)/2;
   const flipped=u+v>1,step=flipped?-2:2,i=flipped?X+2:X,j=flipped?Z+2:Z;
   if(flipped){u=1-u;v=1-v}
   function drop(X,Z){const d=nearest(X,Z)[0];return .20*smooth(3.4,5.45,d)*(1-smooth(7.6,8.5,d))}
   height-=(1-u-v)*drop(i,j)+u*drop(i+step,j)+v*drop(i,j+step);
   if(dist<8.25)height=Math.max(height,deck-apronDrop(dist)-.9*Math.max(0,dist-7.75))
  }''')
    return s

def shader(w):
    def change(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    change(' if(q.y<7.75){',' if(q.y<8.25){')
    change('let shoulder=q.z-.012*q.y-.04*u*u*(3.-2.*u);',
           'let shoulder=q.z-.012*min(q.y,7.75)-.04*u*u*(3.-2.*u)-.9*max(0.,q.y-7.75);')
    change('let grade=-.012-(.24/1.4)*u*(1.-u);','let grade=select(-.012-(.24/1.4)*u*(1.-u),-.9,q.y>7.75);')
    change(''' let j=i/393u;let k=i32(i%393u);
 let x=select(f32(k-196)*.025,sign(f32(k-196))*select(5.6,6.6,k==0||k==392),k<2||k>390);''',
    ''' // Centre spacing is unchanged. Resolve the whole cover taper with
 // four 125 mm intervals and end at the same rim as the coarse mesh.
 let j=i/403u;let k=i32(i%403u)-201;
 let col=abs(k);
 var x=f32(k)*.025;
 if(col>194){
  let u=select(5.45+.125*f32(col-196),5.1,col==195);
  x=sign(f32(k))*select(u,6.6,col==201);
 }''')
    change('-.11*smoothstep(5.6,6.6,abs(x))+bed+skinLift(x,s)',
           '-.17*smoothstep(5.95,6.6,abs(x))+bed*edgeWeight(x)+skinLift(x,s)')
    change('p.y-=tread(a.x,a.y);','p.y-=tread(a.x,a.y)*edgeWeight(a.x);')
    change('fn skinSample(x:f32,s:f32)->f32{','''fn edgeWeight(x:f32)->f32{return 1.-smoothstep(5.45,5.95,abs(x));}
fn skinSample(x:f32,s:f32)->f32{''')
    change('if(minerals&&(kind==0||kind==1)){','if(kind==0||kind==1){')
    change('if(edge>4.68&&edge<6.52){','if(edge>4.56&&edge<6.57){')
    change('smoothstep(4.72,5.34,width)*(1.-smoothstep(5.89,6.34,width))',
           'smoothstep(4.72,5.34,width)*(1.-smoothstep(6.10,6.42,width))')
    change('''  let sealedMud=mud&&driving&&g<.5;''','''  // Fade to the identical off-road material before the shared rim.
  let coat=select(0.,edgeWeight(acrossRoad),driving);
  let sealedMud=mud&&driving&&g<.5;
  let mineralBase=base;let mineralAO=ao;let mineralN=n;
  let mineralGlint=sparkle;let mineralSky=reflected;''')
    change('''  }else{
   let cap=top*min(1.,C.wx.w)*smoothstep(.22,.62,.34+.42*marbling+.36*grains);
   base=mix(base,vec3f(.64,.74,.86)*(.76+.31*grains),cap);
   sparkle*=1.-cap;
   if(mud){base=mix(base,vec3f(.11,.054,.032),top*.28);}
  }''','''  }
  if(coat<1.){
   let cap=top*min(1.,C.wx.w)*smoothstep(.22,.62,.34+.42*marbling+.36*grains);
   var soil=mix(mineralBase,vec3f(.64,.74,.86)*(.76+.31*grains),cap);
   if(mud){soil=mix(soil,vec3f(.11,.054,.032),top*.28);}
   base=mix(soil,base,coat);
   ao=mix(mineralAO,ao,coat);
   n=normalize(mix(mineralN,n,coat));
   sparkle=mix(mineralGlint*(1.-cap),sparkle,coat);
   reflected=mix(mineralSky,reflected,coat);
  }''')
    change('''  if(water>.005){''','''  if(driving&&coat<1.){
   let vergeWater=top*C.wx.z*sat(.6+.78*well);
   water=mix(vergeWater,water,coat);
   pooled=mix(smoothstep(.57,.82,well)*vergeWater*.24,pooled,coat);
  }
  if(water>.005){''')
    # Resolve undersampled weather detail without fading large markings.
    change('let fleck=noise(plane*41.)*detailFade;', '''let wetFoot=max(length(dx),length(dy));
  let fleck=mix(noise(plane*41.),.5,smoothstep(.009,.031,wetFoot))*detailFade;''')
    change('let crystal=smoothstep(.87,.99,noise(plane*138.));','let crystal=smoothstep(.87,.99,noise(plane*138.))*(1.-smoothstep(.002,.009,wetFoot));')
    change('let drops=rainNormal(p.xz)*(1.-smoothstep(5.,19.,dist));','let drops=rainNormal(p.xz)*(1.-smoothstep(5.,19.,dist))*(1.-smoothstep(.003,.012,wetFoot));')
    return w

def apply(html):
    import json
    from mp import visdepth,roadgrain,meadow
    j=html.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(html[j:])
    w=meadow.apply(shader(roadgrain.apply(visdepth.apply(w))))
    html=meadow.tune(html)
    html=html[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+html[j+n:]
    old=''' const patch=new Uint32Array(392*96*12*6);
 for(let j=0,n=0;j<1152;j++)for(let i=0;i<392;i++){
  let a=j*393+i;patch.set([a,a+1,a+394,a,a+394,a+393],n);n+=6'''
    assert html.count(old)==1
    return html.replace(old,''' const stride=403;
 const patch=new Uint32Array((stride-1)*96*12*6);
 for(let j=0,n=0;j<1152;j++)for(let i=0;i<stride-1;i++){
  let a=j*stride+i;patch.set([a,a+1,a+stride+1,a,a+stride+1,a+stride],n);n+=6''')
