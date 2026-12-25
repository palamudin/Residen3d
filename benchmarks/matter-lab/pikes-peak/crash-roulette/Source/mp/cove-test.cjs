// node cove-test.cjs game.html [webgpu module path]
// Uses the kit's audio harness and Dawn's validation backend, no GPU needed.
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(process.argv[2],'utf8');
async function validate(){
 const {create,globals}=require(process.argv[3]||'webgpu');
 Object.assign(globalThis,globals);
 const gpu=create(['backend=null']), adapter=await gpu.requestAdapter();
 const device=await adapter.requestDevice();
 const code=JSON.parse(html.split('const shader=')[1].split('\n')[0].replace(/;\s*$/,'')).replace('// LOOKUP',html.split('const roadLookupWGSL=`')[1].split('`;')[0]);
 const module=device.createShaderModule({code});
 const diag=await module.getCompilationInfo();
 for(const m of diag.messages)if(m.type==='error')throw Error(m.lineNum+' '+m.message);
 const plant={arrayStride:32,stepMode:'instance',attributes:[{shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x4',offset:16}]};
 const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
 const pine={arrayStride:8,stepMode:'instance',attributes:[{shaderLocation:0,format:'uint32',offset:0},{shaderLocation:1,format:'float32',offset:4}]};
 const grass={arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:0,format:'uint32x4',offset:0}]};
 for(const [v,f,b] of [['precipitationVS','precipitationFS'],['geo','shade',geo],['fineRoad','shade'],['distantTree','shadeCrown',plant],['probeVS','probeFS',plant],['pineVS','pineFS',pine],['grassVS','grassFS',grass],['chipsVS','chipsFS']]){
   await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:v,buffers:b?[b]:[]},fragment:{module,entryPoint:f,targets:[{format:'rgba16float'}]},depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}});
   console.info('OK',v,f);
 }
 device.pushErrorScope('validation');
 const make=new Function(html.slice(html.indexOf('function rrGeometry('),html.indexOf('function rrLite('))+';return rrGeometry')();
 make(device);
 const error=await device.popErrorScope();if(error)throw Error(error.message);
 console.info('OK depth-tested Crash Roulette marker pipeline');
 device.destroy();
}
function audio(){
 const harness=fs.readFileSync(path.join(__dirname,'../../Tests/motor-host.cjs'),'utf8');
 const text=harness.replace('update(3);update(6);await m.engineReady;',`
 env.coating={mode:1};car.wheels=[{x:-1,load:3100,layer:.0016,sweep:0}];
 update(3);update(6);await m.engineReady;
 const wet=m.archWash.gain.value;
 Object.getPrototypeOf(m.master).stop=function(){this.stopped=true};
 for(let i=0;i<7;i++){
  const buffer=m.rouletteLoop(i),x=buffer.getChannelData(0);
  assert.equal(m.rouletteLoop(i),buffer);assert(x.every(Number.isFinite));
  assert(x.reduce((a,b)=>a+b*b,0)>10&&Math.abs(x[0]-x.at(-1))<.15)
 }
 const other={id:2,engine:4,rpm:3600,load:1,pan:-.7,range:15,cut:0};
 m.gridMix([other],.02);const voice=m.rrVoices.get(2);
 assert(voice.gain.gain.value>0&&voice.pan.pan.value<0);
 other.range=14.7;m.gridMix([other],.02);assert(voice.src.playbackRate.value>1);
 other.range=15;m.gridMix([other],.02);assert(voice.src.playbackRate.value<1);
 other.cut=1;other.range=5;m.gridMix([other],.02);assert.equal(voice.src.playbackRate.value,1);
 m.gridMix(null,.02);assert(!m.rrVoices.size&&voice.src.stopped);
 console.info("OK seven cached rival voices, motion pitch, cuts and cleanup");
 assert(wet>0&&m.rainRoof.gain.value>0&&m.washPan.pan.value<0);
 car.wheels[0].x=1;car.wheels[0].sweep=.87;update(6);
 assert(m.archWash.gain.value<wet&&m.washPan.pan.value>0);
 car.wheels[0].lost=true;update(6);
 assert.equal(m.archWash.gain.value,0);
 car.wheels[0].lost=false;car.grounded=0;update(6);
 assert.equal(m.archWash.gain.value,0);
 car.grounded=4;
 for(const mode of [0,3,5,6]){
   env.coating.mode=mode;update(6);
   assert.equal(m.archWash.gain.value,0);assert.equal(m.rainRoof.gain.value,0)
 }
 env.coating.mode=4;update(6);assert(m.archWash.gain.value>0&&m.rainRoof.gain.value===0);
 env.coating.mode=0;car.wheels=[];update(6);
 console.info('OK dry, rain, mud, snow, ice and lost contact');
 `);
 if(text===harness)throw Error('Audio test hook missing');
 Function('require',text)(require);
}
validate().then(audio).catch(e=>{console.error(e);process.exit(1)});
