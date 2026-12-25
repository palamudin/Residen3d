 const split=surfaceHandle(stage,'q',()=>composite()),quad=split.root;
 const mix=['mix0','mix1','mix2','mix3'].map($);
 const single=$('shotSurface'),zones=['z0','z1','z2','z3'].map($),duo=['leftWX','rightWX'].map($);
 function populate(select,g){
  conditions.forEach((name,m)=>{
   select.add(new Option((select===single||mix.includes(select)?studioBase(g)+' · ':'')+name,String(2*m+Number(g))))
  })
 }
 for(const el of [single,...mix]){populate(el,true);populate(el,false)}
 const weather=a=>a.map(el=>Number(el.value)>>1);
 for(const list of [zones,duo])list.forEach((el,i)=>populate(el,!(i&1)));
 for(const el of [single,...zones,...duo,...mix])el.addEventListener('change',()=>update());
 function surfaceUI(){
  const mode=compare.value;
  $('studioSingle').hidden=mode==='four'||mode==='road'||mode==='mix';
  $('studioPair').hidden=mode!=='road';
  $('studioGrid').hidden=mode!=='four';
  $('studioMix').hidden=mode!=='mix';
  if(mode==='four'||mode==='mix')split.labels(mode==='four'?zones:mix)
 }
 function defaults(){
  single.value='-1';
  duo[0].value='1';duo[1].value='0';
  zones.forEach((s,i)=>s.value=String(2*fourDefault[i]+1-(i&1)));
  mix.forEach((s,i)=>s.value=String([9,10,1,2][i]));
  compare.value=live.promo?'four':'live';
  split.set(...(live.point||[.5,.5]));surfaceUI()
 }
