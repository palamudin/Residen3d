// Source contract only: the actual decoded textures and render are exercised in the browser.
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AnimationMixer,Triangle,Vector3} from 'three';
import assert from 'node:assert/strict';
globalThis.self=globalThis;
const decoded=[];
globalThis.createImageBitmap=async blob=>{
 const data=Buffer.from(await blob.arrayBuffer());
 assert(data.length>1000);
 if(blob.type==='image/png') assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
 else assert.equal(data.toString('hex',0,2),'ffd8');
 decoded.push([blob.type,data.length]); return {width:512,height:512,close(){}};
};
const data=readFileSync(new URL('./pilot-low.glb',import.meta.url));
const gltf=await new Promise((ok,err)=>new GLTFLoader().parse(Uint8Array.from(data).buffer,'',ok,err));
const body=gltf.scene.getObjectByName('PilotSuitBody'),head=gltf.scene.getObjectByName('PilotHeadExternal');
assert(body.isSkinnedMesh&&head.isSkinnedMesh);
assert.equal((body.geometry.index.count+head.geometry.index.count)/3,28246);
assert(body.material.map&&body.material.normalMap&&body.material.roughnessMap&&body.material.metalnessMap);
import {pilotCollar} from './pilot-collar.mjs';
import {PILOT_EYE,PILOT_SKULL,PILOT_NECK,mountPilotEye} from '../pilot-eye.mjs';
import {quaternion} from '../controller.mjs';
const mixer=new AnimationMixer(gltf.scene),clip=gltf.animations[0];
assert.equal(clip.name,'PilotFlight');assert.equal(clip.duration,3);
const action=mixer.clipAction(clip);action.play();
const position=n=>gltf.scene.getObjectByName(n).getWorldPosition(new Vector3());
const spans=[];
for (const t of [0,1,2]) {
 mixer.setTime(t);gltf.scene.updateMatrixWorld(true);
 spans.push(position('DEF-handL').distanceTo(position('DEF-handR')));
 for (const o of [body,head]) {
  const v=new Vector3();const w=o.geometry.attributes.skinWeight;
  for(let i=0;i<w.count;i++){
   assert(Math.abs(1-w.getX(i)-w.getY(i)-w.getZ(i)-w.getW(i))<2e-6);
   o.getVertexPosition(i,v);assert(Number.isFinite(v.x+v.y+v.z));
  }
 }
 assert(position('PilotEye').length()>1.4);
 assert(position('PilotEye').z<0); assert(position('PilotBooster_L').x<0&&position('PilotBooster_R').x>0);
}
assert(spans[1]<spans[0]*.8&&spans[2]>spans[0]);
head.visible=false; assert(body.visible);
assert.equal(body.skeleton.bones.length,22);
assert.equal(decoded.length,3);

mixer.setTime(0);gltf.scene.updateMatrixWorld(true);
const collar=pilotCollar(body);
assert.equal(collar.caps.length,3);
for(const cap of collar.caps){
  assert.equal(cap.triangles.length,cap.vertices.length-2);
  const count=new Map(),edge=(a,b)=>a<b?a+'/'+b:b+'/'+a;
  for(const [a,b,c] of cap.triangles)for(const [i,j] of [[a,b],[b,c],[c,a]]){
    const k=edge(i,j);count.set(k,(count.get(k)??0)+1);
  }
  for(let i=0;i<cap.vertices.length;i++)assert.equal(count.get(edge(i,(i+1)%cap.vertices.length)),1);
  assert.equal([...count.values()].filter(n=>n===1).length,cap.vertices.length);
}
for(const [marker,fit] of [['PilotEye',PILOT_EYE],['DEF-head',PILOT_SKULL],['DEF-neck',PILOT_NECK]]){
  assert(position(marker).distanceTo(new Vector3(...fit))<.00001);
}
const neutral=[0,0,0,1],tri=new Triangle(),closest=new Vector3();
for(let k=0;k<7;k++){
  mixer.setTime(k/2);gltf.scene.updateMatrixWorld(true);
  const verts=Array.from({length:body.geometry.attributes.position.count},(_,i)=>body.localToWorld(body.getVertexPosition(i,new Vector3())));
  const index=body.geometry.index.array;
  for(const [airborne,yaw,pitch] of [[true,0,0],[true,-2.74,-1],[true,2.74,-1],[true,0,-1.44],
    [false,-1.65,-1],[false,1.65,-1]]){
    // World-heading then local neck pitch. Return to upright model space.
    const [,,,c]=quaternion(yaw,0,0),b=Math.sin(yaw*.5),[s,,,d]=quaternion(0,pitch,0);
    const head=[c*s,b*d,-b*s,c*d];
    const pose=mountPilotEye([0,0,0],neutral,neutral,head,airborne);
    const eye=new Vector3(...pose.eye).sub(new Vector3(...pose.modelOrigin));
    if(airborne)eye.set(eye.x,-eye.z,eye.y);
    const check=(a,b,c)=>{
      tri.set(verts[a],verts[b],verts[c]);tri.closestPointToPoint(eye,closest);
      assert.ok(eye.distanceToSquared(closest)>(airborne?.066:.043)**2,'First-person eye is too close to the suit');
    };
    for(let i=0;i<index.length;i+=3)check(index[i],index[i+1],index[i+2]);
    for(const cap of collar.caps)for(const t of cap.triangles)check(...t.map(i=>cap.vertices[i]));
  }
}
