// IndexedDB holds only touched road pages. Keep a synchronous tail for a
// refresh between autosave transactions. Portable records use the same bytes.
function packRuts(bytes){
 const words=[];
 for(let i=0;i<bytes.length;){
  if(bytes[i]===128){i++;continue}
  const start=i;
  do{i++}while(i<bytes.length&&i-start<255&&bytes[i]!==128);
  words.push(start&255,start>>>8,i-start);
  for(let k=start;k<i;k++)words.push(bytes[k])
 }
 return Uint8Array.from(words)
}
function unpackRuts(record,dest){
 for(let i=0;i<record.length;){
  const start=record[i++]|(record[i++]<<8),count=record[i++];
  if(!count||start+count>dest.length||i+count>record.length)throw Error('Invalid road page');
  for(let k=start;k<start+count;k++){
   const v=record[i++],old=dest[k];
   dest[k]=(old>128||v>128)?Math.max(old,v):Math.min(old,v)
  }
 }
}
// Grid 02 stored 256 columns × 256 rows per page. Split each page into
// four 512 × 128 strips, preserving every original centre exactly. Include
// the row on either side of a page boundary for continuous interpolation.
function refineRoad02(records){
 const old=new Map(),out=[],keys=new Set();
 for(const [k,bytes] of records){
  if(!Number.isInteger(k)||k<0||k>=512)throw Error('Invalid old road page');
  if(!old.has(k))old.set(k,new Uint8Array(pageSize).fill(128));
  unpackRuts(bytes,old.get(k));
  for(let p=Math.max(0,4*k-1);p<4*k+4;p++)keys.add(p)
 }
 const blank=new Uint8Array(pageSize).fill(128),dest=new Uint8Array(pageSize);
 for(const p of keys){
  const k=p>>2,src=old.get(k)||blank,next=old.get(k+1)||blank;
  dest.fill(128);
  const base=(p&3)*64;
  for(let y=0;y<64;y++){
   const row=(base+y)*256,adj=(row+256)&65535,below=adj?src:next;
   for(let x=0;x<256;x++){
    const r=Math.min(255,x+1);
    const a=src[row+x],b=src[row+r],c=below[adj+x],d=below[adj+r];
    if(a===128&&b===128&&c===128&&d===128)continue;
    const i=y*1024+x*2;
    dest[i]=a;dest[i+1]=(a+b+1)>>1;
    dest[i+512]=(a+c+1)>>1;dest[i+513]=(a+b+c+d+2)>>2
   }
  }
  const v=packRuts(dest);if(v.length)out.push([p,v])
 }
 return out
}
function createMemory(state){
 const legacy='peak-218-gravel-02',tag='peak-218-gravel-03',tail=tag+'-pending',saved=new Set();
 let db,stamp=0,failed=false,generation=0,gradeID=0;
 const getPage=k=>rdata.subarray(k*pageSize,(k+1)*pageSize);
 const encode=bytes=>{
  let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)
 };
 const decode=str=>Uint8Array.from(atob(str),b=>b.charCodeAt(0));
 function publish(){state(failed?'Session only · save a backup':pendingPages.size?'Saving gravel…':saved.size?'Saved on this device':'Fresh gravel')}
 function warn(){failed=true;publish()}
 function restore(records){
  for(const [key,data] of records){
   if(!Number.isInteger(key)||key<0||key>=rh/pageRows)throw Error('Bad page number');
   unpackRuts(data,getPage(key));saved.add(key)
  }
  bedResidue.fill(0);dirtyLow=0;dirtyHigh=rh-1
 }
 function pagesIn(source){
  return new Promise((ok,no)=>{
   const t=source.transaction('road'),r=t.objectStore('road').getAll();
   t.oncomplete=()=>ok(r.result);t.onabort=no
  })
 }
 function readTail(name,epoch){
  try{return JSON.parse(localStorage.getItem(name+'-pending'+epoch)||'[]').map(([k,v])=>[k,decode(v)])}
  catch{return []}
 }
 async function legacyRoad(){
  // Abort an upgrade on a fresh device so a lookup cannot create an empty
  // database that would block the original version from opening its store.
  const old=await new Promise((ok,no)=>{
   const r=indexedDB.open(legacy);
   r.onupgradeneeded=()=>{r.transaction.abort();ok(null)};
   r.onsuccess=()=>ok(r.result);r.onerror=e=>{e.preventDefault();no(r.error)};
   r.onblocked=no
  });
  let data=[];
  if(old)try{data=await pagesIn(old)}finally{old.close()}
  const epoch=data.find(p=>p[0]===-1)?.[1]||0;
  return refineRoad02(data.filter(p=>p[0]>=0).concat(readTail(legacy,epoch)))
 }
 async function load(){
  try{
   db=await new Promise((ok,no)=>{
    const r=indexedDB.open(tag,1);
    r.onupgradeneeded=()=>r.result.createObjectStore('road');
    r.onsuccess=()=>ok(r.result);r.onerror=r.onblocked=no
   });
   db.onversionchange=()=>{db.close();warn()};
   const pages=await pagesIn(db);
   const graded=pages.find(p=>p[0]===-1);
   if(graded)gradeID=graded[1];
   restore(pages.filter(p=>p[0]>=0));
   // A deliberate grade always leaves a marker, even on a pristine road.
   // Never import the old tracks automatically once this store has any data.
   const journal=readTail(tag,gradeID);
   if(!pages.length){
    const previous=await legacyRoad();
    restore(previous);for(const [k] of previous)pendingPages.add(k)
   }
   restore(journal);for(const [k] of journal)pendingPages.add(k);
   if(pendingPages.size)flush();
   publish()
  }catch{warn()}
 }
 // A matched run starts on clean hardpack. Keep a private, sparse copy
 // of the player's road and never journal the demo driver's prints.
 // Only called immediately after loading, before the first simulation tick.
 let baseline=null;
 function beginComparison(){
  if(baseline)return;
  const pending=[...pendingPages];
  const keys=new Set([...saved,...pending,...inflight.keys()]);
  baseline={pending,records:Array.from(keys,k=>[k,packRuts(getPage(k))])};
  clearRuts()
 }
 function endComparison(){
  if(!baseline)return false;
  clearRuts();
  restore(baseline.records);
  for(const k of baseline.pending)pendingPages.add(k);
  baseline=null;
  publish();
  return true
 }
 let sequence=0;
 const inflight=new Map();
 function flush(final=false){
  if(baseline||!db||failed)return;
  const keys=new Set(pendingPages);if(final)for(const k of inflight.keys())keys.add(k);
  if(!keys.size)return;
  const records=Array.from(keys,k=>[k,packRuts(getPage(k))]);
  if(final)try{localStorage.setItem(tail+gradeID,JSON.stringify(records.map(([k,v])=>[k,encode(v)])))}catch{}
  const rev=generation,token=++sequence;
  try{
   const t=db.transaction('road','readwrite'),store=t.objectStore('road');
   // A second tab may have dug deeper, or deliberately graded the road.
   // Merge cuts in one serial transaction. A stale tab cannot undo a grade.
   for(const k of keys){inflight.set(k,token);pendingPages.delete(k)}
   const epoch=store.get('grade');
   epoch.onsuccess=()=>{
    if(rev!==generation)return;
    if((epoch.result?.[1]||0)!==gradeID){t.abort();return}
    for(const [k,bytes] of records){
     const get=store.get(k);
     get.onsuccess=()=>{
      if(!get.result){store.put([k,bytes],k);return}
      const both=new Uint8Array(pageSize).fill(128);
      unpackRuts(get.result[1],both);unpackRuts(bytes,both);
      store.put([k,packRuts(both)],k)
     }
    }
   };
   t.oncomplete=()=>{
    if(generation!==rev)return;
    for(const k of keys){saved.add(k);if(inflight.get(k)===token)inflight.delete(k)}
    if(token===sequence)try{localStorage.removeItem(tail+gradeID)}catch{}
    publish()
   };
   t.onabort=()=>{if(rev===generation)warn()}
  }catch{warn()}
 }
 function clear(){
  generation++;sequence++;inflight.clear();saved.clear();clearRuts();
  try{localStorage.removeItem(tail+gradeID)}catch{}
  if(db)try{
   gradeID=Date.now();
   const t=db.transaction('road','readwrite'),store=t.objectStore('road');store.clear();
   store.put([-1,gradeID],'grade');
   t.onabort=warn;t.oncomplete=publish
  }catch{warn()}
  publish()
 }
 function backup(){
  const pages=[];
  for(const k of new Set([...saved,...pendingPages,...inflight.keys()])){
   const v=packRuts(getPage(k));if(v.length)pages.push([k,encode(v)])
  }
  const file=new Blob([JSON.stringify({format:tag,pages})],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='Pikes-Peak-Gravel.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 }
 async function merge(file){
  if(!file||file.size>360000000)throw Error('Invalid gravel file');
  const o=JSON.parse(await file.text());
  const limit=o.format===legacy?512:rh/pageRows;
  if((o.format!==tag&&o.format!==legacy)||!Array.isArray(o.pages)||o.pages.length>limit)throw Error('Different course');
  const scratch=new Uint8Array(pageSize);
  const records=o.pages.map(([k,v])=>{
   if(!Number.isInteger(k)||k<0||k>=limit||typeof v!=='string'||v.length>175000)throw Error('Invalid road page');
   const p=decode(v);unpackRuts(p,scratch);return [k,p]
  });
  const pages=o.format===legacy?refineRoad02(records):records;
  restore(pages);for(const [k] of pages)pendingPages.add(k);flush();publish()
 }
 return {load,clear,backup,merge,flush,beginComparison,endComparison,tick(now){if(now-stamp>950){stamp=now;flush()}}}
}
