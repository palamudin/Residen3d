// Refine the existing, curved, row-major bay grid in place of its original
// triangles. The dry cutout is implicit in the index list. The surf solver
// owns that opening, so all edges next to it retain their original vertices.
function makeSeaGrid(sea,wi,pages,tailsOnly=false){
 const base=sea.length/4,faces=wi.length/3
 let w=1
 while(w<base&&sea[4*w]!==sea[0])w++
 if(w===base||base%w)throw Error('Expected a rectangular water lattice')
 const h=base/w,{abs,min,max,round,sqrt}=Math
 // A page sort can put the two triangles in separate places. Keep the
 // original face order for the renderer, and recover each quad by its IDs.
 const mask=new Uint8Array(base),cell=new Int32Array(faces)
 for(let i=0;i<faces;i++){
   const k=i*3,a=wi[k],b=wi[k+1],c=wi[k+2],lo=min(a,b,c),hi=max(a,b,c)
   const middle=a+b+c-lo-hi
   const second=w===2?lo%w===1:middle===hi-1
   // First triangle is (q,q+w,q+1), second is (q+1,q+w,q+w+1).
   const q=second?lo-1:lo
   mask[q]|=second?2:1
   cell[i]=second?-1-q:1+q
 }
 const maxExtra=155648
 // A worker writes directly into the transferable tails. Indices still
 // address the complete GPU vertex buffer, including its immutable prefix.
 const v0=tailsOnly?base:0,i0=tailsOnly?wi.length:0
 let vertices=new Float32Array(sea.length-4*v0+4*maxExtra)
 let indices=new Uint32Array(2*wi.length-i0+6*maxExtra)
 if(!tailsOnly){vertices.set(sea);indices.set(wi)}
 const cols=new Uint8Array(base),rows=new Uint8Array(base)
 const across=new Uint32Array(base),along=new Uint32Array(base)
 const candidates=new Uint32Array(base)
 let nv=base,ni=wi.length-i0,nc=0,lastX,lastY,lastZ
 // A touched page replaces its whole original index range. Untouched pages
 // stay in the immutable prefix, including when the camera moves again.
 const chunks=pages||Array.from({length:Math.ceil(faces/256)},(_,i)=>({start:i*768,n:min(768,wi.length-i*768)}))
 const firstPage=new Uint32Array(base),otherPage=new Uint32Array(base)
 for(let j=0;j<chunks.length;j++){
   const p=chunks[j],end=(p.start+p.n)/3
   for(let i=p.start/3;i<end;i++){
     const k=cell[i]
     if(k>0)firstPage[k-1]=j
     else otherPage[-1-k]=j
   }
 }
 const changed=new Uint8Array(chunks.length)
 let offset=new Uint32Array(faces+1),patches=[]
 // Shared edges are allocated once, with the smaller of the two counts.
 // The one-cell transition on each side uses a zipper triangulation.
 function edge(a,b,n){
   const start=nv
   for(let i=1;i<n;i++){
     const t=i/n,m=(nv++-v0)*4
     for(let k=0;k<4;k++)vertices[m+k]=sea[a+k]+t*(sea[b+k]-sea[a+k])
   }
   return start
 }
 function strip(n,count,a,b,edgeStart,dir,inner,step){
   let u=0,v=1,prev=a,t=ni
   while(u<count||v<n-1){
     indices[t++]=prev;indices[t++]=inner
     if(u<count&&(v===n-1||(2*u+1)*n<=count*(2*v+1))){
       prev=++u===count?b:edgeStart+(dir>0?u-1:count-1-u)
       indices[t++]=prev
     }else{
       inner+=step;v++
       indices[t++]=inner
     }
   }
   ni=t
 }
 function refine(q){
   const nx=cols[q],nz=rows[q],start=nv,stride=nx-1
   const a=q*4,b=a+w*4
   const sx=(sea[a+4]-sea[a])/nx,sz=(sea[b+2]-sea[a+2])/nz
   const sxz=(sea[a+6]-sea[a+2])/nx
   // The original diagonal splits two planar bed triangles. Preserve their
   // depth and shoreline distance as refinement levels change.
   const hy=(sea[a+5]-sea[a+1])/nx,dd=(sea[a+7]-sea[a+3])/nx
   const my=(sea[b+5]-sea[b+1])/nx-hy,md=(sea[b+7]-sea[b+3])/nx-dd
   let offset=ni
   for(let j=1;j<nz;j++){
     const z=j/nz,m=(nv-v0)*4
     const l=sea[a+1]+z*(sea[b+1]-sea[a+1])
     const d=sea[a+3]+z*(sea[b+3]-sea[a+3])
     const turn=nx*(1-z),z0=sea[a+2]+sz*j,x0=sea[a]
     for(let i=1,t=m;i<nx;i++,t+=4){
       const second=max(0,i-turn)
       vertices[t]=x0+i*sx;vertices[t+1]=l+i*hy+second*my
       vertices[t+2]=z0+i*sxz;vertices[t+3]=d+i*dd+second*md
     }
     if(j>1)for(let k=nv;k<nv+stride-1;k++){
       indices[offset++]=k-stride;indices[offset++]=k;indices[offset++]=k-stride+1
       indices[offset++]=k-stride+1;indices[offset++]=k;indices[offset++]=k+1
     }
     nv+=stride
   }
   ni=offset
   strip(nx,min(nx,cols[q-w]||1),q,q+1,across[q],1,start,1)
   strip(nz,min(nz,rows[q+1]||1),q+1,q+w+1,along[q+1],1,start+stride-1,stride)
   strip(nx,min(nx,cols[q+w]||1),q+w+1,q+w,across[q+w],-1,nv-1,-1)
   strip(nz,min(nz,rows[q-1]||1),q+w,q,along[q],-1,nv-stride,-stride)
 }
 function fit(x,y,z){
   x=round(x);y=round(abs(y));z=round(z)
   if(y>21){x=z=0;y=22}
   if(x===lastX&&y===lastY&&z===lastZ)return false
   lastX=x;lastY=y;lastZ=z
   for(let i=0;i<nc;i++)cols[candidates[i]]=rows[candidates[i]]=0
   changed.fill(0);patches.length=nc=0;nv=base;ni=wi.length-i0
   if(y>21)return true
   let left=0,right=w-1
   while(left<right&&sea[(left+1)*4]<x-21)left++
   while(right>left&&sea[(right-1)*4]>x+21)right--
   let budget=0
   for(let j=0;j<h-1;j++){
     const row=j*w
     // The beach bend moves a row by less than 3 metres.
     if(sea[4*(row+w)+2]<z-24||sea[4*row+2]>z+24)continue
     for(let q=row+left;q<row+right;q++){
       if(mask[q]!==3)continue
       const a=4*q,b=a+w*4
       // A triangle entirely above the calm reference plane has no
       // displaced water. Keep the existing dry cells at base density.
       if(min(sea[a+1],sea[a+5],sea[b+1],sea[b+5])>=0)continue
       const dx=(sea[a]+sea[a+4])*.5-x
       const dz=(sea[a+2]+sea[a+6]+sea[b+2]+sea[b+6])*.25-z
       const r=sqrt(dx*dx+y*y+dz*dz)
       if(r>=21)continue
       const pitch=max(.045,.010*r)+.029*max(0,r-16)**2
       const sx=sea[a+4]-sea[a],sv=sea[a+6]-sea[a+2]
       const u=min(120,round(sqrt(sx*sx+sv*sv)/pitch)),v=min(120,round((sea[b+2]-sea[a+2])/pitch))
       if(u<2&&v<2)continue
       cols[q]=max(2,u);rows[q]=max(2,v)
       candidates[nc++]=q
       changed[firstPage[q]]=changed[otherPage[q]]=1
       budget+=cols[q]*rows[q]
     }
   }
   // Keep the fixed GPU allocation even at the coarse outer grid. One
   // uniform reduction preserves edge agreement and pitch ordering.
   if(budget>maxExtra){
     const ratio=sqrt(maxExtra/budget)*.92
     budget=0
     for(let i=0;i<nc;i++){
       const q=candidates[i]
       cols[q]=max(2,Math.floor(cols[q]*ratio));rows[q]=max(2,Math.floor(rows[q]*ratio))
       budget+=cols[q]*rows[q]
     }
     if(budget>maxExtra)throw Error('Sea grid refinement budget exceeded')
   }
   for(let i=0;i<nc;i++){
     const q=candidates[i]
     if(cols[q-w])across[q]=edge(q*4,q*4+4,min(cols[q],cols[q-w]))
     if(rows[q-1])along[q]=edge(q*4,(q+w)*4,min(rows[q],rows[q-1]))
   }
   for(let j=0;j<chunks.length;j++)if(changed[j]){
     const p=chunks[j],end=(p.start+p.n)/3
     const last=patches[patches.length-1]
     if(last&&last.start+last.n===p.start)last.n+=p.n
     else patches.push({start:p.start,n:p.n})
     for(let i=p.start/3;i<end;i++){
       offset[i]=ni+i0
       const c=cell[i],q=abs(c)-1
       if(!cols[q]){
         indices[ni++]=wi[i*3];indices[ni++]=wi[i*3+1];indices[ni++]=wi[i*3+2]
       }else if(c>0)refine(q)
     }
     offset[end]=ni+i0
   }
   if((nv-v0)*4>vertices.length||ni>indices.length)throw Error('Sea grid capacity exceeded')
   return true
 }
 // A visible range can span multiple consecutive pages. Keep consecutive
 // replacements together and never resubmit their coarse triangles.
 function draw(pass,ranges){
   let j=0
   for(const r of ranges){
     let start=r.start,end=start+r.n
     while(j<patches.length&&patches[j].start+patches[j].n<=start)j++
     while(j<patches.length&&patches[j].start<end){
       const p=patches[j]
       if(start<p.start){pass.drawIndexed(p.start-start,1,start);start=p.start}
       const next=min(end,p.start+p.n)
       const k=offset[start/3],n=offset[next/3]-k
       if(n)pass.drawIndexed(n,1,k)
       start=next
       if(next===p.start+p.n)j++
       else break
     }
     if(start<end)pass.drawIndexed(end-start,1,start)
   }
 }
 function packet(){
   return {dv:vertices.subarray(4*(base-v0),4*(nv-v0)),di:indices.subarray(wi.length-i0,ni),offset,patches,nc}
 }
 function recycle(buffers){
   vertices=new Float32Array(buffers[0]);indices=new Uint32Array(buffers[1])
   offset=new Uint32Array(buffers[2]);lastX=undefined
 }
 // Swap tables instead of copying a per-face map on the presentation
 // thread. The outgoing table travels back to the worker on its next job.
 function adopt(p){
   const old=offset
   offset=p.offset;p.offset=old;patches=p.patches
   nv=base+p.dv.length/4;ni=wi.length+p.di.length;nc=p.nc
   lastX=undefined
 }
 return {get vertices(){return vertices},get indices(){return indices},fit,draw,packet,recycle,adopt,
   get vertexCount(){return nv},get indexCount(){return ni+i0},get refinedCells(){return nc}}
}

// Dedicated to the topology job. It never advances simulation time. Keep one
// set of dynamic buffers in flight, using transfer ownership even on file://
// where cross-origin-isolated shared memory isn't available.
function seaGridThread(){
 let grid
 self.onmessage=({data})=>{
   if(data.sea){
     grid=makeSeaGrid(data.sea,data.wi,data.pages,true)
     return
   }
   if(data.buffers)grid.recycle(data.buffers)
   grid.fit(...data.eye)
   const p=grid.packet()
   self.postMessage(p,[p.dv.buffer,p.di.buffer,p.offset.buffer])
 }
}
function makeSeaGridStream(sea,wi,pages,upload,factory){
 const local=makeSeaGrid(sea,wi,pages)
 const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]
 const cell=(x,y,z)=>Math.round(Math.abs(y))>21?[0,22,0]:[Math.round(x),Math.round(Math.abs(y)),Math.round(z)]
 const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]))
 let worker,active,wanted,inflight,ready,received,previous,waits=0
 function dispose(){
   if(worker)worker.terminate()
   worker=wanted=inflight=ready=received=null
 }
 function dispatch(){
   if(!worker||!wanted||inflight||same(wanted,received))return
   inflight=wanted
   const buffers=ready?[ready.dv.buffer,ready.di.buffer,ready.offset.buffer]:null
   ready=received=null
   try{worker.postMessage({eye:inflight,buffers},buffers||[])}
   catch{dispose()}
 }
 // Exactly one running job and one replaceable target. Never install mesh
 // state from this callback: the camera may have moved since dispatch.
 function receive({data}){
   if(!worker)return
   received=inflight;inflight=null;ready=data
   dispatch()
 }
 try{
   const source=makeSeaGrid.toString()+'\n('+seaGridThread.toString()+')()'
   if(factory)worker=factory(source)
   else if(typeof Worker!=='undefined'){
     const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
     try{worker=new Worker(url,{name:'Mlaska · adaptive bay'})}
     finally{URL.revokeObjectURL(url)}
   }
   if(worker){
     worker.onerror=e=>{e.preventDefault();dispose()}
     worker.onmessageerror=dispose
     worker.onmessage=receive
     // The only copy of the input lattice. Never detach the scene's data.
     worker.postMessage({sea,wi,pages})
   }
 }catch{dispose()}
 function fit(x,y,z){
   if(previous&&previous[0]===x&&previous[1]===y&&previous[2]===z&&!waits)return false
   const pos=[x,y,z],target=cell(x,y,z),prior=previous
   previous=pos
   const cut=!active||distance(active,target)>1
   const changed=!same(active,target)
   wanted=null
   if(changed){
     if(same(received,target)){
       upload(ready.dv,ready.di)
       local.adopt(ready)
       received=null
     }else if(!worker||cut||waits>=3){
       // First image, camera cuts, or a stalled worker must be usable now.
       local.fit(...target)
       const p=local.packet()
       upload(p.dv,p.di)
     }else{
       wanted=target;waits++
       dispatch()
       return false
     }
     active=target
   }
   waits=0
   // Predict at most three draws / 65 cm ahead. The old and next grids
   // overlap, and only an exact match can replace the current GPU data.
   if(worker&&prior&&!cut&&target[1]!==22){
     const step=distance(pos,prior)
     if(step>0){
       const lead=Math.min(3,.65/step)
       const next=cell(x+lead*(x-prior[0]),y+lead*(y-prior[1]),z+lead*(z-prior[2]))
       if(!same(next,target)){wanted=next;dispatch()}
     }
   }
   return changed
 }
 return {vertices:local.vertices,indices:local.indices,fit,draw:local.draw,dispose,
   get threaded(){return !!worker},get vertexCount(){return local.vertexCount},
   get indexCount(){return local.indexCount},get refinedCells(){return local.refinedCells}}
}
