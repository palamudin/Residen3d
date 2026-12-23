// node sky-test.cjs [optional tightly packed RGBA16F dome readback]
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=f=>fs.readFileSync(__dirname+'/source/'+f,'utf8');
const renderer=source('renderer.js'),sky=source('clouds.wgsl'),main=source('main.wgsl');
const sizes=JSON.parse(renderer.match(/const skyTable=(\[[^;]+\]);/)[1]);
const {rig,lens,cross3,dot3,END}=new Function(
 source('route.js')+'\n'+source('world.js').split('const preGrid')[0]+'\n'+renderer+
 '\nfunction ground(){return -10000} return {rig,lens,cross3,dot3,END}')();

// Screen coordinates increase downwards. Test the inverse projection
// used for the sky, dust and indirect light, including inverted mounts.
let rays=0;
for(let n=0;n<128;n++){
 const car={s:END*n/127,yaw:n*.87,roll:n*.2,pitch:n*.1,speed:55,x:0,impact:0,
  structure:{hubs:new Float32Array(12)}};
 for(let m=0;m<10;m++){
  const cam={mode:m%8,mirror:m===8,rear:m>=8};
  const {eye,aim,right,top,angle}=rig(car,cam,true,n);
  assert(Math.abs(1+dot3(cross3(right,top),aim))<1e-9);
  const scale=cam.mirror?.41:angle,aspect=cam.mirror?544/224:3940/2065;
  const vp=lens(eye,aim,right,top,1/(scale*aspect),1/scale);
  for(const x of [-1,0,1])for(const y of [-1,0,1]){
   const ray=aim.map((a,i)=>a+scale*(aspect*x*right[i]-y*top[i]));
   const clip=j=>ray[0]*vp[j]+ray[1]*vp[4+j]+ray[2]*vp[8+j];
   assert(Math.hypot(clip(0)/clip(3)-x,clip(1)/clip(3)+y)<1e-6);
   rays++;
  }
 }
}
// The cached bake must not depend on the current camera or time.
// The moving lookup is reserved for the cloud layer.
assert.doesNotMatch(sky,/C\.(eye|aim|right|up)\b|C\.beam\.w/);
const shade=main.slice(main.indexOf('fn skyCol('),main.indexOf('fn worldRay('));
assert.match(shade,/dot\(ray,\s*C\.sun\.xyz\)/);
assert.match(shade,/domeUV\(d,false\)/);
assert.match(shade,/domeUV\(incident,true\)/);
for(const [,height] of sizes){
 const strip=height/8;
 assert(Number.isInteger(strip)&&strip>5);
 for(const [first,end] of [[4,strip],[strip,height]]){
  // Round-trip every row through the nonlinear elevation mapping.
  // Both endpoints must sample a texel centre inside this strip.
  for(let i=first;i<end;i++){
   const q=3*(i-first)/(end-first-1)-1;
   const y=(2*q+Math.sqrt(5-q*q))/5,r=2*y-q;
   const row=first+.5+(2*y+1-r)*(end-first-1)/3;
   assert(Math.abs(row-i-.5)<1e-9 && Math.abs(y*y+r*r-1)<1e-9);
  }
 }
}
console.log(rays,'camera rays and',sizes.length,'dome layouts passed.');
if(process.argv[2]){
 const data=fs.readFileSync(process.argv[2]);
 const [w,h]=sizes.find(([x,y])=>8*x*y===data.length)||[];
 assert(w&&h,'Expected a standard dome resolution without row padding');
 let clear=0,dense=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=(y*w+x)*8;
  for(let c=0;c<8;c+=2)assert((data.readUInt16LE(p+c)&0x7c00)!==0x7c00);
  const alpha=data.readUInt16LE(p+6);
  if(y<4)assert(data.readUInt16LE(p+2)>0,'No range depth');
  else if(y<h/8)assert.equal(alpha,0x3c00,'Clear-sky opacity');
  else {
   assert(alpha<=0x3c00,'Invalid cloud opacity');
   if(alpha===0)clear++;
   if(alpha>0x3800)dense++;
  }
 }
 assert(clear>0&&dense>0);
 console.log(w,h,'finite dome, clear and dense cloud texels',clear,dense);
}
