// Shared by single player, client prediction, and room authority. 18 bytes
// per static shard or slab. Build the bucket lists once, without allocating
// 99,041 objects or reconstructing the rendering world on a room server.
let queryGranite;
road.bindRocks=buf=>{
 const view=new DataView(buf.buffer),n=buf.length/18;
 const mm=i=>(buf[i]+256*buf[i+1]+65536*buf[i+2])*.001;
 const dim=i=>view.getUint16(i,true)*.001;
 const key=(x,z)=>x+65536*z,grid=new Map(),next=new Uint32Array(n);
 let reach=0;
 for(let j=0;j<n;j++){
  const i=j*18,ix=Math.floor((mm(i)-8192)/16),iz=Math.floor((mm(i+6)-2048)/16);
  const k=key(ix,iz);
  next[j]=grid.get(k)||0;grid.set(k,j+1);
  reach=Math.max(reach,dim(i+9),dim(i+11))
 }
 return queryGranite=function rocksNear(x,z,range,out){
  const r=range+reach;
  for(let iz=Math.floor((z-r)/16);iz<=Math.floor((z+r)/16);iz++)
   for(let ix=Math.floor((x-r)/16);ix<=Math.floor((x+r)/16);ix++)
    for(let t=grid.get(key(ix,iz));t;t=next[t-1]){
     const i=(t-1)*18,X=mm(i)-8192,Z=mm(i+6)-2048,a=dim(i+9),b=dim(i+11),R=Math.max(a,b);
     if((X-x)**2+(Z-z)**2>(range+R)**2)continue;
     const yaw=buf[i+15]*Math.PI/128;
     out.push({x:X,y:mm(i+3),z:Z,a,b,h:dim(i+13),R,c:Math.cos(yaw),s:Math.sin(yaw),
               tx:view.getInt8(i+16)*.01,tz:view.getInt8(i+17)*.01})
    }
  return out
 }
};
function prepareGranite(){
 if(!queryGranite)road.bindRocks(worldData(false,true).geology[0].buf)
}
road.rocksNear=(x,z,r,out)=>{
 if(!queryGranite)prepareGranite();
 return queryGranite(x,z,r,out)
};
