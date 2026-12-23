// One rest mesh for WebGPU, shadow casting, paused inspection and the Lite
// rasterizer. The car keeps its authored normals until a contact changes it.
// Each unique position has a sparse weight row and a wide triangle for
// transporting its normal across the deformation, including UV seam splits.
function createBodyMesh(){
 const faces=[[],[],[]],rest=new Float32Array(4000000),source=new Uint32Array(400000);
 const data=new Uint32Array(81920*16),points=new Float32Array(data.buffer);
 const score=new Float32Array(81920);
 let count=0,samples=1;
 // Crease profiles at unsupported spans between the load-bearing flanges.
 // Baked once per point, then driven only by local, post-yield travel.
 function folds(m,x,y,z,a){
  const ax=Math.abs(x),az=Math.abs(z),pinch=(x,w)=>Math.max(0,1-Math.abs(x)/w);
  if(m===333){
   // Bonnet brace between the two headlight buckets and the rear hinges.
   const ridge=z-(1.57+.21*ax);
   points[a+6]=.27*pinch(ridge,.20)-.105*pinch(ridge+.205,.125)
                -.105*pinch(ridge-.19-.13*ax,.154);
  }else if(m===334&&y>1.0){
   points[a+6]=.16*pinch(az-2.06+.12*ax,.155)*Math.min(1,(y-1)*10)
  }else if(m===341||m===362||m===363||m===335){
   // Bumper cover buckling at its beam and around the ends of the boxes.
   const span=Math.min(1,Math.max(0,(az-1.79)*3.4));
   points[a+7]=span*(.12*pinch(y-.51+.045*ax,.1)-.10*pinch(ax-.49-.12*(y-.43),.16));
   points[a+6]=span*.116*pinch(Math.abs(y-.51)-.07,.12)*Math.max(-1,Math.min(1,(y-.51)*18))
  }else if(m===380||m===381){
   points[a+6]=.123*pinch(z-1.44-(y-.76)*.63,.235)*Math.max(0,1-Math.abs(y-.81)*2.8);
  }
 }
 function add(v,col,mat,w,m){
  const key=mat+8*w+(Math.round(col[0]*255)<<6)+(Math.round(col[1]*255)<<14)+(Math.round(col[2]*255)<<22);
  if(v.key===key)return v.index;
  const i=count++,o=i*10;
  v.key=key;v.index=i;
  for(let k=0;k<6;k++)rest[o+k]=v[k];
  rest[o+6]=col[0];rest[o+7]=col[1];rest[o+8]=col[2];rest[o+9]=10+mat+8*w;
  if(!w){
   const sk=v.skin;
   if(!sk.id){
    const j=sk.id=samples++,a=j*16;
    if(j>=score.length)throw Error('Vehicle sample capacity exceeded');
    points[a]=v[0];points[a+1]=v[1];points[a+2]=v[2];
    data[a+3]=m;folds(m,v[0],v[1],v[2],a);
    if(m>=90&&m<=97)points.set(glassAtlas.texel(m-90,v[0],v[1],v[2]),a+6);
    for(let k=0;k<sk.length;k+=2)data[a+8+(k>>1)]=sk[k]|(Math.round(sk[k+1]*4095)<<12)
   }
   source[i]=sk.id
  }
  return i
 }
 function link(j,b,c,area){
  if(area<=score[j])return;
  data[j*16+4]=b;data[j*16+5]=c;score[j]=area
 }
 let columnFace=0;
 const addTriangle=(a,b,c,col,m,w,part)=>{
  const i=add(a,col,m,w,part),j=add(b,col,m,w,part),k=add(c,col,m,w,part);
  if(part===89){
   // HT15 Cabin_Steering component runs. No shared vertex crosses a
   // moving/fixed boundary. The fractional tag keeps material 6 in Lite.
   const f=columnFace++;
   if(f>=72&&f<714||f>=852&&f<942||f>=1006&&f<1042||f>=1084&&f<1176||f>=1187)
    rest[i*10+9]=rest[j*10+9]=rest[k*10+9]=16.25;
  }
  faces[w||part<74?0:part<90||part>=102&&part<329?1:2].push(i,j,k);
  if(w)return;
  const u=b[0]-a[0],v=b[1]-a[1],s=b[2]-a[2],x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
  const area=((u*y-v*x)**2+(s*x-u*z)**2+(v*z-s*y)**2)/(1e-9+u*u+v*v+s*s+x*x+y*y+z*z);
  const A=source[i],B=source[j],C=source[k];
  link(A,B,C,area);link(B,C,A,area);link(C,A,B,area)
 };
 buildCar(addTriangle);
 if(typeof buildTrim==="function")buildTrim(addTriangle);
 const frameCount=faces[0].length,cabinCount=frameCount+faces[1].length;
 const indices=new Uint32Array(cabinCount+faces[2].length);
 indices.set(faces[0]);indices.set(faces[1],frameCount);indices.set(faces[2],cabinCount);
 const base=rest.slice(0,count*10),vertices=base.slice();
 const delta=new Float32Array(samples*3),turn=new Float32Array(samples*4);
 let owner=null,revision=0;
 function update(car){
  const cage=car.structure;
  cage?.flush();
  if(!cage||!cage.version){
   if(!revision)return false;
   owner=null;revision=0;vertices.set(base);return true
  }
  if(owner===cage&&revision===cage.version)return false;
  owner=cage;revision=cage.version;
  const d=cage.delta;
  for(let i=1;i<samples;i++){
   let x=0,y=0,z=0;
   for(let k=16*i+8;k<16*i+16;k++){
    const tag=data[k];if(!tag)break;
    const n=3*(tag&4095),w=tag>>>12;
    x+=w*d[n];y+=w*d[n+1];z+=w*d[n+2]
   }
   const m=data[16*i+3],amount=m>=90&&m<=97?0:Math.max(0,Math.min(.37,Math.abs(z)/4095-.067));
   delta[3*i]=x/4095;delta[3*i+1]=y/4095+amount*points[16*i+6];delta[3*i+2]=z/4095+amount*points[16*i+7]*Math.sign(z)
  }
  // Shortest rotation of each support triangle. No world-space noise.
  for(let i=1;i<samples;i++){
   const a=i*16,b=data[a+4],c=data[a+5],j=i*3;
   let u=points[16*b]-points[a],v=points[16*b+1]-points[a+1],s=points[16*b+2]-points[a+2];
   let x=points[16*c]-points[a],y=points[16*c+1]-points[a+1],z=points[16*c+2]-points[a+2];
   const X=v*z-s*y,Y=s*x-u*z,Z=u*y-v*x;
   u+=delta[3*b]-delta[j];v+=delta[3*b+1]-delta[j+1];s+=delta[3*b+2]-delta[j+2];
   x+=delta[3*c]-delta[j];y+=delta[3*c+1]-delta[j+1];z+=delta[3*c+2]-delta[j+2];
   const A=v*z-s*y,B=s*x-u*z,C=u*y-v*x;
   const inv=1/Math.max(1e-18,Math.sqrt((X*X+Y*Y+Z*Z)*(A*A+B*B+C*C)));
   turn[4*i]=(Y*C-Z*B)*inv;turn[4*i+1]=(Z*A-X*C)*inv;turn[4*i+2]=(X*B-Y*A)*inv;
   turn[4*i+3]=Math.max(-.85,(A*X+B*Y+C*Z)*inv)
  }
  vertices.set(base);
  for(let i=0;i<count;i++){
   const j=source[i],o=10*i;
   if(!j)continue;
   const m=data[j*16+3],glass=m>=90&&m<=97?cage.glass[m-90]:0;
   if(glass>.66&&m!==97){
    vertices[o]=vertices[o+1]=vertices[o+2]=0;continue
   }
   vertices[o]+=delta[3*j];vertices[o+1]+=delta[3*j+1];vertices[o+2]+=delta[3*j+2];
   const x=turn[j*4],y=turn[j*4+1],z=turn[j*4+2],w=turn[j*4+3];
   const a=base[o+3],b=base[o+4],c=base[o+5],p=(x*a+y*b+z*c)/(1+w);
   if(w>.0001||x*x+y*y+z*z>.001){
    const nx=a*w+y*c-z*b+p*x,ny=b*w+z*a-x*c+p*y,nz=c*w+x*b-y*a+p*z;
    const inv=1/Math.max(.00001,Math.sqrt(nx*nx+ny*ny+nz*nz));
    vertices[o+3]=nx*inv;vertices[o+4]=ny*inv;vertices[o+5]=nz*inv
   }
   if(glass>.012){
    vertices[o+6]=1+glass;vertices[o+7]=points[16*j+6];vertices[o+8]=points[16*j+7]
   }
   const dist=delta[3*j]**2+delta[3*j+1]**2+delta[3*j+2]**2;
   if((rest[o+9]===14||rest[o+9]===15)&&dist>.039){
    vertices[o+9]=16;vertices[o+6]=.18;vertices[o+7]=.113;vertices[o+8]=.105
   }else if(rest[o+9]===11){
    const scuff=Math.min(.57,Math.sqrt(dist)*.48+.7*(1-w));
    vertices[o+6]*=1-scuff;vertices[o+7]+=.11*scuff;vertices[o+8]+=.16*scuff
   }
  }
  return true
 }
 return {base,vertices,indices,frameCount,cabinCount,update,samples,source:source.subarray(0,count),data:data.subarray(0,samples*16)}
}

// The bindings, rest geometry and index buffer never leave the GPU.
// A hit sends one displacement vector per node plus eight pane states.
// Reuse the same posed vertex buffer for both light and camera views.
async function createGpuBody(device,create){
 const {base,indices,frameCount,cabinCount,data,samples,source}=createBodyMesh();
 const U=GPUBufferUsage;
 const rest=create(base.byteLength,U.STORAGE|U.VERTEX,base);
 const out=create(base.byteLength,U.VERTEX|U.STORAGE);
 const index=create(indices.byteLength,U.INDEX,indices);
 // A second, blended draw covers just the glazing in the cockpit.
 const panes=[];
 for(let i=cabinCount;i<indices.length;i+=3){
  const mesh=data[source[indices[i]]*16+3];
  if(mesh>=90&&mesh<=97)panes.push(indices[i],indices[i+1],indices[i+2])
 }
 const glazing=create(panes.length*4,U.INDEX,new Uint32Array(panes));
 const changes=new Float32Array(VIREK_RIG.rest.length+8);
 const buffers=[create(data.byteLength,U.STORAGE,data),create(changes.byteLength,U.STORAGE),
   create(samples*16,U.STORAGE),create(source.byteLength,U.STORAGE,source),rest,out];
 const code=`
 struct Row {p:vec3f,mesh:u32,b:u32,c:u32,fold:vec2f,weights:array<u32,8>}
 @group(0) @binding(0) var<storage,read> rows:array<Row>;
 @group(0) @binding(1) var<storage,read> state:array<f32>;
 @group(0) @binding(2) var<storage,read_write> shift:array<vec4f>;
 @group(0) @binding(3) var<storage,read> source:array<u32>;
 @group(0) @binding(4) var<storage,read> rest:array<f32>;
 @group(0) @binding(5) var<storage,read_write> posed:array<f32>;
 @compute @workgroup_size(128)
 fn sampleNodes(@builtin(global_invocation_id) tid:vec3u){
   let i=tid.x;if(i>=arrayLength(&rows)){return;}
   var sum=vec3f(0.);
   for(var k=0u;k<8u;k++){
    let entry=rows[i].weights[k];if(entry==0u){break;}
    let j=3u*(entry&4095u);
    sum+=vec3f(state[j],state[j+1u],state[j+2u])*f32(entry>>12u);
   }
   let f=select(rows[i].fold,vec2f(0.),rows[i].mesh>=90u&&rows[i].mesh<=97u)*clamp(abs(sum.z)/4095.-.067,0.,.37);
   shift[i]=vec4f(sum/4095.+vec3f(0.,f.x,f.y*sign(sum.z)),0.);
 }
 @compute @workgroup_size(128)
 fn reform(@builtin(global_invocation_id) tid:vec3u){
   let i=tid.x;if(i>=arrayLength(&source)){return;}
   let j=source[i];let o=10u*i;
   var pos=vec3f(rest[o],rest[o+1u],rest[o+2u]);
   var n=vec3f(rest[o+3u],rest[o+4u],rest[o+5u]);
   var col=vec3f(rest[o+6u],rest[o+7u],rest[o+8u]);var k=rest[o+9u];
   if(j>0u){
    let row=rows[j];let delta=shift[j].xyz;
    let e1=rows[row.b].p-row.p;let e2=rows[row.c].p-row.p;
    let a=cross(e1,e2);
    let b=cross(e1+shift[row.b].xyz-delta,e2+shift[row.c].xyz-delta);
    let inv=inverseSqrt(max(1e-36,dot(a,a)*dot(b,b)));
    let axis=cross(a,b)*inv;
    let w=clamp(dot(a,b)*inv,-.85,1.);
    if(w>.0001||dot(axis,axis)>.001){
     n=normalize(w*n+cross(axis,n)+axis*dot(axis,n)/(1.+w));
    }
    pos+=delta;
    if(row.mesh>=90u&&row.mesh<=97u){
     let broken=state[arrayLength(&state)-8u+row.mesh-90u];
     if(broken>.012){col=vec3f(1.+broken,row.fold);}
     if(broken>.66&&row.mesh!=97u){pos=vec3f(0.);}
    }
    if((k==14.||k==15.)&&dot(delta,delta)>.039){
      col=vec3f(.18,.113,.105);k=16.;
    }else if(k==11.){
      let abrasion=min(.57,length(delta)*.48+.7*(1.-w));
      col=vec3f(col.r*(1.-abrasion),col.g+.11*abrasion,col.b+.16*abrasion);
    }
   }
   posed[o]=pos.x;posed[o+1u]=pos.y;posed[o+2u]=pos.z;
   posed[o+3u]=n.x;posed[o+4u]=n.y;posed[o+5u]=n.z;
   posed[o+6u]=col.x;posed[o+7u]=col.y;posed[o+8u]=col.z;posed[o+9u]=k;
 }`;
 const module=device.createShaderModule({code,label:'HT15 panel binding'});
 const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
 if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'));
 async function kernel(entryPoint,ids,size){
  const pipeline=await device.createComputePipelineAsync({compute:{module,entryPoint},layout:'auto'});
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:{buffer:buffers[binding]}}))});
  return enc=>{
   const pass=enc.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(size/128));pass.end()
  }
 }
 const [scatter,reform]=await Promise.all([kernel('sampleNodes',[0,1,2],samples),kernel('reform',[0,1,2,3,4,5],source.length)]);
 let last=null,version=0,active=rest;
 return {
  update(enc,cage){
   if(!cage?.version){active=rest;return}
   active=out;
   if(last===cage&&version===cage.version)return;
   last=cage;version=cage.version;
   changes.set(cage.delta);changes.set(cage.glass,cage.delta.length);
   device.queue.writeBuffer(buffers[1],0,changes);
   scatter(enc);reform(enc)
  },
  panes(pass){
   pass.setVertexBuffer(1,rest);
   pass.setVertexBuffer(0,active);pass.setIndexBuffer(glazing,'uint32');pass.drawIndexed(panes.length)
  },
  draw(pass,section,cabin=false){
   // Instruments and material coordinates remain pinned to the rest
   // surface, even if a local crush moves vertices out of their bounds.
   if(cabin)pass.setVertexBuffer(1,rest);
   pass.setVertexBuffer(0,active);pass.setIndexBuffer(index,'uint32');
   pass.drawIndexed(section===1?frameCount:section===2?cabinCount:indices.length)
  }
 }
}
