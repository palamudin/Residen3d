// Compact distribution only. Restore the exact car bytes once, at boot.
// build.py grouped equal byte positions across the mesh to improve deflate.
let driveCarBytes;
function restoreBody(src){
 const meta=new DataView(src.buffer,src.byteOffset,src.byteLength);
 const meshes=meta.getUint32(0,true),layout=[8,6,3,5,10];
 const head=4+meshes*layout.length*4;
 const out=new Uint8Array(src.byteLength-head);
 let from=head;
 for(let field=0;field<layout.length;field++){
  const step=layout[field];
  for(let byte=0;byte<step;byte++){
   let dest=0,ptr=4;
   for(let mesh=0;mesh<meshes;mesh++){
    for(let k=0;k<layout.length;k++,ptr+=4){
     const size=meta.getUint32(ptr,true);
     if(k===field){
      for(let end=dest+size,j=dest+byte;j<end;j+=step)out[j]=src[from++]
     }
     dest+=size
    }
   }
  }
 }
 if(from!==src.length)throw Error('Incomplete body data');
 return out
}
// Build each aggregate plane from the same deterministic code as the full
// package. A single disposable cache entry avoids re-baking on later visits.
// It lives separately from the saved wheel tracks and never gates startup.
async function compactCache(key,pixels){
 let db;
 try{
  return await new Promise((resolve,reject)=>{
   const request=indexedDB.open('surface-shift-materials',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('tiles');
   request.onerror=()=>reject(request.error);
   request.onblocked=()=>resolve(null);
   request.onsuccess=()=>{
    db=request.result;
    const tx=db.transaction('tiles',pixels?'readwrite':'readonly'),store=tx.objectStore('tiles');
    const op=pixels?store.put({key,pixels},'road'):store.get('road');
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>resolve(!pixels&&op.result?.key===key?op.result.pixels:null);
    db.close()
   }
  })
 }catch{return null}
}
let bakingProgress;
async function bakeRoadTexture(){
 const key='%%ROAD_KEY%%',layer=1024*1024*4;
 const saved=await Promise.race([compactCache(key),new Promise(resolve=>setTimeout(resolve,600))]);
 if(saved instanceof Uint8Array&&saved.length===2*layer)return saved;
 const result=new Uint8Array(2*layer),stages=[0,0];
 function step(loose,n){
  stages[+loose]=n;
  if(bakingProgress){
   const percent=Math.round((stages[0]+stages[1])*100/14);
   bakingProgress('Baking road textures · '+percent+'%',13+percent*.12)
  }
 }
 const workerCode=makeRoadTile.toString()+`
  onmessage=e=>makeRoadTile(e.data,n=>postMessage(n))
   .then(tile=>postMessage(tile,[tile.buffer]),()=>postMessage(null))
 `;
 let fallback=Promise.resolve();
 async function tile(loose){
  let worker,url;
  try{
   if(typeof Worker==='function'){
    url=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
    worker=new Worker(url);
    const plane=await new Promise((resolve,reject)=>{
     worker.onmessage=e=>typeof e.data==='number'?step(loose,e.data):resolve(e.data);
     worker.onerror=e=>{e.preventDefault();reject(e.message)};
     worker.postMessage(loose)
    });
    if(plane?.length===layer){result.set(plane,loose?layer:0);step(loose,7);return}
   }
  }catch{ /* A single-file viewer may block blob workers. */ }
  finally{worker?.terminate();if(url)URL.revokeObjectURL(url)}
  // Yield to the UI during main-thread generation. Keep only one scratch
  // plane live here even if both workers were refused by the browser.
  fallback=fallback.then(async()=>{
   const plane=await makeRoadTile(loose,n=>step(loose,n),true);
   result.set(plane,loose?layer:0);step(loose,7)
  });
  return fallback
 }
 if((navigator.hardwareConcurrency||2)>=4&&(navigator.deviceMemory||8)>=4){
  await Promise.all([tile(false),tile(true)])
 }else{await tile(false);await tile(true)}
 compactCache(key,result);
 return result
}
const roadTextureReady=bakeRoadTexture().catch(e=>({error:e}));
async function prepareDriveAssets(assets,report){
 driveCarBytes=restoreBody(assets.car);
 delete assets.car;
 bakingProgress=report;
 await report('Preparing tarmac and gravel',13);
 const road=await roadTextureReady;
 bakingProgress=null;
 if(road.error)throw road.error;
 assets.pavement=road
}
