// The static player and Node's offline packer share this conversion. Mip
// chains are level-major. Keep all the layers, dropping only the top mip.
function phoneAsset(key,bytes){
 const skip={boughs:128*128*256*4,soil:512*512*6*4,foam:256*256*17*4,rind:1024*1024*4}[key]
 if(skip)return bytes.slice(skip)
 if(key!=='atlas'&&key!=='focus')return bytes
 const src=new Uint8Array(bytes),dst=new Uint8Array(src.length/4)
 for(let y=0,o=0;y<src.length/2048;y+=2){
   for(let x=0,i=2048*y;x<512;x+=2,i+=8){
     if(key==='atlas'&&(y>>9)===9){
       // Four heights per sand cell. Rebuild shared corners at 10 mm pitch.
       dst[o++]=src[i];dst[o++]=src[i+5];dst[o++]=src[i+2050];dst[o++]=src[i+2055]
     }else for(let k=i;k<i+4;k++)dst[o++]=(src[k]+src[k+4]+src[k+2048]+src[k+2052]+2)>>2
   }
 }
 return dst.buffer
}
if(typeof module!=='undefined'&&module.exports)module.exports=phoneAsset
