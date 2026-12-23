// Spatial antialiasing for the HDR buffer. No history, jitter or samples
// from a different frame. Evaluate contrast in a compressed luma domain,
// but recover coverage against the linear colours at the edge.
fn edgeLuma(c:vec3f)->f32{
 return max(0.,dot(c,vec3f(.2126,.7152,.0722)));
}
fn edgeContrast(y:f32)->f32{
 return sqrt(y/(1.+y));
}
fn edgeDepth(p:vec2i)->f32{
 return viewScale()-textureLoad(depth,clamp(p,vec2i(0),vec2i(textureDimensions(depth))-1),0);
}
fn edgeSpan(origin:vec2f,along:vec2f,mid:f32,threshold:f32)->vec2f{
 // March along the boundary between texel rows. Bilinear filtering
 // provides the two-row average in one fetch. Refine the first crossing.
 var previous=0.;
 var last=0.;
 for(var i=0;i<7;i++){
  let t=1.+f32(i)+max(0.,f32(i)-3.)*max(0.,f32(i)-3.)*.5;
  let y=edgeLuma(textureSampleLevel(hdr,clampSam,origin+along*t,0.).rgb);
  let delta=y-mid;
  if(abs(delta)>=threshold){
   let f=sat((threshold-last)/max(.000001,abs(delta)-last));
   return vec2f(mix(previous,t,f),delta);
  }
  last=abs(delta);previous=t;
 }
 return vec2f(13.,0.);
}
fn resolveEdges(c:vec3f,uv:vec2f,px:vec2f)->vec3f{
 let sx=vec2f(px.x,0.);let sy=vec2f(0.,px.y);
 let left=textureSampleLevel(hdr,clampSam,uv-sx,0.).rgb;
 let right=textureSampleLevel(hdr,clampSam,uv+sx,0.).rgb;
 let top=textureSampleLevel(hdr,clampSam,uv-sy,0.).rgb;
 let bottom=textureSampleLevel(hdr,clampSam,uv+sy,0.).rgb;
 let y=edgeLuma(c);
 let m=edgeContrast(y);
 let n=edgeContrast(edgeLuma(top));let s=edgeContrast(edgeLuma(bottom));
 let e=edgeContrast(edgeLuma(right));let w=edgeContrast(edgeLuma(left));
 let hi=max(max(n,s),max(e,w));let lo=min(min(n,s),min(e,w));
 let contrast=max(hi,m)-min(lo,m);
 let onset=.011+.052*max(hi,m);
 if(contrast<=onset){return c;}
 let p=vec2i(uv*vec2f(textureDimensions(depth)));
 let z=edgeDepth(p);
 let around=vec4f(edgeDepth(p+vec2i(-1,0)),edgeDepth(p+vec2i(1,0)),
                  edgeDepth(p+vec2i(0,-1)),edgeDepth(p+vec2i(0,1)));
 let dz=abs(around-z)/max(around,vec4f(z));
 let silhouette=smoothstep(.025,.18,max(max(dz.x,dz.y),max(dz.z,dz.w)));
 // Protect fine stone and bark. A small luma variation with smooth
 // depth is texture detail, not a foreground/background coverage error.
 let gain=smoothstep(onset,onset*2.4,contrast)
          *max(silhouette,smoothstep(.079,.21,contrast));
 if(gain<=.001){return c;}
 let tl=textureSampleLevel(hdr,clampSam,uv-sx-sy,0.).rgb;
 let tr=textureSampleLevel(hdr,clampSam,uv+sx-sy,0.).rgb;
 let bl=textureSampleLevel(hdr,clampSam,uv-sx+sy,0.).rgb;
 let br=textureSampleLevel(hdr,clampSam,uv+sx+sy,0.).rgb;
 let nw=edgeContrast(edgeLuma(tl));let ne=edgeContrast(edgeLuma(tr));
 let sw=edgeContrast(edgeLuma(bl));let se=edgeContrast(edgeLuma(br));
 // Compare the curvature in three parallel columns or rows. The
 // dominant axis and the stronger adjacent step choose the boundary.
 let horizontal=2.*abs(n+s-2.*m)+abs(nw+sw-2.*w)+abs(ne+se-2.*e);
 let vertical=2.*abs(w+e-2.*m)+abs(nw+ne-2.*n)+abs(sw+se-2.*s);
 let row=horizontal>=vertical;
 let minus=select(w,n,row);let plus=select(e,s,row);
 let neg=abs(minus-m)>=abs(plus-m);
 let near=select(select(right,bottom,row),select(left,top,row),neg);
 let normal=select(sx,sy,row)*select(.5,-.5,neg);
 let tangent=select(sy,sx,row);
 let across=edgeLuma(near);
 var coverage=0.;
 if(abs(select(plus,minus,neg)-m)>.28*contrast){
  let mid=.5*(across+y);let bound=max(.00001,.24*abs(across-y));
  let a=edgeSpan(uv+normal,tangent,mid,bound);
  let b=edgeSpan(uv+normal,-tangent,mid,bound);
  let end=select(b,a,a.x<b.x);
  // Keep long flat edges sharp. Only a corner that enters this pixel
  // from the other side of the boundary contributes fractional area.
  if(end.y*(across-y)>0.){coverage=.5-end.x/(a.x+b.x);}
 }
 // Subpixel needles, grass, and gaps in the crown often have no long
 // edge to follow. Recover a fraction of the neighbourhood mean instead.
 let mean=((n+s+e+w)*2.+nw+ne+sw+se)/12.;
 let diagonal=min(vertical,horizontal)/max(.00001,max(vertical,horizontal));
 let isolated=smoothstep(.335-.16*diagonal,.86,abs(mean-m)/contrast);
 let subpixel=isolated*mix(.27,.59,silhouette);
 let average=((top+bottom+left+right)*2.+tl+tr+bl+br)/12.;
 let fraction=subpixel/max(.001,coverage+subpixel);
 let candidate=mix(near,average,fraction);
 let weight=gain*max(coverage,subpixel);
 // A bounded convex blend reduces bright sky bleed around a dark tip.
 let hdrRatio=sqrt(max(1.,y)/max(1.,edgeLuma(candidate)));
 return mix(c,candidate,weight*min(1.,hdrRatio));
}
