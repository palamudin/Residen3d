'use strict';
// node mp/plates.cjs <trusted Pikes Peak · Residen3d HTML> <output.png>
// Requires Node 22+ with sharp and @napi-rs/canvas. Runs the game's Lite renderer offscreen.
globalThis.require=require;const fs = require('node:fs'), z = require('node:zlib');
const {Image,createCanvas,Path2D,ImageData} = require('@napi-rs/canvas');
const html = fs.readFileSync(process.argv[2] || 'mp/Pikes-Peak-Residen3d.html','utf8');
const src = html.split('<script>')[1].split('</script>')[0];
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i);
 if(i<0||j<0)throw Error('Game version mismatch: '+a);
 return src.slice(i,j)
}
const root = src.slice(0,src.indexOf('const loadSplit=titleWipe();'));
const photo = part('function photograph(promo=false,title=false)',"$('openPhoto').onclick=photograph;");
const composite = part('function composite(){\n  if(!pair)return;','function process(){');
const quadrants = part("if(mode==='four'){\n    pair=",'}else if(mode===\'road\')')+'}';
Object.assign(globalThis,{encodePlate:(image,g,m)=>{
 const k=[4,5,0,1].indexOf(m);
 const name='mp/plate'+k;
 const bytes=image.toBuffer('image/png');
 const render=require('sharp')(bytes);
 render.avif({quality:Number(process.env.QUALITY||49),effort:4}).toFile(name+'.avif').then(out=>console.log(k,out.size)).catch(e=>{throw e});
},document:{createElement:()=>createCanvas(1,1)},Image,ImageData,Path2D,
 window:globalThis,requestAnimationFrame:fn=>setImmediate(fn),devicePixelRatio:1,innerWidth:2048,innerHeight:1152,createCanvas});
const boot = new Function(root+';return {packed,run:async function(assets){\n'+photo+composite+ `
 await prepareDriveAssets(assets,()=>{});
 const screen=createCanvas(2048,1152),plate=createCanvas(screen.width,screen.height);
 const renderer=await makeLite(screen,assets,liteURL),ctx=plate.getContext('2d');
 const race={},ready=true,home=false,selecting=false,examining=false,pace={},car=new Car(),
   cam={air:1,exposure:1},gravel=false,context=null,hasGPU=false;
 let paused=true,pair;
 const noop=()=>{},controlsOff=noop,flightUI=noop,updateMotor=noop,lookingBack=()=>false,
   $=()=>({hidden:true,style:{}}),split={guides:noop,point:[.5,.5]},weather=x=>x,zones=fourDefault;
 const photo={open(live){
  const lens={...live.cam,photo:true,photoGravel:live.gravel},mode='four';
  function frame(g,_develop,m){
   const image=createCanvas(live.w,live.h);
   surfaceFrame(live,lens,g,m,image.getContext('2d'));
   encodePlate(image,g,m);return image
  }
  `+quadrants+`
  composite()
 }};
 photograph(true);
 return plate.toBuffer('image/png')
}}`)();
const assets=Object.fromEntries(Object.entries(boot.packed).map(([k,b])=>[k,new Uint8Array(z.gunzipSync(Buffer.from(b,'base64')))]));
boot.run(assets).then(png=>{
 fs.writeFileSync(process.argv[3]||'mp/promo-shot.png',png);console.log('Lite 2048 × 1152',png.length,'bytes')
}).catch(e=>{console.error(e.stack);process.exitCode=1});
