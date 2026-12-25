'use strict';
// Exercise real packing code and Lite mesh transform for four film poses.
// No GPU or browser is required. The SW rasterizer and the GPU packet
// receive the same artificial rotating wheel to reveal axis swaps.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
function part(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)}
const queue=[],local={},mirror={},peer={},offset=344*4;
const q={writeBuffer(dest,i,data){assert.equal(i,offset);assert(data.every(Number.isFinite));queue.push([dest,data.slice()])}};
const create=()=>({hubMask:0,wheels:Array.from({length:4},(_,i)=>({x:i%2?.791:-.791,z:i<2?1.365:-1.365,
 angle:0,compression:0,spin:36,steer:0,knuckle:[0,0,0]})),fragments:[]});
const pose=(c,i)=>c.fragments[i];
const upload=new Function('q','looseWheelPose','hubOffset',part(' const corners=new Float32Array(64)',' function peerBlock()')+'\nreturn uploadCorners')(q,pose,offset);
const frame=()=>new Float32Array(280).fill(1);
const a=create(),b=create();
upload(a,frame(),local,mirror);assert.equal(queue.length,0);
const almost=(x,y)=>assert(Math.abs(x-y)<.0001,`${x} vs ${y}`);
for(let i=0;i<4;i++){
 const w=a.wheels[i],j=16*i,k=116+4*i;
 Object.assign(w,{hubDamage:.7,camberBias:.52,knuckle:[.08,.09,-.17],bendAngle:1.345});
 const f=frame();upload(a,f,local,mirror);
 const pack=queue.at(-1)[1];
 assert.equal(pack[j+3],0);almost(pack[j+7],.52);almost(pack[j+11],.7);almost(pack[j+15],1.345);
 almost(f[k],1.08);almost(f[k+1],1.09);almost(f[k+2],.83);
 a.hubMask|=1<<i;w.lost=true;
 upload(a,f,local,mirror);assert.equal(queue.at(-1)[1][j+3],2);assert.equal(f[k+3],0);assert.equal(f[172+i],0);
 a.fragments[i]={center:[i,2,4],right:[0,0,1],up:[1,0,0],forward:[0,-1,0]};
 upload(a,frame(),local,mirror);
 const packet=queue.at(-1)[1];assert.deepEqual(packet,queue.at(-2)[1]);
 assert.deepEqual([...packet.slice(j,j+7)],[i,2,4,1,0,0,1]);
 assert.deepEqual([...packet.slice(j+8,j+11)],[1,0,0]);
 assert.deepEqual([...packet.slice(j+12,j+15)],[0,-1,0]);
}
const n=queue.length;upload(b,frame(),peer);assert.equal(n,queue.length);
upload(b,frame(),local,null);assert.equal(queue.length,n+1);assert(queue.at(-1)[1].every(x=>!x));
upload(b,frame(),local,mirror);assert.equal(queue.length,n+2);assert.equal(queue.at(-1)[0],mirror);
upload(b,frame(),local,mirror);assert.equal(queue.length,n+2);
const light=part('  const wheels=car.wheels.map((w,j)=>{','   const z=tz+vz[0]*a+vz[1]*b+vz[2]*c;');
const lite=new Function('car','v','looseWheelPose',`
 const hubs=null,cam={},p=[0,0,0],local=q=>q,Vsub=(a,b)=>a.map((x,i)=>x-b[i]),clip=[];
 ${light}
 return [a,b,c,nx,ny,nz];
 }
 return clip[6]===32?null:'bad'`);
for(let i=0;i<4;i++){
 const w=a.wheels[i],vert=[w.x,.6,w.z,0,0,1,0,0,0,10+8*(i+1)];
 assert.deepEqual(lite(a,vert,pose),[i+.25,2,4,0,-1,0]);
 assert.equal(lite(a,vert,()=>null),null);
 const h=b.wheels[i];h.camberBias=Math.PI/6;
 const v=lite(b,vert,pose);almost(v[0],h.x+.125);almost(v[1],.348+.25*Math.cos(h.camberBias));
}
console.log('PASS. Four corners, dent angle, camber, pose axes, direct/mirror packets, hidden wheel, isolated peers and reset. CPU packing + Lite, no GPU timing.');
