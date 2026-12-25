function createKitchen(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:devicePixelRatio<1.6&&innerWidth*innerHeight<=3000000,depth:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
 if(!gl)throw Error('Enable WebGL 2 and hardware acceleration, then reload.');
 const {mesh,shader}=makeTools(gl),standard=shader(vertex,frag),shadow=shader(vertex,depthFrag),post=shader(screenVS,screenFS);
 const mats=['stone','board','linen','steel','edge','walnut','brass','ceramic','ivory','coffee','crema','bread','bits','-','cut'];
 const upload=b=>({geom:mesh(b.v,[3,3,2],b.i),mat:mats.indexOf(b.mat)});
 const knife=pastryKnife().map(upload),cup=coffeeMug().map(upload);
 const boardSet=[board(),linen(),littles()].map(upload);
 const ground=upload(sheet('stone',1,1,(u,t)=>[(u-.5)*24,-.216,(t-.5)*24,0,1,0,u,t]));
 const set=(target,m,mode=gl.CLAMP_TO_EDGE)=>{
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,m);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,...(target===gl.TEXTURE_3D?[gl.TEXTURE_WRAP_R]:[])])gl.texParameteri(target,k,mode);
 };
 const tex=(img)=>{
   const id=gl.createTexture(),t=gl.TEXTURE_2D;gl.bindTexture(t,id);
   gl.texImage2D(t,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);set(t,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(t);
   const ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(t,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   return id
 };
 const under=tex(imgs.under),fill=tex(imgs.fill),bench=tex(imgs.bench),skin=tex(imgs.skin),crumb=tex(imgs.crumb);
 const frame=gl.createFramebuffer(),depth=gl.createRenderbuffer(),frameTex=gl.createTexture(),sf=gl.createFramebuffer(),st=gl.createTexture();
 const t=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER;
 const ss=matchMedia('(pointer:coarse)').matches?1536:2048;
 gl.bindTexture(t,st);set(t,gl.LINEAR);gl.texParameteri(t,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(t,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 gl.texImage2D(t,0,gl.DEPTH_COMPONENT24,ss,ss,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.bindFramebuffer(fb,sf);gl.framebufferTexture2D(fb,gl.DEPTH_ATTACHMENT,t,st,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow target unavailable.');
 const lightVP=mul(S(1/3,1/3,-1/6),RX(.84),RY(2.22));
 let cachedHeight=-1,cachedStance=0,cachedHand=0,bread=[],face=[],bits=[],mask,buf,vol,VP,proj=[],width=0,H=0;
 const dispose=a=>a.forEach(b=>b.geom.dispose());
 function resize(){
   cachedHand=0;
   let f=Math.min(devicePixelRatio||1,2,Math.sqrt(5300000/(innerWidth*innerHeight)));
   width=canvas.width=Math.round(innerWidth*f);H=canvas.height=Math.round(innerHeight*f);
   gl.bindFramebuffer(fb,frame);gl.bindTexture(t,frameTex);set(t,gl.LINEAR);
   gl.texImage2D(t,0,gl.RGBA8,width,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,t,frameTex,0);
   gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,H);
   gl.framebufferRenderbuffer(fb,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
   if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('View target unavailable.');
 }
 function serve(b){
    cachedHand=0;
    dispose(bread);bread=[upload(b.shell),upload(b.garnish)];
    if(buf){gl.deleteTexture(buf);gl.deleteTexture(mask);gl.deleteTexture(vol)}
    mask=tex(b.tex);buf=tex(b.rim);vol=gl.createTexture();const u=gl.TEXTURE_3D,{W,H,vox}=b.volume;
    gl.bindTexture(u,vol);set(u,gl.LINEAR);gl.texImage3D(u,0,gl.RG8,W,W,H,0,gl.RG,gl.UNSIGNED_BYTE,vox);
 }
 function split(b,angle,d,result){
    cachedHand=0;
    dispose(face);dispose(bits);
    face=[upload(makeSection(b,cos(angle),sin(angle),d))];
    bits=[upload(fragments(result,cos(angle),sin(angle),d))];
 }
 const empty=gl.createVertexArray();
 function draw(state){
   const {angle,d,drop,blade,slide,stroke,hand,zoom,rx,ry,panX,panY,kind}=state;
   const {yaw,stance,px,pz}=state;
   const camera=chefView(state.chef,width/H,slide,stance);
   const {dist,look,eye,short,view}=camera;
   VP=camera.VP;
   const whole=hand===2,held=whole?0:hand;
   let lens=zoom;
   const carried=(object,side)=>hand&&object===1&&side===held;
   const packets=[];
   function add(batch,m=I,object=0,side=0){
     for(const p of batch)packets.push({p,model:m,object,side});
   }
   add([ground]);add(boardSet);add(cup,mul(T(2.48,-.216,-2.36),RY(-.34),S(.812)));
   const {theta,nx,nz}=cuttingFrame(state);
   const line=[nx,nz,d],bearing=mix(yaw,camera.az,slide);
   const footprint=[px*(1-slide),pz*(1-slide),cos(bearing),sin(bearing)];
   const debris=mul(T(px,0,pz),RY(yaw));
   proj=[];
   if(!slide){
     if(whole){const r=raisedLoaf(camera,state);add(bread,r.m,1);lens=r.lens}
     else add(bread,mul(T(px,0,pz),RY(angle)),1);
     if(state.work>0)add(bits,debris,-1)
   }
   else{
     add(bits,debris,-1);
     for(let side of [-1,1]){
       const pivot=d*.5+side*.447;
       let m=portionPose(state,camera,side);
       if(hand===side){
          let distance=3.8/short;
          m=mul(T(...eye),look,T(panX,panY,-distance),RX(rx),RY(ry+side*Math.PI*.5),T(-pivot,-.335,0),RY(theta));
       }
       add(bread,m,1,side);add(face,m,1,side);
       proj.push({side,point:apply(mul(VP,m),[pivot*nx,.35,pivot*nz])});
     }
   }
   const rest=1-drop;
   const faded=state.fade&&state.mode==='aim',pose=knifePose(state);
   if(slide<.99&&!faded)add(knife,pose);
   const depth=state.mode==='saw'?blade:(state.mode==='release'||state.mode==='splitting')?0:-1;
   const globals={travel:state.work,line,held,blade:depth,footprint,pin:state.peg,
     sight:state.mode==='aim'?area(drop-.8,.2):0,spread:slide,park:rest,eye,kind,focus:dist,lifted:+!!hand,lightVP};
   if(!hand||hand!==cachedHand||cachedHeight!==state.chef||cachedStance!==stance){
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.bindFramebuffer(fb,sf);gl.viewport(0,0,ss,ss);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.2,2.);
   shadow({...globals,VP:lightVP});
   for(const {p,model,object,side} of packets){
      if(p===ground||carried(object,side))continue;
      shadow({model,object,side,mat:p.mat});p.geom()
   }
   gl.disable(gl.POLYGON_OFFSET_FILL);
   gl.bindFramebuffer(fb,frame);gl.viewport(0,0,width,H);gl.clearColor(.09,.087,.08,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   standard({...globals,VP,texUnder:[8,under],texBench:[0,bench],texFill:[7,fill],texSkin:[1,skin],texCrumb:[2,crumb],texBread:[3,buf],texMask:[6,mask],texShadow:[4,st],texVolume:[5,vol]});
   for(const {p,model,object,side} of packets){
      if(carried(object,side))continue;
      standard({model,object,side,mat:p.mat});p.geom()
   }
   if(faded){
      // Resolve only the front surface of the knife, then tint the visible
      // area once. Preserve the focus channel of the pastry behind it.
      gl.colorMask(false,false,false,false);
      shadow({...globals,VP,model:pose,object:0,side:0,mat:3});
      for(const p of knife)p.geom();
      gl.colorMask(true,true,true,true);
      gl.enable(gl.BLEND);gl.blendColor(0,0,0,.205);
      gl.blendFuncSeparate(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA,gl.ZERO,gl.ONE);
      standard({model:pose,object:0,side:0});
      for(const p of knife){standard({mat:p.mat});p.geom()}
      gl.disable(gl.BLEND)
   }
   gl.bindFramebuffer(fb,null);gl.disable(gl.DEPTH_TEST);
   gl.bindTexture(t,frameTex);gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,hand?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);if(hand)gl.generateMipmap(t);
   cachedHand=hand;cachedHeight=state.chef;cachedStance=stance;
   }
   gl.disable(gl.DEPTH_TEST);
   post({texFrame:[0,frameTex],lifted:whole?state.lift:+!!hand});gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(null);
   if(hand){
      // The bench stays cached. Refresh only the object's own shadow map, so
      // creases and toppings cast a moving shadow as the chef turns the food.
      const packet=packets.find(({object,side})=>carried(object,side));
      const anchor=apply(packet.model,[0,state.midY,0]);
      const lamp=mul(S(1.74,1.74,1.5),lightVP,T(...anchor.map(x=>-x)));
      gl.enable(gl.DEPTH_TEST);gl.bindFramebuffer(fb,sf);gl.viewport(0,0,ss,ss);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.2,2.);
      shadow({...globals,VP:lamp});
      for(const {p,model,object,side} of packets)if(carried(object,side)){
        shadow({model,object,side,mat:p.mat});p.geom()
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(fb,null);gl.viewport(0,0,width,H);gl.clear(gl.DEPTH_BUFFER_BIT);
      standard({...globals,lightVP:lamp,VP:mul(S(lens,lens,1),view),texUnder:[8,under],texBench:[0,bench],texFill:[7,fill],texSkin:[1,skin],texCrumb:[2,crumb],texBread:[3,buf],texMask:[6,mask],texShadow:[4,st],texVolume:[5,vol]});
      for(const {p,model,object,side} of packets)if(carried(object,side)){
        standard({model,object,side,mat:p.mat});p.geom()
      }
   }
 }
 function at(x,y,level){
   const inv=invertMat4(VP);
   const a=unprojectNDC(inv,x/innerWidth*2-1,1-y/innerHeight*2,-1);
   const b=unprojectNDC(inv,x/innerWidth*2-1,1-y/innerHeight*2,1);
   return a.map((v,i)=>mix(v,b[i],(level-a[1])/(b[1]-a[1])));
 }
 function nearest(x,y){
   let best=0,ds=Infinity;
   for(const p of proj){
     let d=Math.hypot((p.point[0]+1)*innerWidth*.5-x,(1-p.point[1])*innerHeight*.5-y);
     if(d<ds){best=p.side;ds=d}
   }
   return ds<Math.min(innerWidth,innerHeight)*.35?best:0
 }
 resize();
 return {draw,at,nearest,resize,serve,split,project:p=>apply(VP,p),error:()=>gl.getError()};
}
