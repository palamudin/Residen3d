const rigs=[
 {name:'Studio',angle:-.57,elev:45,key:105,fill:39,rim:74,size:41,exposure:0,gi:120,glow:60,mirror:44,tint:0},
 {name:'Raking',angle:-.99,elev:15,key:145,fill:21,rim:49,size:16,exposure:2,gi:128,glow:48,mirror:30,tint:1},
 {name:'Arctic',angle:-.43,elev:48,key:91,fill:61,rim:114,size:63,exposure:1,gi:123,glow:40,mirror:57,tint:2},
 {name:'Ember',angle:-1.82,elev:24,key:120,fill:22,rim:89,size:31,exposure:-2,gi:147,glow:90,mirror:82,tint:3}
];
const palettes=[
 [[1.05,.97,.86],[.55,.74,1.14],[.78,.93,1.21],[.058,.065,.078],[.024,.031,.043]],
 [[1.14,.84,.56],[.55,.68,1],[.62,.81,1.1],[.034,.036,.054],[.016,.019,.024]],
 [[.83,1.00,1.05],[.55,.76,1.26],[1,.73,.53],[.084,.098,.14],[.047,.067,.086]],
 [[1.14,.52,.21],[.48,.65,1.21],[1.1,.64,.36],[.030,.035,.044],[.023,.018,.022]]
];
const baseBytes=1572864*20,filmBytes=25600*16;
function createCore(binary){
 const wasm=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
 const heap=wasm.memory.buffer;
 const body=wasm.rock_ptr(),waterAddr=wasm.water_ptr(),out=wasm.out_ptr(),cmd=wasm.cmd_ptr();
 const planes=new Float32Array(heap,wasm.plane_ptr(),1048576);
 const bytes=new Uint8Array(heap,wasm.plane_ptr(),1048576);
 const packet=new Float32Array(heap,cmd,64);
 let revision=0,filmSerial=0;
 function upload(faces,bases){
  for(let f=0,start=0;f<3;f++){
   let a=faces[f],b=bases[f],size=b.n*b.m;
   const arrays=[b.r,b.g,b.b,b.rough,b.height,a.dx,a.dy,a.ao,b.damage,b.phase,b.spark,b.voids];
   for(let j=0;j<arrays.length;j++){
     const data=arrays[j];(data.BYTES_PER_ELEMENT===4?planes:bytes).set(data);wasm.setPlane(j,start,size)
   }
   start+=size;
  }
  revision++;
 }
 function pack(w){
   planes.set(w.h);planes.set(w.core,25600);planes.set(w.skin,51200);planes.set(w.crack,76800);planes.set(w.glass,102400);
   wasm.packFilm();filmSerial++;
 }
 function packetFor(cam,rig,w,h,scale,cx,cy,active){
   let c=Math.cos(cam.angle),s=Math.sin(cam.angle);if(Math.abs(c)<.00001)c=.00001;if(Math.abs(s)<.00001)s=.00001;
   let a=rig.angle,el=rig.elev*Math.PI/180,pal=palettes[rig.tint];
   packet.set([cx,cy,160/scale,h,c,s,Math.sin(cam.el),Math.cos(cam.el),Math.sign(s),Math.sign(c),0,0,
     w,cam.channel,cam.flat?(cam.repeat?3:1):0,active?1:0,
     Math.sin(a)*Math.cos(el),Math.cos(a)*Math.cos(el),Math.sin(el),.043+rig.size*.006,
     Math.sin(a+1.87)*.915,Math.cos(a+1.87)*.915,.403,0,
     -Math.sin(a+.39)*.938,-Math.cos(a+.39)*.938,.346,0,
     rig.key*.009,rig.fill*.006,rig.rim*.009,Math.pow(2,rig.exposure*.10),
     ...pal[0],0,...pal[1],0,...pal[2],0,...pal[3],0,...pal[4],0,
     rig.gi*.01,rig.glow*.01,1.0,rig.mirror*.01,.5,.5,1,0]);
 }
 return {heap,body,cmd,packet,waterAddr,wasm,out,upload,pack,packetFor,get revision(){return revision},get filmSerial(){return filmSerial}}
}
function cachedGraph(){
 let key='',illum='';
 return function(core){
   const p=core.packet;
   const k=core.revision+':'+(p[15]?core.filmSerial:-1)+':'+(p[14]!==0);
   const l=[p[8],p[9],p[14]!==0,p[16],p[17],p[18],p[19],p[28],p[29],p[30],p[32],p[33],p[36],p[54]].join(',');
   const update=key!==k?2:illum!==l?1:0;
   p[59]=update>1?1:0;key=k;illum=l;return update;
 }
}
