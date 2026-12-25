// Eight road rows per independent snapshot. Bytes are absolute signed-pressure
// samples about 128. A lost earlier revision is never required to decode one.
function peakTiles(){
 const cache=new Map(),seen=new Map(),scratch=new Uint8Array(4200),dv=new DataView(scratch.buffer);
 let sequence=0,saved=null,ended=false;
 function encode(bank,row,key,page,source,last){
  const size=bank===1?4096:2048;
  const bytes=bank===1?rdata:page?.bytes,offset=bank===1?row*size:(row&3)*size;
  let n=9;
  scratch[0]=bank;dv.setInt16(1,row);
  if(source){
   for(let i=0;i<size;){
    if(bytes[offset+i]===128){i++;continue}
    const start=i;
    do{i++}while(i<size&&i-start<255&&bytes[offset+i]!==128);
    if(n+3+i-start>=size+9){
     scratch[0]|=128;scratch.set(bytes.subarray(offset,offset+size),9);n=9+size;break
    }
    dv.setUint16(n,start);scratch[n+2]=i-start;n+=3;
    for(let j=start;j<i;j++)scratch[n++]=bytes[offset+j]
   }
  }
  // A wheel can straddle two strips or leave the quantized bytes unchanged.
  if(last&&last.data.length===n&&last.data[0]===scratch[0]){
   let i=9;while(i<n&&scratch[i]===last.data[i])i++;
   if(i===n){last.source=source;return last}
  }
  dv.setUint32(3,++sequence);dv.setUint16(7,n-9);
  const rec={source,seq:sequence,data:scratch.slice(0,n)};
  if(cache.size>=4096)cache.delete(cache.keys().next().value);
  cache.set(key,rec);return rec
 }
 function collect(station,mode,g,known,maxBytes=16384){
  const cap=Math.min(65535,maxBytes|0);
  if(cap<11||!Number.isFinite(station)||!(mode>=0&&mode<=6))return [];
  const center=Math.floor(station*1.5),layer=2*mode+Number(!!g);
  let n=2,out,repeat;
  const now=known.clock=(known.clock||0)+1;
  function append(key,rec){
   if(!out){out=new Uint8Array(cap);out[0]=84;out[1]=1}
   out.set(rec.data,n);n+=rec.data.length;known.set(key,{seq:rec.seq,when:now})
  }
  function add(bank,row){
   if(row>32767||row<(bank===1?0:-32))return;
   const page=bank===1?null:coating.page(bank,row);
   const source=bank===1?peakBaseRev[row]:page?.rev||0;
   const key=(bank<<16)|(row&65535),sent=known.get(key);
   if(!source&&!sent)return;
   let rec=cache.get(key);
   if(!rec||rec.source!==source)rec=encode(bank,row,key,page,source,rec);
   if(!sent&&rec.data.length===9||n+rec.data.length>cap)return;
   if(sent?.seq!==rec.seq)append(key,rec);
   else if(!repeat&&now%4===0&&now-sent.when>=100)repeat={key,rec}
  }
  // Start at the driver's tyres. Other drivers' tracks are fetched on approach.
  for(let i=0;i<=510&&n+9<=cap;i++){
   const row=center+(i&1?(i+1)>>1:-(i>>1));
   if(mode)add(layer,row);
   if(g)add(1,row+6)
  }
  if(repeat&&n+repeat.rec.data.length<=cap)append(repeat.key,repeat.rec);
  return out?[out.slice(0,n)]:[]
 }
 function receive(packet){
  if(ended||!(packet instanceof Uint8Array)||packet.length<11||packet.length>65535||packet[0]!==84||packet[1]!==1)return false;
  const view=new DataView(packet.buffer,packet.byteOffset,packet.byteLength),todo=[];
  // Validate the complete bundle before touching either the solver or the GPU.
  for(let i=2;i<packet.length;){
   if(i+9>packet.length)return false;
   const bank=packet[i]&127,raw=packet[i]&128,row=view.getInt16(i+1),seq=view.getUint32(i+3),len=view.getUint16(i+7);
   const size=bank===1?4096:2048,key=(bank<<16)|(row&65535);
   i+=9;const end=i+len;
   if(!seq||bank<1||bank>13||row<(bank===1?0:-32)||end>packet.length||len>size||raw&&len!==size)return false;
   if(!raw){
    let prev=0;
    for(let j=i;j<end;){
     if(j+3>end)return false;
     const start=view.getUint16(j),count=packet[j+2];j+=3+count;
     if(start<prev||!count||j>end||start+count>size)return false;
     prev=start+count
    }
   }
   if((seen.get(key)||0)<seq)todo.push({bank,row,key,seq,raw,size,i,end});
   i=end
  }
  for(const {bank,row,key,seq,raw,size,i,end} of todo){
   if((seen.get(key)||0)>=seq)continue;
   const bytes=scratch.subarray(0,size);
   if(raw)bytes.set(packet.subarray(i,end));
   else{
    bytes.fill(128);
    for(let j=i;j<end;){
     const start=view.getUint16(j),count=packet[j+2];j+=3;
     bytes.set(packet.subarray(j,j+count),start);j+=count
    }
   }
   if(bank===1){
    rdata.set(bytes,row*size);
    dirtyLow=Math.min(dirtyLow,row*8);dirtyHigh=Math.max(dirtyHigh,row*8+7)
   }else coating.put(bank,row,bytes,i===end);
   seen.set(key,seq)
  }
  return true
 }
 function reset(){
  seen.clear();cache.clear();clearRuts();coating.swap()
 }
 function enter(memory){
  if(saved)return;
  memory.endComparison();
  const residue=bedResidue.slice();
  memory.beginComparison();
  saved={weather:coating.swap(),residue};peakSharedRoad=true;ended=false;seen.clear()
 }
 function leave(memory){
  if(!saved)return;
  peakSharedRoad=false;ended=true;seen.clear();memory.endComparison();
  coating.swap(saved.weather);bedResidue.set(saved.residue);saved=null
 }
 return {collect,receive,enter,leave,reset}
}
