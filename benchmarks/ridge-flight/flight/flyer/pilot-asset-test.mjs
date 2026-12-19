// Source contract only: the actual decoded textures and render are exercised in the browser.
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AnimationMixer,Vector3} from 'three';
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
