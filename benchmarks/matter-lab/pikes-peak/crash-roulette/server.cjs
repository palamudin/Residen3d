'use strict';
// Pikes Peak · Residen3d. Trusted local HTML only. No package installation is needed.
// node server.cjs [--lan]     PORT=8787, optional TLS_KEY + TLS_CERT
// PUBLIC_ORIGIN is a comma-separated list of exact browser origins permitted
// in addition to the local server. Use it for a proxy or separate web host.
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const {networkInterfaces}=require('node:os');
const {gzipSync}=require('node:zlib');

if(!isMainThread){
  // Only the bundled server code is evaluated. Socket messages stay data.
  const send=(key,data)=>parentPort.postMessage({key,data});
  const connect=room=>parentPort.on('message',({key,input})=>{
    if(input===null){room.drop(key);return}
    try{room.accept(key,input)}
    catch(error){
      console.error('Rejected room input',error.message);
      send(key,JSON.stringify({t:'error',why:'Invalid driving message.'}))
    }
  });
  new Function('send','connect',workerData+
    '\nconst room=peakRoom(send); connect(room);peakClock(room);')(send,connect);
  return
}
const {PORT='8787',PUBLIC_ORIGIN='',TLS_KEY,TLS_CERT}=process.env;
if(!/^\d{1,5}$/.test(PORT)||+PORT>65535)throw Error('PORT must be between 0 and 65535');
if(!!TLS_KEY!==!!TLS_CERT)throw Error('Set both TLS_KEY and TLS_CERT');
const lan=process.argv.includes('--lan'),scheme=TLS_KEY?'https':'http';
const origins=new Set(PUBLIC_ORIGIN.split(',').map(v=>v.trim()).filter(Boolean).map(v=>{
  const u=new URL(v);
  if(!['https:','http:'].includes(u.protocol)||u.pathname!=='/'||u.username||u.password||u.search||u.hash)
    throw Error('Use full HTTP or HTTPS origins without paths in PUBLIC_ORIGIN');
  return u.origin
}));
const release=require('../sport07-payload/decoder.cjs');
const file='Pikes-Peak-Residen3d.html',html=release.pp.toString('utf8');
const js=html.split('<script>')[1]?.split('</script>')[0]||'';
function extract(start,end){
  const i=js.indexOf(start),j=js.indexOf(end);
  if(i<0||j<i)throw Error('Missing or mismatched 08 code around '+start);
  return js.slice(i,j)
}
const source=extract('// PEAK WORLD BEGIN','// PEAK WORLD END')+'\n'+
  extract('function pineRecipes(){','// Build the needle field');
const direct='Pikes-Peak-Residen3d-R15.html';
function page(raw){
  return {raw,gzip:gzipSync(raw,{level:3}),tag:'W/"'+createHash('sha256').update(raw).digest('hex')+'"'}
}
const main=page(release.pp),currentRoulette=page(release.cr),entry=path.join(__dirname,direct);
const roulette=fs.existsSync(entry)?page(fs.readFileSync(entry)):null;
const options={headersTimeout:10000,requestTimeout:15000,maxHeaderSize:16384,keepAliveTimeout:5000};
if(TLS_KEY)Object.assign(options,{key:fs.readFileSync(TLS_KEY),cert:fs.readFileSync(TLS_CERT)});
const server=require('node:'+scheme).createServer(options,(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const uri=req.url.split('?')[0];
  const target=uri==='/'||uri==='/'+file?main:uri==='/Crash-Roulette.html'?currentRoulette:uri==='/'+direct?roulette:null;
  if(!target)return res.writeHead(404).end();
  const {raw,gzip,tag}=target;
  if(req.method!=='HEAD'&&req.method!=='GET')return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  const canGzip=(req.headers['accept-encoding']||'').split(',').some(s=>s.trim().toLowerCase()==='gzip');
  const body=canGzip?gzip:raw;
  res.setHeader('ETag',tag);
  res.setHeader('Cache-Control','no-cache');
  res.setHeader('Vary','Accept-Encoding');
  if(req.headers['if-none-match']===tag)return res.writeHead(304).end();
  if(canGzip)res.setHeader('Content-Encoding','gzip');
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':body.length});
  res.end(req.method==='HEAD'?undefined:body)
});
server.maxConnections=96;
server.setTimeout(20000);
const peers=new Map(),rooms=new Map(),MAX_ROOMS=2,MAX_PLAYERS=8;
const MAX_TEXT=4096,MAX_PENDING=8*1024*1024,liveHosts=new Set(['localhost','127.0.0.1','[::1]']);
if(lan)for(const list of Object.values(networkInterfaces()))for(const ip of list)
  if(ip.family==='IPv4'&&!ip.internal)liveHosts.add(ip.address);
const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function frame(op,body=Buffer.alloc(0)){
  if(!Buffer.isBuffer(body))body=Buffer.from(body);
  const n=body.length,h=n<126?2:n<65536?4:10,out=Buffer.allocUnsafe(n+h);
  out[0]=128|op;
  out[1]=n<126?n:n<65536?126:127;
  if(h===4)out.writeUInt16BE(n,2);
  if(h===10)out.writeBigUInt64BE(BigInt(n),2);
  body.copy(out,h);
  return out
}
function send(p,bytes){
  if(p.closed)return;
  // Reliable ordered traffic includes changed road pages. A slow consumer
  // reconnects for a new baseline rather than silently missing some pages.
  if(p.socket.writableLength+bytes.length>MAX_PENDING){
    close(p,1013);p.socket.destroy();return
  }
  p.socket.write(bytes)
}
function stopRoom(room){
  if(rooms.get(room.code)!==room)return;
  rooms.delete(room.code);
  room.worker.terminate().catch(()=>{})
}
function close(p,code=1000,reply=null){
  if(p.closed)return;
  p.closed=true;peers.delete(p.key);
  const r=p.room;p.room=null;
  if(r&&r.people.delete(p.key)){
    if(!r.people.size)stopRoom(r);
    else if(rooms.get(r.code)===r)r.worker.postMessage({key:p.key,input:null})
  }
  if(!p.socket.destroyed){
    if(!reply){reply=Buffer.alloc(2);reply.writeUInt16BE(code)}
    p.socket.end(frame(8,reply));
    setTimeout(()=>p.socket.destroy(),1500).unref()
  }
}
function reject(p,why,code=1008){
  send(p,frame(1,JSON.stringify({t:'error',why})));close(p,code)
}
const launches=[];
function createRoom(code){
  const now=performance.now();
  while(launches.length&&launches[0]<now-15000)launches.shift();
  if(rooms.size>=MAX_ROOMS||launches.length>=10)return;
  launches.push(now);
  const worker=new Worker(__filename,{workerData:source,resourceLimits:{maxOldGenerationSizeMb:512}});
  const room={code,worker,people:new Map()};
  rooms.set(code,room);
  const stop=error=>{
    if(rooms.get(code)!==room)return;
    console.error('Race worker stopped',error);
    stopRoom(room);
    for(const p of room.people.values())reject(p,'Room closed. Create a new room.',1011)
  };
  worker.on('error',stop);
  worker.on('exit',n=>stop('exit '+n));
  worker.on('message',({key,data})=>{
    if(rooms.get(code)!==room)return;
    const text=typeof data==='string';
    if(!text&&!(data instanceof Uint8Array))return stop('Unknown transport format');
    const wire=frame(text?1:2,data);
    if(key==='*'){
      for(const p of room.people.values())if(p.welcomed)send(p,wire)
    }else{
      const p=room.people.get(key);
      if(!p)return;
      if(text&&data.startsWith('{"t":"welcome"'))p.welcomed=true;
      send(p,wire);
      if(text&&data.startsWith('{"t":"error"'))close(p,1008)
    }
  });
  return room
}
function accept(p,data){
  let m;
  try{m=JSON.parse(decode.decode(data))}catch{return close(p,1007)}
  if(!m||typeof m.t!=='string'||m.t.length>16)return close(p,1008);
  const now=performance.now();
  p.budget=Math.min(200,p.budget+(now-p.last)*.18)-1;
  if(p.budget<0)return reject(p,'Too many driving messages.');
  p.last=now;
  if(m.t==='leave')return close(p);
  if(!p.room){
    if(m.t!=='join'||m.v!==8)return reject(p,'Join with the Pikes Peak · Residen3d client.');
    if(typeof m.code!=='string'||!/^[A-Z0-9]{8}$/.test(m.code))return reject(p,'Use the eight-character room code.');
    if(typeof m.create!=='boolean')return reject(p,'Choose Create or Join.');
    let r=rooms.get(m.code);
    if(m.create){
      if(r)return reject(p,'Room code in use. Create again.');
      try{r=createRoom(m.code)}catch(e){console.error(e.message)}
      if(!r)return reject(p,'Server busy. Try again shortly.',1013)
    }
    if(!r)return reject(p,'Room not found. Check its code and server.');
    if(r.people.size>=MAX_PLAYERS)return reject(p,'This room has eight drivers.');
    r.people.set(p.key,p);p.room=r
  }else if(m.t==='join')return reject(p,'Leave your current room first.');
  try{p.room.worker.postMessage({key:p.key,input:m})}catch{close(p,1008)}
}
function receive(p,chunk){
  let data=p.pending.length?Buffer.concat([p.pending,chunk]):chunk,pos=0;
  while(!p.closed&&pos+2<=data.length){
    const a=data[pos],b=data[pos+1],op=a&15,fin=!!(a&128),ctrl=op>=8;
    if(a&112||!(b&128)||![0,1,2,8,9,10].includes(op))return close(p,1002);
    let size=b&127,i=pos+2;
    if(ctrl&&(!fin||size>125))return close(p,1002);
    if(size===126){
      if(i+2>data.length)break;
      size=data.readUInt16BE(i);i+=2;
      if(size<126)return close(p,1002)
    }else if(size===127){
      if(i+8>data.length)break;
      const big=data.readBigUInt64BE(i);
      return close(p,big<65536n||big>0x7fffffffffffffffn?1002:1009)
    }
    if(op===2)return close(p,1003);
    if(!ctrl){
      if((op===0)!==!!p.fragments.length)return close(p,1002);
      if(p.bytes+size>MAX_TEXT||p.fragments.length>=16)return close(p,1009)
    }
    if(i+4+size>data.length)break;
    const now=performance.now();
    p.frames=Math.min(300,p.frames+(now-p.frameAt)*.25)-1;p.frameAt=now;
    if(p.frames<0)return close(p,1008);
    const body=data.subarray(i+4,i+4+size);pos=i+4+size;
    for(let j=0;j<size;j++)body[j]^=data[i+(j&3)];
    if(op===8){
      if(size===1)return close(p,1002);
      if(size){
        const n=body.readUInt16BE();
        if(n<1000||n>4999||[1004,1005,1006].includes(n)||(n>1014&&n<3000))return close(p,1002);
        try{decode.decode(body.subarray(2))}catch{return close(p,1007)}
      }
      return close(p,1000,body)
    }
    if(op===9)send(p,frame(10,body));
    else if(op===10){if(p.ping&&p.ping.equals(body))p.ping=null}
    else if(!fin){p.fragments.push(Buffer.from(body));p.bytes+=size}
    else if(p.fragments.length){
      p.fragments.push(body);
      const msg=Buffer.concat(p.fragments);
      p.fragments=[];p.bytes=0;
      accept(p,msg)
    }else accept(p,body)
  }
  p.pending=pos<data.length?Buffer.from(data.subarray(pos)):Buffer.alloc(0)
}
function allowedOrigin(req){
  const value=req.headers.origin;
  if(value===undefined)return true; // native clients
  if(origins.has(value))return true;
  try{
    const local=new URL(scheme+'://'+req.headers.host);
    return value===local.origin&&liveHosts.has(local.hostname)
  }catch{return false}
}
server.on('upgrade',(req,socket,head)=>{
  const deny=(code,msg)=>socket.end('HTTP/1.1 '+code+' '+msg+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  socket.on('error',()=>socket.destroy());
  if(req.url!=='/race')return deny(404,'Not Found');
  if(!allowedOrigin(req))return deny(403,'Forbidden');
  if(peers.size>=32)return deny(503,'Busy');
  const h=req.headers,k=h['sec-websocket-key'];
  if(req.method!=='GET'||req.httpVersion!=='1.1'||h.upgrade?.toLowerCase()!=='websocket'||
     !h.connection?.toLowerCase().split(',').some(x=>x.trim()==='upgrade')||
     h['sec-websocket-version']!=='13'||!k||!/^[a-zA-Z0-9+/]{22}==$/.test(k)||
     Buffer.from(k,'base64').toString('base64')!==k)return deny(400,'Bad Request');
  const token=createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+token+'\r\n\r\n');
  socket.setTimeout(0);socket.setNoDelay(true);socket.setKeepAlive(true,15000);
  const now=performance.now();
  const p={socket,key:randomBytes(12).toString('hex'),room:null,last:now,budget:200,frames:300,frameAt:now,
    fragments:[],bytes:0,pending:Buffer.alloc(0),ping:null,pingAt:now,closed:false};
  peers.set(p.key,p);
  socket.on('data',chunk=>receive(p,chunk));
  socket.on('end',()=>close(p));socket.on('close',()=>close(p));
  if(head.length)receive(p,head)
});
setInterval(()=>{
  const now=performance.now();
  for(const p of peers.values()){
    if(now-p.last>(p.room?9000:6000))reject(p,'Connection timed out. Rejoin the room.',1001);
    else if(now-p.pingAt>=4000){
      if(p.ping&&now-p.pingAt>=12000)close(p,1001);
      else if(!p.ping){p.ping=randomBytes(6);p.pingAt=now;send(p,frame(9,p.ping))}
    }
  }
},500).unref();
function shutdown(){
  for(const p of peers.values())close(p,1001);
  server.close();server.closeAllConnections()
}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
server.listen(+PORT,lan?'0.0.0.0':'127.0.0.1',()=>{
  const port=server.address().port;
  console.log('Pikes Peak · Residen3d · '+scheme+'://127.0.0.1:'+port+'/');
  if(roulette)console.log('Crash Roulette · '+scheme+'://127.0.0.1:'+port+'/'+direct);
  if(lan)for(const host of liveHosts)if(!['localhost','127.0.0.1','[::1]'].includes(host))
    console.log('LAN · '+scheme+'://'+host+':'+port+'/');
  if(lan&&!TLS_KEY)console.log('For WebGPU on other machines, use HTTPS with a trusted certificate or a secure proxy.');
})
