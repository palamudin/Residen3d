'use strict';
// No external network. Set BROWSER=1 for real Chromium ICE + DTLS/SCTP,
// otherwise run the same scenarios against simulated async peer connections.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const js=[path.join(__dirname,'peerlink.js'),path.join(__dirname,'../Source/mp/peerlink.js')].find(fs.existsSync);
const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<title>Peer test</title>')});
const sockets=new Map(),errors=[],published=[];
let connects=0;
function broker(ws){
 connects++;
 ws.onClose(()=>sockets.delete(ws));
 ws.onMessage(packet=>{
  try{
   const data=Buffer.from(packet);
   let n=0,factor=1,i=1;
   do{n+=(data[i]&127)*factor;factor*=128}while(data[i++]&128);
   assert.equal(n,data.length-i);
   const reply=(...a)=>ws.send(Buffer.from(a));
   const field=off=>data.subarray(off+2,off+2+data.readUInt16BE(off)).toString();
   switch(data[0]){
    case 16:
     assert.equal(field(i),'MQTT');assert.equal(data[i+6],4);assert.equal(data[i+7],2);
     // Deliberately fragment a packet.
     reply(32);reply(2,0,0);break;
    case 130:{
     const topic=field(i+2);
     assert.match(topic,/^peak08\/[a-f0-9]{32}$/);
     assert.equal(data[i+1],1);assert.equal(data.at(-1),0);
     sockets.set(ws,topic);
     // Multiple MQTT packets per WebSocket message.
     reply(144,3,0,1,0,208,0);break;
    }
    case 48:{
     const topic=field(i);
     assert.equal(topic,sockets.get(ws));
     published.push(data);
     for(const [peer,name] of sockets)if(name===topic){
      const damaged=Buffer.from(data);damaged[damaged.length-1]^=1;
      // A corrupted envelope followed by the valid envelope and a duplicate.
      peer.send(Buffer.concat([damaged,data,data]))
     }
     break
    }
    case 192:reply(208,0);break;
    default:throw Error('Unexpected packet '+data[0])
   }
  }catch(e){errors.push(e)}
 })
}
// Browser-like API for Node. Pairs require reciprocal SDP, ICE and
// matching channel order. The real transport encrypts and parses all signals.
function simulated(){
 const vm=require('node:vm'),pcById=new Map();let sequence=0,route;
 class Socket {
  constructor(url,protocol){
   assert.equal(protocol,'mqtt');assert.equal(url,'wss://mock.invalid/mqtt');
   this.readyState=0;
   route({send:b=>setImmediate(()=>this.onmessage?.({data:Uint8Array.from(b).buffer})),
    onMessage:f=>this.input=f,onClose:f=>this.hangup=f,close:()=>this.close()});
   setImmediate(()=>{if(!this.readyState){this.readyState=1;this.onopen()}})
  }
  send(data){setImmediate(()=>{if(this.readyState===1)this.input(Buffer.from(data))})}
  close(){if(this.readyState===3)return;this.readyState=3;this.hangup();setImmediate(()=>this.onclose?.())}
 }
 class DC {
  readyState='connecting';bufferedAmount=0;
  send(data){
   assert.equal(this.readyState,'open');
   const raw=typeof data==='string'?data:Uint8Array.from(data).buffer;
   const len=raw.byteLength||raw.length;
   this.bufferedAmount+=len;
   setImmediate(()=>{this.bufferedAmount-=len;this.other.onmessage?.({data:raw})})
  }
  close(){
   for(const dc of [this,this.other])if(dc&&dc.readyState!=='closed'){
    dc.readyState='closed';setImmediate(()=>dc.onclose?.())
   }
  }
 }
 class PC {
  constructor(opts){
   assert.equal(opts.iceServers.length,0);
   this.id='mock-sdp-'+sequence++;pcById.set(this.id,this)
  }
  createDataChannel(label,opts){assert.ok(opts.ordered);return this.dc=new DC()}
  async createOffer(){return {type:'offer',sdp:this.id}}
  async createAnswer(){assert.ok(this.other);return {type:'answer',sdp:this.id}}
  async setLocalDescription(description){
   this.localDescription=description;
   setImmediate(()=>this.onicecandidate({candidate:{toJSON:()=>({candidate:this.id})}}))
  }
  async setRemoteDescription(d){this.remoteDescription=d;this.other=pcById.get(d.sdp);assert.ok(this.other)}
  async addIceCandidate(d){
   assert.equal(this.other.id,d.candidate);this.gotIce=true;
   if(!this.other.gotIce)return;
   const a=this.dc?this:this.other,b=a.other;
   b.dc=new DC();a.dc.other=b.dc;b.dc.other=a.dc;
   b.ondatachannel({channel:b.dc});
   for(const pc of [a,b]){
    pc.connectionState='connected';pc.onconnectionstatechange();
    pc.dc.readyState='open';pc.dc.onopen()
   }
  }
  close(){this.dc?.close();pcById.delete(this.id)}
 }
 const pages=[];
 const ctx={routeWebSocket:(re,fn)=>{route=fn},newPage:()=>{
  const g=vm.createContext({TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,crypto,
    WebSocket:Socket,BroadcastChannel,RTCPeerConnection:PC,setTimeout,clearTimeout,setInterval,clearInterval});
  g.window=g;pages.push(g);
  const evaluate=(fn,arg)=>{g.arg=arg;return structuredClone(vm.runInContext('('+fn+')(arg)',g))};
  return {on(){},goto(){},evaluate,addScriptTag:({path})=>vm.runInContext(fs.readFileSync(path,'utf8'),g),
    async waitForFunction(fn,arg,opt){
     const deadline=Date.now()+opt.timeout;
     while(!evaluate(fn,arg)){
      if(Date.now()>deadline)throw Error('Timed out '+fn);
      await new Promise(r=>setTimeout(r,12))
     }
    }}
 }};
 return {newContext:()=>ctx,close:()=>pages.forEach(g=>g.link?.close())}
}
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const real=process.env.BROWSER==='1';
 console.log(real?'Real Chromium, mock WSS broker':'Simulated RTC, mock WSS broker, real Web Crypto and BroadcastChannel');
 const browser=real?await require('playwright').chromium.launch({executablePath:process.env.CHROME,headless:true}):simulated();
 try{
  const ctx=await browser.newContext();
  await ctx.routeWebSocket(/.*/,broker);
  const newPage=async()=>{
   const p=await ctx.newPage();
   p.on('pageerror',e=>errors.push(e));
   await p.goto('http://127.0.0.1:'+server.address().port);
   await p.addScriptTag({path:js});return p
  };
  const enter=(p,remote=true,room='secret test room')=>p.evaluate(({remote,room})=>{
   Object.assign(window,{peers:[],gone:[],rx:[],statusLog:[],fails:[]});
   window.link=peakLink(room,{
    config:remote?{iceServers:[],local:false,broker:'wss://mock.invalid/mqtt'}:{broker:false},
    up:id=>{peers.push(id);link.send(id,'greeting')},
    down:id=>{gone.push(id);peers.splice(peers.indexOf(id),1)},
    receive:(id,msg)=>rx.push([id,msg instanceof Uint8Array?[...msg]:msg]),
    status:s=>statusLog.push(s),error:s=>fails.push(s)
   });
   return link.key
  },{remote,room});
  const wait=(p,f,arg)=>p.waitForFunction(f,arg,{timeout:8500}).catch(async e=>{
   console.warn(await p.evaluate(()=>({peers,gone,statusLog,fails,rx:rx.slice(0,5)})),errors);throw e
  });
  const [a,b,c,d]=await Promise.all([newPage(),newPage(),newPage(),newPage()]);
  assert.equal(connects,0);
  const [x,y]=await Promise.all([enter(a,false),enter(b,false)]);
  assert.match(x,/^[a-f0-9]{12}$/);assert.notEqual(x,y);
  for(const p of [a,b])await wait(p,()=>peers.length===1&&rx.length===1);
  assert.deepEqual(await a.evaluate(id=>[...Array(5)].map(()=>link.send(id,new Uint8Array(64000))),y),[true,true,true,true,false]);
  await wait(b,()=>rx.length===5);
  await a.evaluate(()=>link.close());
  await wait(b,id=>gone[0]===id,x);
  assert.equal(await a.evaluate(id=>link.send(id,'after close'),y),false);
  await b.evaluate(()=>link.close());
  assert.equal(connects,0);
  console.log('Local offline channel, queue bounds, ordered welcome and leave OK');
  const [ka,kb]=await Promise.all([enter(a),enter(b)]);
  await wait(a,()=>peers.length===1&&rx.length===1);
  const [kc]=await Promise.all([enter(c),enter(d,true,'other private room')]);
  for(const p of [a,b,c])await wait(p,()=>peers.length===2&&rx.length===2);
  await wait(d,()=>statusLog.length>0);
  assert.deepEqual(await d.evaluate(()=>peers),[]);
  assert.equal(sockets.size,4);
  const exchange=async()=>{
   const ok=await a.evaluate(id=>{
    rx=[];
    return link.send(id,'first')&&link.send(id,new Uint8Array([6,8,10]).subarray(1))&&link.send(id,'last')
   },kc);
   assert.ok(ok);
   await wait(c,()=>rx.at(-1)?.[1]==='last');
   assert.deepEqual(await c.evaluate(()=>rx.splice(-3)),[[ka,'first'],[ka,[8,10]],[ka,'last']])
  };
  await exchange();
  assert.ok(published.length>5);
  for(const packet of published)for(const clear of ['secret test room','other private room','a=ice','candidate:','greeting','first','last',ka,kb,kc])
   assert.equal(packet.includes(clear),false);
  console.log('Three-way mesh, wrong-room isolation, signal corruption and duplication OK');
  await b.evaluate(()=>link.close());
  for(const p of [a,c])await wait(p,id=>gone.includes(id)&&peers.length===1,kb);
  const old=connects;
  await Promise.all([...sockets.keys()].map(ws=>ws.close()));
  sockets.clear();
  await exchange();
  await wait(a,()=>statusLog.filter(s=>s==='Discovery connected').length===2);
  assert.ok(connects>old);
  const newId=await enter(b);assert.notEqual(newId,kb);
  for(const p of [a,c])await wait(p,id=>peers.includes(id)&&peers.length===2,newId);
  for(const p of [a,b,c,d]){
   assert.deepEqual(await p.evaluate(()=>fails),[]);
   await p.evaluate(()=>link.close())
  }
  assert.deepEqual(errors,[]);
  console.log('Leave, uninterrupted data channel through discovery loss, broker reconnect and late rejoin OK')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
