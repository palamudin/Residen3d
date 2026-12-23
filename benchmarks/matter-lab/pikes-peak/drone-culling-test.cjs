// Run the production draw-set selection with synthetic tile bounds.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/source/renderer.js','utf8');
const block=src.slice(src.indexOf('  function visible(a,limit){'),src.indexOf('  if(plan.mode){'));
assert(block.includes('function drawSet(pass)'));
const run=new Function('height','drone','angle','station','inLens',`
 const eye=[0,height,0],cam={drone,mode:2},car={s:station},rearPass=false;
 const vp=[],rigCam={inCar:false},fr={setFromProjectionMatrix(){},intersectsSphere(){return inLens}};
 const scene={use(){}},fine=scene,chips=scene,grove=scene,grass=scene,groundCover=scene;
 const patch={length:2709504},fineIndex={},meadow={},g={forest:true},treeDistance=154;
 let drawCount=0,covered=0,grassDraws=0,aerial;
 const pines={draw(...args){aerial=args[6];return 0}},vehicle={draw(){}};
 const at=(cat,r,n)=>({x:0,y:0,z:0,cat,start:0,r,n});
 const terrain={list:[at(0,420,3),at(1,66,6),at(2,112,9)]};
 const forest={list:[at(0,300,1)]};
 const ids=[];
 const pass={setVertexBuffer(){},setIndexBuffer(){},drawIndexed(n){ids.push(n)},draw(){},drawIndexedIndirect(){}};
 ${block}
 drawSet(pass);
 return {ids,covered,aerial};
`);
const sample=(h,drone=true,fov=60,s=48,inside=true)=>run(h,drone,Math.tan(fov*Math.PI/360),s,inside);
// A low view retains the displaced mesh. A longer lens holds it farther.
assert.deepEqual(sample(10).ids,[3,9,2709504]);
assert.deepEqual(sample(225).ids,[3,6,9]);
assert.deepEqual(sample(225,true,24).ids,[3,9,2709504]);
assert.deepEqual(sample(10,true,60,900).ids,[3,6,9]);
assert.deepEqual(sample(1300),{ids:[3,6],covered:1,aerial:true});
assert.deepEqual(sample(2400),{ids:[3,6],covered:1,aerial:true});
assert.deepEqual(sample(1300,false),{ids:[3],covered:1,aerial:false});
assert.equal(sample(2400,false).covered,0);
assert.deepEqual(sample(5400),{ids:[],covered:0,aerial:true});
assert.deepEqual(sample(10,true,60,48,false),{ids:[],covered:0,aerial:true});
console.log('Drone road continuity, fine ribbon range, forest handoff, horizon and frustum passed.');
