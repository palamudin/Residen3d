// Lazy, serverless game transport. Only discovery and encrypted WebRTC
// signalling use MQTT. No networking takes place until the user joins.
function peakLink(room,hooks={}){
 const config={broker:'wss://broker.emqx.io:8084/mqtt',
  iceServers:[{urls:'stun:stun.l.google.com:19302'}],maxPeers:7,
  ...globalThis.PEAK_LINK,...hooks.config};
 const enc=new TextEncoder(),dec=new TextDecoder(),bytes=s=>enc.encode(s);
 const random=n=>crypto.getRandomValues(new Uint8Array(n));
 const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
 const key=hex(random(6)),peers=new Map(),seen=new Set(),limit=262144;
 let closed=false,local,topic,secret,socket,retry,heartbeat,errors=0;
 const notice=s=>{if(!closed)hooks.status?.(s)};
 const error=s=>{if(!closed)hooks.error?.(s)};
 const size=d=>typeof d==='string'?bytes(d).length:d instanceof Uint8Array?d.byteLength:Infinity;
 const valid=id=>typeof id==='string'&&id!==key&&/^[a-f0-9]{12}$/.test(id);
 const active=p=>!closed&&peers.get(p.id)===p;
 function drop(p){
  if(peers.get(p.id)!==p)return;
  peers.delete(p.id);
  clearTimeout(p.timer);
  p.dc?.close();p.pc?.close();
  if(p.ready)hooks.down?.(p.id)
 }
 function ready(p){
  if(active(p)&&!p.ready){
   clearTimeout(p.timer);p.ready=true;hooks.up?.(p.id)
  }
 }
 function send(to,data){
  const p=peers.get(to);
  if(closed||!p?.ready||typeof data==='string'&&data.length>65536)return false;
  const n=size(data);
  if(n>65536)return false;
  try{
   if(p.pc){
    if(p.dc.readyState!=='open'||p.dc.bufferedAmount+n>limit)return false;
    p.dc.send(data)
   }else{
    if(p.pending+n>limit)return false;
    local.postMessage({id:key,to,data});p.pending+=n
   }
   return true
  }catch{return false}
 }

 // Same storage partition. A welcome precedes the first game message,
 // including a message sent synchronously in the up callback.
 function shout(type,to){local?.postMessage({id:key,type,to})}
 function tab({data:m}){
  if(closed||!valid(m?.id)||m.to&&m.to!==key)return;
  const id=m.id;
  let p=peers.get(id);
  if(m.type==='hello'||m.type==='welcome'){
   if(p?.pc){drop(p);p=null}
   if(!p){
    if(closed||peers.size>=config.maxPeers)return;
    peers.set(id,p={id,pending:0,ack:0});
    if(m.type==='hello')shout('welcome',id)
   }
   p.last=Date.now();ready(p)
  }else if(p&&!p.pc){
   p.last=Date.now();
   if(m.type==='bye')drop(p);
   else if(Number.isSafeInteger(m.ack)&&m.ack>0)p.pending=Math.max(0,p.pending-m.ack);
   else if(m.to===key&&size(m.data)<=65536){
    p.ack+=size(m.data);
    if(p.ack>=16384){local.postMessage({id:key,to:id,ack:p.ack});p.ack=0}
    hooks.receive?.(id,m.data)
   }
  }
 }

 // The smaller random key initiates. Tag trickled ICE with the negotiation
 // ID so a late answer or candidate cannot leak into the next connection.
 function make(id,sid){
  if(peers.size>=config.maxPeers)return;
  const pc=new RTCPeerConnection({iceServers:config.iceServers,
   iceTransportPolicy:config.iceTransportPolicy||'all'});
  const p={id,pc,sid};peers.set(id,p);
  function timeout(ms){
   clearTimeout(p.timer);
   p.timer=setTimeout(()=>{
    if(!active(p))return;
    drop(p);error('Peer unreachable. Check connectivity or configure a TURN relay.')
   },ms)
  }
  timeout(22000);
  pc.onconnectionstatechange=()=>{
   if(!active(p))return;
   const state=pc.connectionState;
   if(state==='failed'||state==='closed')drop(p);
   else if(state==='disconnected')timeout(10000);
   else if(state==='connected'&&p.ready)clearTimeout(p.timer)
  };
  pc.onicecandidate=e=>{
   if(e.candidate&&active(p)&&!p.ready)say('ice',id,sid,e.candidate.toJSON())
  };
  function bind(dc){
   if(p.dc||!active(p)){dc.close();return}
   p.dc=dc;dc.binaryType='arraybuffer';
   dc.onclose=dc.onerror=()=>drop(p);
   dc.onopen=()=>ready(p);
   dc.onmessage=({data})=>{
    if(!active(p)||!p.ready)return;
    const msg=typeof data==='string'?data:new Uint8Array(data);
    if(size(msg)<=65536)hooks.receive?.(id,msg)
   };
   if(dc.readyState==='open')ready(p)
  }
  if(key<id)bind(pc.createDataChannel('peak',{ordered:true}));
  else pc.ondatachannel=e=>bind(e.channel);
  return p
 }
 async function signal([id,to,type,sid,data]){
  if(!valid(id)||to&&to!==key)return;
  let p=peers.get(id);
  if(p&&!p.pc)return;
  try{
   if(type==='hello'){
    if(p||peers.size>=config.maxPeers)return;
    if(key>id){if(!to)say('hello',id);return}
    p=make(id,hex(random(6)));
    await p.pc.setLocalDescription(await p.pc.createOffer());
    if(active(p))say('offer',id,p.sid,p.pc.localDescription.sdp)
   }else if(type==='offer'&&key>id&&valid(sid)&&typeof data==='string'){
    if(p?.sid===sid)return;
    if(p)drop(p);
    if(closed||peers.size>=config.maxPeers)return;
    p=make(id,sid);
    await p.pc.setRemoteDescription({type,sdp:data});
    await p.pc.setLocalDescription(await p.pc.createAnswer());
    if(active(p))say('answer',id,sid,p.pc.localDescription.sdp)
   }else if(p&&p.sid===sid&&!p.ready){
    if(type==='answer'&&key<id&&!p.pc.remoteDescription)
     await p.pc.setRemoteDescription({type,sdp:data});
    else if(type==='ice'&&data?.candidate)
     await p.pc.addIceCandidate(data).catch(()=>{})
   }
  }catch{
   if(p&&active(p))drop(p);
   if(!closed)error('WebRTC connection failed. Check ICE server settings.')
  }
 }

 // Minimal MQTT 3.1.1 over WebSocket. Clean session, exact topic, QoS 0,
 // non-retained publications. A WS message may hold part of a packet or many.
 function join(...parts){
  const a=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));
  let pos=0;for(const b of parts){a.set(b,pos);pos+=b.length}
  return a
 }
 function field(s){const b=bytes(s);return join([b.length>>8,b.length&255],b)}
 function packet(type,...parts){
  const data=join(...parts),header=[type];let n=data.length;
  do{const x=n%128;n=Math.floor(n/128);header.push(n?x+128:x)}while(n);
  return join(header,data)
 }
 let publish;
 function say(type,to,sid,data){publish?.(JSON.stringify([key,to,type,sid,data,Date.now()]))}
 function connect(){
  if(closed)return;
  let ws;
  try{
   if(!/^wss:\/\//i.test(config.broker))throw Error();
   ws=socket=new WebSocket(config.broker,'mqtt')
  }catch{error('A secure WebSocket signalling broker is required.');return}
  ws.binaryType='arraybuffer';
  let buffer=new Uint8Array(),out=Promise.resolve(),incoming=Promise.resolve();
  let count=0,last=Date.now(),subscribed=false;
  const live=()=>!closed&&socket===ws&&ws.readyState===1;
  async function decode(msg){
   if(!live()||msg.length<29)return;
   const iv=msg.subarray(0,12),token=hex(iv);
   if(seen.has(token))return;
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},secret,msg.subarray(12));
   const m=JSON.parse(dec.decode(plain));
   if(!live()||!Array.isArray(m)||!Number.isFinite(m[5])||Math.abs(Date.now()-m[5])>180000)return;
   seen.add(token);if(seen.size>512)seen.delete(seen.values().next().value);
   await signal(m)
  }
  function handle(type,b){
   last=Date.now();
   if(type===32){
    if(b.length!==2||b[1])return ws.close();
    ws.send(packet(130,[0,1],field(topic),[0]))
   }else if(type===144){
    if(b.length!==3||b[0]||b[1]!==1||b[2])return ws.close();
    subscribed=true;errors=0;
    publish=s=>{
     out=out.then(async()=>{
      if(!live())return;
      const iv=random(12),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},secret,bytes(s));
      if(live())ws.send(packet(48,field(topic),iv,new Uint8Array(cipher)))
     }).catch(()=>{if(live())ws.close()})
    };
    say('hello');notice('Discovery connected')
   }else if(type===48&&subscribed&&count<96){
    const n=b[0]*256+b[1]+2;
    if(n>b.length||dec.decode(b.subarray(2,n))!==topic)return;
    count++;incoming=incoming.then(()=>decode(b.subarray(n))).catch(()=>{}).finally(()=>count--)
   }
  }
  ws.onmessage=e=>{
   if(!live())return;
   if(!(e.data instanceof ArrayBuffer)||e.data.byteLength+buffer.length>262144)return ws.close();
   buffer=join(buffer,new Uint8Array(e.data));
   while(buffer.length>1){
    let i=1,n=0,scale=1,x;
    do{
     if(i>4)return ws.close();
     if(i===buffer.length)return;
     x=buffer[i++];n+=(x&127)*scale;scale*=128
    }while(x&128);
    if(n>65536)return ws.close();
    if(i+n>buffer.length)return;
    handle(buffer[0],buffer.slice(i,i+n));buffer=buffer.subarray(i+n);
    if(!live())return
   }
  };
  ws.onopen=()=>{if(live())ws.send(packet(16,field('MQTT'),[4,2,0,40],field('peak'+key)))};
  const ping=setInterval(()=>{
   if(Date.now()-last>(subscribed?42000:15000))return ws.close();
   if(live()&&subscribed){ws.send(packet(192));say('hello')}
  },12000);
  ws.onclose=()=>{
   clearInterval(ping);
   if(socket!==ws||closed)return;
   publish=null;
   notice('Discovery offline · retrying. Same-browser play available.');
   retry=setTimeout(connect,Math.min(30000,1000*2**Math.min(errors++,5))+500*Math.random())
  }
 }
 async function start(){
  const code=String(room??'').trim().normalize('NFC');
  if(!code||!crypto.subtle)return error('Use a named room on HTTPS or localhost.');
  // Domain-separated discovery identifier and AES key from disjoint bytes.
  const km=await crypto.subtle.importKey('raw',bytes(code),'PBKDF2',false,['deriveBits']);
  const a=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',
   salt:bytes('pikes-peak:mesh:08:v1'),iterations:180000},km,384));
  topic='peak08/'+hex(a.subarray(32));
  secret=await crypto.subtle.importKey('raw',a.subarray(0,32),'AES-GCM',false,['encrypt','decrypt']);
  if(closed)return;
  if(typeof BroadcastChannel==='function'&&config.local!==false){
   try{
    local=new BroadcastChannel(topic);local.onmessage=tab;shout('hello');
    heartbeat=setInterval(()=>{
     shout('hello');
     for(const p of peers.values())if(!p.pc&&Date.now()-p.last>24000)drop(p)
    },3000)
   }catch{}
  }
  if(config.broker&&typeof RTCPeerConnection==='function')connect();
  else if(local)notice('Same-browser play only');
  else error('No supported peer transport available.')
 }
 function close(){
  if(closed)return;
  closed=true;clearTimeout(retry);clearInterval(heartbeat);
  shout('bye');local?.close();socket?.close();publish=null;
  for(const p of peers.values())drop(p)
 }
 Promise.resolve().then(start).catch(()=>error('Cannot start discovery. Use HTTPS or localhost.'));
 return {key,send,close}
}
