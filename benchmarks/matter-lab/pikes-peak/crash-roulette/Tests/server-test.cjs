// Offline integration test for the transport. The trusted full build and
// game-specific tests can be run independently of these protocol checks.
'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const http=require('node:http'),{once}=require('node:events'),crypto=require('node:crypto');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'peak-ws-'));
const html=`<script>// PEAK WORLD BEGIN
function peakRoom(send){
 const members=new Set();
 return {accept(k,m){
  if(m.t==='join'){
   if(m.name==='reject'){send(k,JSON.stringify({t:'error',why:'stage active'}));return}
   members.add(k);
   send(k,JSON.stringify({t:'welcome',count:members.size}));
   send(k,new Uint8Array([0,1,255,10]))
  }
  if(m.t==='hello')send('*',JSON.stringify({t:'echo',n:m.n}));
  if(m.t==='binary')send(k,new Uint8Array(65537).fill(123))
 },drop(k){if(members.delete(k))send('*',JSON.stringify({t:'roster',count:members.size}))}}
}
function peakClock(room){}
// PEAK WORLD END
function pineRecipes(){}
// Build the needle field
</script>`;
fs.copyFileSync(path.join(__dirname,'../server.cjs'),path.join(tmp,'server.cjs'));
fs.writeFileSync(path.join(tmp,'Pikes-Peak-Residen3d.html'),html);
const direct='Pikes-Peak-Residen3d-R15.html';
fs.writeFileSync(path.join(tmp,direct),html+'<!-- direct -->');
const child=spawn(process.execPath,['server.cjs'],{cwd:tmp,env:{...process.env,PORT:'0',PUBLIC_ORIGIN:'https://demo.example',TLS_CERT:'',TLS_KEY:''}});
child.stderr.pipe(process.stderr);
const timeout=setTimeout(()=>{child.kill();console.error('Transport test timed out');process.exitCode=1},15000);
const sockets=new Set();
async function test(){
 const base=String((await once(child.stdout,'data'))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 const url=base.replace('http','ws')+'/race';
 const req=await fetch(base+'/?bench');assert.equal(await req.text(),html);
 assert.equal((await fetch(base+'/Pikes-Peak-Residen3d.html',{method:'HEAD'})).status,200);
 const panel=await fetch(base+'/'+direct+'?v=15',{headers:{'If-None-Match':req.headers.get('etag')}});
 assert.equal(await panel.text(),html+'<!-- direct -->');
 assert.notEqual(panel.headers.get('etag'),req.headers.get('etag'));
 assert.equal((await fetch(base+'/server.cjs')).status,404);
 assert.equal((await fetch(base+'/',{headers:{'If-None-Match':req.headers.get('etag')}})).status,304);
 const upgrade=(origin)=>new Promise((resolve,reject)=>{
   const r=http.request(base+'/race',{headers:{'Sec-WebSocket-Key':crypto.randomBytes(16).toString('base64'),'Sec-WebSocket-Version':'13',Connection:'Upgrade',Upgrade:'websocket',Origin:origin}});
   r.on('upgrade',(res,socket)=>{socket.on('error',()=>{});sockets.add(socket);resolve({status:res.statusCode,socket})});
   r.on('response',res=>{res.resume();resolve({status:res.statusCode})});
   r.on('error',reject);r.end()
 });
 assert.equal((await upgrade('https://untrusted.invalid')).status,403);
 assert.equal((await upgrade('https://demo.example')).status,101);
 const {socket}=await upgrade(base);
 const part=(byte,s)=>{
   const data=Buffer.from(s);
   return Buffer.from([byte,128|data.length,1,2,3,4,...data.map((x,i)=>x^(1+i%4))])
 };
 let pieces=Buffer.alloc(0);
 socket.on('data',data=>{pieces=Buffer.concat([pieces,data])});
 const join={t:'join',v:8,create:true,code:'TEST1234',name:'Driver'};
 const good=JSON.stringify(join);
 socket.write(part(1,good.slice(0,17)).subarray(0,5));
 socket.write(Buffer.concat([part(1,good.slice(0,17)).subarray(5),part(137,'abc'),part(128,good.slice(17))]));
 while(!pieces.includes('welcome'))await once(socket,'data');
 assert(pieces.includes('abc'));
 socket.write(Buffer.from([129,2,123,125])); // bad unmasked client
 await once(socket,'end');
 assert.equal(pieces.readUInt16BE(pieces.length-2),1002);
 console.log('HTTP, restricted routes, Origin, fragmented text, interleaved ping, bad mask and close passed');
 async function open(m){
   const ws=new WebSocket(url);sockets.add(ws);ws.binaryType='arraybuffer';
   const queue=[],pending=[];
   ws.addEventListener('message',ev=>{
     const data=typeof ev.data==='string'?JSON.parse(ev.data):new Uint8Array(ev.data);
     pending.length?pending.shift()(data):queue.push(data);
   });
   ws.next=()=>queue.length?queue.shift():new Promise(r=>pending.push(r));
   ws.post=m=>ws.send(JSON.stringify(m));
   await once(ws,'open');ws.post(m);return ws
 }
 async function error(m,why){
   const c=await open(m);const data=await c.next();assert.equal(data.t,'error');assert.match(data.why,why)
 }
 await error({...join,code:'BAD!'},/eight/);
 await error({...join,create:false},/not found/);
 const a=await open(join);assert.deepEqual(await a.next(),{t:'welcome',count:1});assert.deepEqual([...await a.next()],[0,1,255,10]);
 await error(join,/in use/);
 const guest={...join,create:false};
 await error({...guest,name:'reject'},/stage active/);
 const b=await open(guest);assert.equal((await b.next()).count,2);await b.next();
 b.post({t:'hello',n:'abc'.repeat(64)});
 assert.deepEqual(await a.next(),await b.next());
 b.post({t:'binary'});const bytes=await b.next();assert.equal(bytes.length,65537);assert(bytes.every(n=>n===123));
 a.post({t:'leave'});assert.deepEqual(await b.next(),{t:'roster',count:1});
 const extra=await open({...join,code:'ROOM2222'});assert.equal((await extra.next()).count,1);await extra.next();
 await error({...join,code:'ROOM3333'},/busy/);
 for(let i=2;i<=8;i++){
   const p=await open(guest);assert.equal((await p.next()).count,i);await p.next()
 }
 await error(guest,/eight drivers/);
 const closed=once(extra,'close');extra.send('x'.repeat(4097));assert.equal((await closed)[0].code,1009);
 await error({...guest,code:'ROOM2222'},/not found/);
 console.log('Native WebSocket joins, broadcasts, large binary pages, rejected joins, leave, capacity and cleanup passed')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 clearTimeout(timeout);
 for(const s of sockets)if(s.destroy)s.destroy();else s.close();
 child.kill();child.on('exit',()=>fs.rmSync(tmp,{force:true,recursive:true}))
});
