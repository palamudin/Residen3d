const launch=require('./launch.cjs'),oracle=require('./oracle.cjs');
(async()=>{
 const b=await launch();
 try{
 const p=await b.newPage({viewport:{width:1040,height:700}});
 p.on('pageerror',e=>console.log('pageerror',e.message));
 p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,500))});
 await p.goto(require('url').pathToFileURL(process.cwd()+'/index.html').href);
 await p.waitForFunction(()=>window.ready||window.error,null,{timeout:12000});
 let error=await p.evaluate(()=>window.error);if(error)throw Error(error)
 const width=384,height=226;
 const rehydrate=new Function(require('fs').readFileSync('src/terrain.js','utf8')+';return {groundCore,groundCamera,groundCam,groundApply,groundSample}')();
 let sim=rehydrate.groundCore(require('fs').readFileSync('src/ground.wasm'));
 let total=0,missing=0,bad=0,max=0;
 for(let [id,yaw,tilt] of [[0,-.56,.68],[1,1.33,.12],[7,0,.18],[4,1.571,.083],[0,.36,1.57],[1,Math.PI,.5],[6,-2.44,.05],[3,-1.55,.98],[0,0,.04]]){
 let opt={width,height,id,yaw,tilt};
 const go=({groundCam,groundCamera,groundApply,groundSample},sim,{width,height,id,yaw,tilt})=>{
  const c=Object.assign(groundCam(),{yaw,tilt});
  sim.reset(id,218,2,0);groundCamera(sim,c,width,height,id,120);groundApply(sim,groundSample(1),120);sim.w.relax(18);sim.w.refresh(1);
  sim.cam[40]=sim.stats[19];sim.cam[41]=-1
 };
 go(rehydrate,sim,opt);
 let res=await p.evaluate(async({opt,fn})=>{
 const cv=document.querySelector('canvas');cv.width=opt.width;cv.height=opt.height;
 (0,eval)('('+fn+')')({groundCam,groundCamera,groundApply,groundSample},core,opt);
 gpu.draw({changed:true,newAtlas:true});
 const device=gpu.device,depth=gpu.depth,size=cv.width*cv.height*4;
 const rd=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
 const command=device.createCommandEncoder();
 command.copyTextureToBuffer({texture:depth,aspect:'depth-only'},{buffer:rd,bytesPerRow:cv.width*4},[cv.width,cv.height]);
 device.queue.submit([command.finish()]);
 await rd.mapAsync(GPUMapMode.READ);
 let a=new Uint8Array(rd.getMappedRange()),out='';
 for(let i=0;i<size;i+=4096)out+=String.fromCharCode(...a.subarray(i,i+4096));
 rd.unmap();rd.destroy();return btoa(out)
 },{opt,fn:String(go)});
 let raw=Buffer.from(res,'base64'),depths=new Float32Array(raw.buffer,raw.byteOffset,width*height),answer=oracle(sim,width,height);
 let m=0,z=0,largest=0,hit=0;for(let i=0;i<answer.length;i++){
  let a=depths[i],g=answer[i];
  if((a===1)!=(g===1)){m++;continue}
  if(a===1)continue;
  hit++;let delta=Math.abs(a-g)*5/.0023;if(delta>.1){z++;if(z<4)console.log("err at",i%width,Math.floor(i/width),a,g,delta);}largest=Math.max(largest,delta);
 }
 console.log(id,yaw,tilt,'hits',hit,'coverage mismatch',m,'>0.1mm',z,'max mm',largest.toFixed(4));
 total+=hit;missing+=m;bad+=z;max=Math.max(max,largest);
 }
 console.log({total,missing,bad,max});
 if(!total||missing+bad>0)process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
