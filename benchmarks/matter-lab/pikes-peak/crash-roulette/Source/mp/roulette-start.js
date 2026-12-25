// An explicit race request takes priority over a bookmarked demo URL.
// The public build opens Home. The direct edition opens the race panel,
// even when an intermediary drops every query parameter.
const rrLanding='home';
function rrRoute(params,hash,landing){
 const fragment=new URLSearchParams((hash||'').replace(/^#\??/,''));
 const room=fragment.get('room')||params.get('room')||'';
 const requested=fragment.get('roulette')??params.get('roulette');
 if(requested!=null){
  const mode=requested.trim().toLowerCase();
  // Show the public discovery notice before joining any supplied room.
  return {page:!room&&['race','watch'].includes(mode)?mode:'roulette',room}
 }
 const direct=['bench','inspect','promo','demo','free','drone','downhill','s','dir','gravel','tarmac','weather','cam'];
 if(room)return {page:'peer',room};
 if(params.has('menu')&&!params.has('bench')&&!params.has('inspect'))return {page:'home'};
 return {page:direct.some(k=>params.has(k))?'stage':landing}
}
const rrLaunch=rrRoute(params,location.hash,rrLanding);
const rrRequested=['race','watch','roulette'].includes(rrLaunch.page);
if(rrRequested){
 for(const flag of ['demo','bench','drone','inspect','promo','free','menu'])params.delete(flag);
}
