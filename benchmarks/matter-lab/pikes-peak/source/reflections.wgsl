// A material ID and a smooth view-space normal fit in the existing HDR
// target. Only tagged opaque fragments use these finite, positive half
// floats (2..8188). Sky, unpainted ground and overlays return alpha <= 1.
// Texture loads must be unfiltered. Half interpolation would mix the IDs.
fn reflectionTag(normal:vec3f,kind:i32)->f32{
 if(C.optics.w<.5||!(kind==11||kind==12||kind==13||kind==4)){return 1.;}
 let n=vec3f(dot(normal,C.right.xyz),-dot(normal,C.up.xyz),dot(normal,C.aim.xyz));
 // A reflected direction is invariant to the sign of the normal. Fold
 // into the camera-facing hemisphere and use an equal-area projection.
 let signZ=select(1.,-1.,n.z>0.);
 let q=n.xy*(signZ*inverseSqrt(1.+abs(n.z)));
 let cell=vec2u(clamp(floor(32.*q+32.),vec2f(0.),vec2f(63.)));
 let kindBits=select(select(2u,1u,kind==12),0u,kind==11);
 return unpack2x16float(0x4000u+(kindBits<<12u)+(cell.y<<6u)+cell.x).x;
}

fn specCode(ij:vec2i)->u32{
 let a=textureLoad(hdr,ij,0).a;
 return pack2x16float(vec2f(a,0.));
}
fn specNormal(bits:u32)->vec3f{
 let uv=(vec2f(vec2u(bits&63u,(bits>>6u)&63u))+.5)/32.-1.;
 let radius=min(1.,dot(uv,uv));
 return normalize(vec3f(uv*sqrt(2.-radius),radius-1.));
}
fn specPosition(uv:vec2f,z:f32)->vec3f{
 return vec3f((2.*uv-1.)*C.aim.w*vec2f(C.right.w,1.),1.)*z;
}
fn specUV(pos:vec3f)->vec2f{
 return .5+pos.xy/(vec2f(C.right.w,1.)*(2.*C.aim.w*pos.z));
}

// March a clipped segment in pixel space. Reciprocal Z interpolates
// linearly there, even when the second endpoint is behind the camera.
// Return (uv, positive view depth, confidence). Misses retain the probe.
fn traceSpec(pos:vec3f,n:vec3f,dir:vec3f,reach:f32,steps:i32)->vec4f{
 let bias=.006+.0016*pos.z;
 let start=pos+n*bias+dir*(bias*1.6);
 if(start.z<=.095){return vec4f(0.);}
 let lengthLimit=min(reach,(start.z-.09)/max(.0001,-dir.z));
 let end=start+dir*lengthLimit;
 let a=specUV(start);
 let travel=specUV(end)-a;
 let edge=select(a,1.-a,travel>vec2f(0.))/max(abs(travel),vec2f(1e-7));
 let fraction=min(1.,min(edge.x,edge.y));
 if(fraction<=0.||any(a<=vec2f(0.))||any(a>=vec2f(1.))){return vec4f(0.);}
 let path=travel*fraction;
 let span=length(path*vec2f(textureDimensions(depth)));
 if(span<2.){return vec4f(0.);}
 let invZ=1./start.z;
 let gradient=(1./end.z-invZ)*fraction;
 let count=min(steps,i32(ceil(span*.64)));
 var last=0.;
 var inFront=false;
 for(var j=1;j<=count;j++){
  let t=f32(j)/f32(count);
  let cursor=t*(.11+.89*t);
  let uv=a+path*cursor;
  let r=1./(invZ+cursor*gradient);
  let scene=zView(uv);
  let error=r-scene;
  if(error>=0.&&inFront&&cursor*span>1.5){
   var lo=last;var hi=cursor;
   for(var k=0;k<5;k++){
    let mid=.5*(lo+hi);
    if(1./(invZ+mid*gradient)>=zView(a+path*mid)){hi=mid;}else{lo=mid;}
   }
   let point=a+path*hi;
   let z=zView(point);
   let over=abs(1./(invZ+hi*gradient)-z);
   let allowed=.023+.014*z;
   let border=min(point,1.-point);
   let fade=smoothstep(.006,.079,min(border.x,border.y));
   let gap=length(specPosition(point,z)-pos);
   let confidence=fade*(1.-smoothstep(.18*allowed,allowed,over))
         *smoothstep(2.*bias,7.*bias,gap)*(1.-smoothstep(.66*reach,reach,gap));
   if(confidence>.002){return vec4f(point,z,confidence);}
  }
  inFront=error<0.;
  last=cursor;
 }
 return vec4f(0.);
}

// Match the footprint to the distance travelled and to the reflecting
// surface. Reject neighbours across a silhouette before resolving.
fn specRadiance(hit:vec4f,source:vec3f,kind:u32)->vec3f{
 let dim=vec2f(textureDimensions(hdr));
 let spread=select(select(.012,.022,kind==6u),.005,kind==5u);
 let distanceToHit=length(specPosition(hit.xy,hit.z)-source);
 let radius=clamp(spread*dim.y*distanceToHit/(2.*C.aim.w*hit.z),.5,5.);
 var color=textureSampleLevel(hdr,clampSam,hit.xy,0.).rgb;
 var total=1.;
 for(var k=0;k<6;k++){
  let uv=hit.xy+C.spiral[k].xy*(radius*.39)/dim;
  let w=.58*(1.-smoothstep(.009,.061,abs(zView(uv)-hit.z)/hit.z));
  color+=textureSampleLevel(hdr,clampSam,uv,0.).rgb*w;
  total+=w;
 }
 return min(color/total,vec3f(3.5));
}
fn specWeight(kind:u32,cosine:f32)->f32{
 let base=select(select(.084,.32,kind==6u),.125,kind==5u);
 return base+(.74-base)*pow(1.-sat(abs(cosine)),5.);
}

fn reflectedScene(c:vec3f,uv:vec2f,center:f32)->vec3f{
 if(center>48.){return c;}
 let size=vec2i(textureDimensions(hdr));
 let pixel=vec2i(uv*vec2f(size));
 let tag=specCode(pixel);
 if(tag<0x4000u||tag>=0x7000u){return c;}
 let kind=tag>>12u;
 let pos=specPosition(uv,center);
 let incident=normalize(pos);
 let normal=specNormal(tag);
 var filtered=normal;
 // Average only agreeing normals on the same finish to suppress sparkle
 // from the finite quantization, retaining bevels and panel seams.
 for(var i=0;i<4;i++){
  let j=select(vec2i(0,1),vec2i(1,0),i%2==1)*select(1,-1,i>1);
  let other=specCode(clamp(pixel+j,vec2i(0),size-1));
  if((other>>12u)==kind){
   let dn=specNormal(other);
   filtered+=dn*smoothstep(.973,.998,dot(dn,normal));
  }
 }
 let n=normalize(filtered)*select(1.,-1.,dot(incident,normal)>0.);
 let dir=reflect(incident,n);
 let first=traceSpec(pos,n,dir,36.,32);
 if(first.w<=0.){return c;}
 var outgoing=specRadiance(first,pos,kind);
 // Trace the actual second segment from the first hit. It reads opaque
 // radiance only. There is no previous-frame reflection feedback.
 if(C.optics.x>.5){
  let secondTag=specCode(vec2i(first.xy*vec2f(size)));
  if(secondTag>=0x4000u&&secondTag<0x7000u){
   let kind2=secondTag>>12u;
   let origin=specPosition(first.xy,first.z);
   let h=specNormal(secondTag);
   let n2=select(h,-h,dot(dir,h)>0.);
   let second=traceSpec(origin,n2,reflect(dir,n2),19.,20);
   if(second.w>0.){
    let gain=second.w*specWeight(kind2,dot(n2,dir));
    outgoing=mix(outgoing,specRadiance(second,origin,kind2),gain);
   }
  }
 }
 let weight=specWeight(kind,dot(n,incident))*first.w*(1.-smoothstep(25.,48.,center));
 return mix(c,outgoing,weight);
}
