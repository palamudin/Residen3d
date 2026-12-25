// The same road-space primitives feed both renderers. One depth-tested draw
// in the HDR scene, before droplets, windshield glass, dust and grading.
function rrPrimitives(r,s,triangle){
 const t=r.time,green=[.055,1,.54],pearl=[.96,1,1];
 function quad(a,b,c,d,rgb,m=1){triangle(a,b,c,rgb,m);triangle(c,d,a,rgb,m)}
 function point(u,x,h){
  const p=at(road(u),x,h);
  return p
 }
 const floor=r.cover===5?.145:r.cover===4?.075:.043;
 function stripe(u,v,x,w,color){
  quad(point(u,x-w,floor),point(u,x+w,floor),point(v,x+w,floor),point(v,x-w,floor),color)
 }
 for(const o of r.items){
  if(!o.active||Math.abs(o.s-s)>168)continue;
  const lane=road(o.s),c=at(lane,o.x,1.34+.115*Math.sin(3.4*t+o.s));
  const n=o.kind==='road'?4:6,theta=Math.sin(2.7*t+o.x)*.66;
  const dye=parseInt(r.colors[o.value].slice(1),16),rgb=[dye>>16,dye>>8&255,dye&255].map(v=>Math.pow(v/255,1.9));
  function local(x,y,z){
   const a=Math.cos(theta)*x+Math.sin(theta)*z,b=Math.cos(theta)*z-Math.sin(theta)*x;
   return [c[0]+lane.right[0]*a+lane.d[0]*b,c[1]+y,c[2]+lane.right[2]*a+lane.d[2]*b]
  }
  function ring(i,scale,z){
   const a=(i/n+(n===4?0:1/12))*Math.PI*2;
   return local(Math.sin(a)*scale,Math.cos(a)*scale,z)
  }
  for(let j=0;j<n;j++){
   const k=j+1;
   for(const sign of [-1,1]){
    const z=.084*sign;
    quad(ring(j,.59,0),ring(k,.59,0),ring(k,.54,z),ring(j,.54,z),rgb,1.9);
    quad(ring(j,.54,z),ring(k,.54,z),ring(k,.424,z),ring(j,.424,z),rgb,.63+.14*(j%3));
    quad(ring(j,.424,z),ring(k,.424,z),ring(k,.39,z),ring(j,.39,z),pearl,1.28);
    triangle(ring(j,.29,z),ring(k,.29,z),local(0,0,.18*sign),rgb,.55+1.2*Math.abs(Math.sin(2*t+j)))
   }
  }
  for(let k=-1;k<2;k++)stripe(o.s+k*.34,o.s+k*.34+.1,o.x,.68-.14*Math.abs(k),rgb)
 }
 for(const bay of r.pit){
  if(bay.s-s>165||bay.end-s< -120)continue;
  for(let u=bay.s;u<bay.end;u+=3.5){
   const v=Math.min(bay.end,u+2.95);
   for(const k of [-1,1])stripe(u,v,bay.x+k*1.67,.071,green)
  }
  for(const u of [bay.s,bay.end]){
   stripe(u,u+.32,bay.x,1.7,green);
   const x=bay.x+1.57;
   const p=(a,y)=>point(u,x+a,y);
   quad(p(-.055,.04),p(.055,.04),p(.055,2.15),p(-.055,2.15),green);
   quad(p(-.59,1.45),p(.59,1.45),p(.59,2.63),p(-.59,2.63),green,.62);
   for(const [w,h] of [[.12,.45],[.45,.12]])for(const side of [-.016,.016]){
    const a=(v,z)=>point(u+side,x+v,2.04+z);
    quad(a(-w,-h),a(w,-h),a(w,h),a(-w,h),pearl,1.5)
   }
  }
 }
 if(Math.abs(s-r.finish)<185){
  for(let i=-10;i<10;i++)for(let j=0;j<3;j++)stripe(r.finish+.44*j,r.finish+.44*(j+1),.44*(i+.5),.22,pearl,(i+j)&1?.025:1.3);
  for(const x of [-4.5,4.5]){
   const p=(a,b)=>point(r.finish,x+a,b);
   quad(p(-.12,0),p(.12,0),p(.12,5.15),p(-.12,5.15),[1,.12,.02])
  }
 }
}
function rrGeometry(d){
 const verts=new Float32Array(7*6144);
 const buf=d.createBuffer({size:verts.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.VERTEX});
 const module=d.createShaderModule({code:`
 struct O { @builtin(position) pos:vec4f, @location(0) tint:vec3f }
 @vertex fn main(@location(0) p:vec4f,@location(1) rgb:vec3f)->O{return O(p,rgb);}
 @fragment fn shade(a:O)->@location(0) vec4f{return vec4f(a.tint,1.0);}
 `});
 const pipe=d.createRenderPipeline({label:'Crash Roulette • markers',layout:'auto',
  vertex:{module,entryPoint:'main',buffers:[{arrayStride:28,attributes:[{shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x3',offset:16}]}]},
  fragment:{module,entryPoint:'shade',targets:[{format:'rgba16float'}]},
  depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}});
 return (pass,r,s,m)=>{
  let cursor=0;
  function vertex([x,y,z],color,power){
   for(let i=0;i<4;i++)verts[cursor++]=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];
   for(const c of color)verts[cursor++]=c*power
  }
  rrPrimitives(r,s,(a,b,c,color,power)=>{
   vertex(a,color,power);vertex(b,color,power);vertex(c,color,power)
  });
  if(!cursor)return 0;
  d.queue.writeBuffer(buf,0,verts,0,cursor);pass.setPipeline(pipe);pass.setVertexBuffer(0,buf);
  pass.draw(cursor/7);return 1
 }
}
function rrLite(ctx,r,s,project,zs,w,h){
 const list=[];
 rrPrimitives(r,s,(a,b,c,color,m)=>{
  const tri=[project(a),project(b),project(c)];
  if(tri.some(p=>p[5]<.1))return;
  const x=Math.round((tri[0][0]+tri[1][0]+tri[2][0])/3),y=Math.round((tri[0][1]+tri[1][1]+tri[2][1])/3);
  if(x<0||x>=w||y<0||y>=h||zs[x+w*y]>tri[0][2]*1.15)return;
  list.push([tri,'rgb('+color.map(v=>Math.round(255*Math.sqrt(Math.min(1,v*m)))).join(',')+')'])
 });
 list.sort((a,b)=>b[0][0][5]-a[0][0][5]);
 for(const [tri,rgb] of list){
  ctx.beginPath();for(const p of tri)ctx.lineTo(p[0],p[1]);ctx.closePath();
  ctx.fillStyle=rgb;ctx.fill()
 }
}
