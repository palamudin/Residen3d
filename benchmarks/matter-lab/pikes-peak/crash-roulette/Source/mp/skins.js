// A sparse stream addresses detachable vertices only. Part-local geometry
// and normals freeze on separation. Both views and the sun use this pose.
function skinList(data,source){
 const ids=[];
 for(let j=0;j<source.length;j++){
  const part=tearIds[data[source[j]*16+3]];
  if(part)ids.push(j+((part-1)<<24))
 }
 return new Uint32Array(ids)
}
function skinMatrices(c,pose,captured,changed,peer=false){
 const out=new Float32Array(160),id=[[1,0,0],[0,1,0],[0,0,1]];
 for(let i=0;i<10;i++){
  const bit=1<<i,j=i*16;
  const [o,h,work,hinge,axis]=skins[i];
  if(c.partMask&bit){
   const body=peer?null:loosePose(c,i);
   if(!body||!pose){out[j+15]=3;continue}
   const local=v=>[dot3(v,pose.x),dot3(v,pose.y),dot3(v,pose.f)];
   const rot=[body.right,body.up,body.forward].map(local);
   const t=Vsub(local(Vsub(body.center,pose.p)),partVector(rot,c.fragments[i].pivot||o));
   for(let k=0;k<3;k++)out.set(rot[k],j+4*k);
   out.set(t,j+12);out[j+15]=captured&bit?2:1
  }else if(changed&&c.seams?.[i]>.40){
   const theta=((c.seams[i]-.40)/.60)**1.55*(i<2?.53:i<4?.28:i<8?.39:.27);
   const r=id.map(a=>turnPiece(a,axis,theta));
   for(let k=0;k<3;k++)out.set(r[k],j+4*k);
   out.set(Vsub(hinge,partVector(r,hinge)),j+12);out[j+15]=4
  }
 }
 return out
}
function poseSkins(vertices,ids,cache,m){
 for(let j=0;j<ids.length;j++){
  const a=ids[j],k=(a>>>24)*16,t=m[k+15];if(!t)continue;
  const o=(a&0xffffff)*10;
  if(t===3){vertices.fill(0,o,o+3);continue}
  if(t===1)cache.set(vertices.subarray(o,o+6),6*j);
  const v=t===4?vertices:cache,b=t===4?o:6*j;
  for(let u=0;u<6;u+=3){
   const x=v[b+u],y=v[b+u+1],z=v[b+u+2];
   for(let r=0;r<3;r++)vertices[o+u+r]=m[k+r]*x+m[k+4+r]*y+m[k+8+r]*z+(u?0:m[k+12+r])
  }
 }
}
