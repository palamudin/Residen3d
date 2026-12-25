from mp import litestones
s=litestones.apply(s)
patch('function rockWriter(){',use('quarry.js')+'\nfunction rockWriter(){')
patch(' env=env||worldData(true);',''' env=env||worldData(true);
 road.bindRocks(env.geology[0].buf);env.geology=null;''')
patch('    this.nearTrees=[];', '''    this.nearTrees=[];
      this.nearRocks=[];this.rockFrames=[];this.rockCount=0;
      this.rockVerts=new Float64Array(3*this.hull.length);''')
patch('      this.nearTrees.length=0;', '''      this.rockCount=0;
      if(close&&road.rocksNear){
        const p=at(lane,c.x),r=2.70+2*dt*(speed3+2),cache=this.rockCache;
        if(!cache||cache.query!==road.rocksNear||Math.hypot(cache.x-p[0],cache.z-p[2])+r>cache.r){
          this.nearRocks.length=0;
          road.rocksNear(p[0],p[2],r+1,this.nearRocks);
          this.rockCache={x:p[0],z:p[2],r:r+1,query:road.rocksNear}
        }
      }else{this.nearRocks.length=0;this.rockCache=null}
      this.nearTrees.length=0;''')
patch('        this.tyres(c,h,g,this.inertia(this.L),lane,road);','''        if(this.nearRocks.length)projectRocks(this,c,c.off?fallLane(c):road(c.s));
        this.tyres(c,h,g,this.inertia(this.L),lane,road);''')
patch('  function patchBed(c,b,g,x,z){',use('granite.js')+'''
  function patchBed(c,b,g,x,z){
    const bed=patchFloor(c,b,g,x,z);
    return b.rockCount?rockBed(b,x-c.x,z,bed):bed
  }
  function patchFloor(c,b,g,x,z){''')
patch('        const bottom=c.off?this.terrain(c.x+r[0],c.runout+r[2]):edge>0?', '        let bottom=c.off?this.terrain(c.x+r[0],c.runout+r[2]):edge>0?')
patch('        w.shiftH=(w.shiftH||0)+cap(','''        if(this.rockCount){
          const u=.084*right[0],v=.084*right[2];
          bottom=max(rockBed(this,r[0],r[2],bottom),
            rockBed(this,r[0]-u,r[2]-v,bottom)-.008,rockBed(this,r[0]+u,r[2]+v,bottom)-.008)
        }
        w.shiftH=(w.shiftH||0)+cap(''')
patch('      if(near&&this.nearTrees.length){','''      if(near&&this.nearRocks.length){
        projectRocks(this,c,c.off?fallLane(c):road(c.s));
        graniteHits(this,pts,push)
      }
      if(near&&this.nearTrees.length){''')
# Prepare CPU fallback collisions during load, so neither a new room nor the
# Lite renderer has to build a mountain on the player's first exit.
patch('async function makeLite(canvas,assets,carURL){','''async function makeLite(canvas,assets,carURL){
 if(!queryGranite&&typeof Worker==='function'&&typeof worldWorkerSource==='string'){
  const code=worldWorkerSource+'\\nonmessage=()=>{const b=worldData(false,true).geology[0].buf;postMessage(b,[b.buffer])}';
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  let worker;
  try{
   worker=new Worker(url);
   const buf=await new Promise((resolve,reject)=>{
    worker.onmessage=e=>resolve(e.data);
    worker.onerror=e=>{e.preventDefault();reject(e.message)};
    worker.postMessage(1)
   });
   road.bindRocks(buf)
  }catch(e){console.warn('Preparing terrain locally',e)}
  finally{worker?.terminate();URL.revokeObjectURL(url)}
 }
 prepareGranite();''')
