// Protocol transport for a local two-window test. The authority is in its own
// worker to keep it independent of the rendering rate and focused tab.
function peakLocal(code,host,receive,fail){
 const name='pikes08-'+code,channel=new BroadcastChannel(name);
 const key=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
 let worker;
 if(host){
  const src=document.querySelector('script').textContent;
  const logic=src.slice(src.indexOf('// PEAK WORLD BEGIN'),src.indexOf('// PEAK WORLD END'))+
   '\n'+src.slice(src.indexOf('function pineRecipes(){'),src.indexOf('// Build the needle field'));
  const runner=function(channelName){
   const link=new BroadcastChannel(channelName),inbox=[];link.onmessage=e=>inbox.push(e.data);
   const room=peakRoom((to,data)=>link.postMessage({to,data}));
   link.onmessage=e=>{const {from,msg}=e.data;if(from&&msg)room.accept(from,msg)};
   for(const data of inbox)link.onmessage({data});
   peakClock(room)
  };
  const url=URL.createObjectURL(new Blob([logic,'\n(',runner.toString(),')(',JSON.stringify(name),')'],{type:'text/javascript'}));
  worker=new Worker(url);URL.revokeObjectURL(url);
  worker.onerror=()=>fail('Room worker stopped. Use the race server or try a tab on localhost.')
 }
 let retry;
 channel.onmessage=e=>{
  const {to,data}=e.data;
  if(to===key||to==='*'&&retry===null){
   if(to===key&&typeof data==='string'){clearInterval(retry);retry=null}
   receive(data)
  }
 };
 return {send(msg){
   const post=()=>channel.postMessage({from:key,msg});post();
   if(msg.t==='join')retry=setInterval(post,500)
  },close(){clearInterval(retry);channel.close();worker?.terminate()}}
}
