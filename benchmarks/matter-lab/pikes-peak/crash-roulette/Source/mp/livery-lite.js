// Lite only. Keep distant cards cheap and bake colour once for the visible
// deformed mesh from the same material-space coordinates as the GPU.
const rrFilter=['none','hue-rotate(34deg) saturate(1.32) brightness(1.3)','hue-rotate(220deg)','hue-rotate(67deg) brightness(1.7)','saturate(0) brightness(2.35)','hue-rotate(272deg)'];
function rrLiteCoat(mesh,k){
 if(k==null||k<0)return;
 if(mesh.coat===k)return mesh.ink;
 const ink=mesh.ink??=new Uint8Array(mesh.base.length/10*3),a=mesh.base;
 const palette=[0xd51022,0xffa005,0x193fbc,0xb0dc08,0xeaf3fa,0x7922c4];
 const white=0xf6f8ff,dark=0x161a22,orange=0xff4d09;
 for(let i=0,j=0;i<a.length;i+=10,j+=3){
  if(a[i+9]!==11)continue;
  const x=Math.abs(a[i]),y=a[i+1],z=a[i+2],rear=smooth(1.81,2.24,-z),s=-z+rear*(.898-x);
  let shade=palette[k];
  if(!k){
   if(s>.48+1.055*(y-.22)||y>1.32&&x<.52)shade=dark;
   if(Math.abs(x-.044)<.031)shade=white
  }else if(k===1){
   if(y<.415+.326*(s-.6)&&s>.12&&s<2.57)shade=dark;
   if(Math.abs(y-.25-.93*s)<.125&&s>.02&&s<.84||s>1.5&&Math.abs(s-y*1.1-1.57)<.2||z>1.15&&x>.28&&x<.55)shade=white
  }else if(k===2){
   const path=y-.55-.09*Math.sin(4.7*s+1)-.028*Math.sin(9.3*s)-.1*smooth(.2,1.3,s);
   if(s>.31&&Math.abs(path)<.16&&Math.cos(54*path)>0||z>1&&Math.abs(x-.38-.08*Math.sin(5*z))<.04)shade=0x20d8ff
  }else if(k===3){
   const r=s-.61*(y-.32);
   if(y<.35||Math.abs(r-.35)<.162||Math.abs(r-1)<.157||z>1.16&&x<.26||s>1.72&&y<.69)shade=dark
  }else if(k===4){
   if(y>1.06+.02*s||Math.abs(s-1.02*(y-.22)-1.1)<.092||z>.9&&Math.abs(x-.23-.29*(2.25-z))<.085||rear&&Math.abs(a[i]+.11)<.103)shade=orange
  }else if(s>y-.17&&s<2.48&&Math.sin(29*y-11*s)>.54&&Math.cos(19*s-9*y)>-.5)shade=0xc4c3ec;
  ink[j]=shade>>16;ink[j+1]=(shade>>8)&255;ink[j+2]=shade&255
 }
 mesh.coat=k;return ink
}
