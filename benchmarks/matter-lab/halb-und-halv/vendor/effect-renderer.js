function makeTools(gl){
 function program(vs,fs){
  let p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)+'\n'+source.slice(0,250));
   gl.attachShader(p,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p
 }
 function mesh(data,attrs,index=null,short=false,instances=false){
  let buffers=[];function buffer(){const b=gl.createBuffer();buffers.push(b);return b}
  let vao=gl.createVertexArray();gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  const stride=attrs.reduce((n,x)=>n+x,0),bytes=short?2:4;let offset=0;
  attrs.forEach((a,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,a,short?gl.SHORT:gl.FLOAT,false,stride*bytes,offset);offset+=a*bytes;if(instances)gl.vertexAttribDivisor(i,1)});
  if(index){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)}
  gl.bindVertexArray(null);
  const render=(n=6)=>{gl.bindVertexArray(vao);
   if(instances)gl.drawArraysInstanced(gl.TRIANGLES,0,n,data.length/stride);
   else if(index)gl.drawElements(gl.TRIANGLES,index.length,gl.UNSIGNED_INT,0);
   else gl.drawArrays(gl.TRIANGLES,0,data.length/stride);
  }
  render.dispose=()=>{gl.deleteVertexArray(vao);for(let b of buffers)gl.deleteBuffer(b)};return render;
 }
 function shader(vs,fs){
  const p=program(vs,fs),locs={};
  return (o)=>{
   gl.useProgram(p);
   for(const k in o){
    const u=(k in locs)?locs[k]:(locs[k]=gl.getUniformLocation(p,k));
    if(u==null)continue;
    const v=o[k];
    if(k.startsWith('tex')){gl.uniform1i(u,v[0]);gl.activeTexture(gl.TEXTURE0+v[0]);gl.bindTexture(k==="texVolume"?gl.TEXTURE_3D:gl.TEXTURE_2D,v[1]);}
    else if(v.length===16)gl.uniformMatrix4fv(u,false,v);
    else if(v.length===3)gl.uniform3fv(u,v);
    else if(v.length===4)gl.uniform4fv(u,v);
    else if(v.length===2)gl.uniform2fv(u,v);
    else gl.uniform1f(u,v);
   }
  }
 }
 return {program,mesh,shader}
}
