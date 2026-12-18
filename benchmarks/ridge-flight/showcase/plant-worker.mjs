import {authorPacket,packetTransfers} from './plant-packet.mjs'
self.onmessage=({data:role})=>{
  try{
    const data=authorPacket(role,text=>self.postMessage({kind:'progress',text,role}))
    self.postMessage({kind:'packet',data},packetTransfers(data))
  }catch(e){self.postMessage({kind:'error',text:e.message,role})}
}
