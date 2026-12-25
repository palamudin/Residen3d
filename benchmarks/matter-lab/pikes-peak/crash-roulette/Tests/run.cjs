'use strict';
const {spawnSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const root=path.dirname(__dirname),game=path.join(root,'Pikes-Peak-Residen3d.html');
if(crypto.createHash('sha256').update(fs.readFileSync(game)).digest('hex')!==fs.readFileSync(path.join(root,'SHA256.txt'),'utf8').split(' ')[0])
 throw Error('Use the matching game file for this test suite');
function run(script,args=[game],env={}){
 console.log('\n'+script,args.slice(1).join(' '));
 const p=spawnSync(process.execPath,[path.join(__dirname,script+'.cjs'),...args],{cwd:root,stdio:'inherit',env:{...process.env,...env}});
 if(p.error)throw p.error;if(p.status!==0)process.exit(p.status||1)
}
run('drive-test',[game,path.join(__dirname,'smoke.cjs')]);
run('options-test',[game,path.join(__dirname,'smoke.cjs')]);
for(const t of ['projection-test','verge-test','rocks-test','camera-test','rollview-test','fall-test','folds-test','hubs-test','rims-test','contact-test','contactart-test','contactmap-test','patchtrail-test','layers-test','undulations-test','road-reaches','parts-test','manual-test','tyre-test','rubber-test','motor-test','motor-host','motor-pass','engine-ui','box-sync','powertrain','rally-exit','gearbox-test','gear-audio','mesh-test','peerlink-test','room-test','contacts-test','impact','tiles-test','server-test'])run(t);
if(process.argv.includes('--full')||process.argv.includes('--studio')){
 for(const test of ['title-test','promo-test'])run(test,[game,path.join(__dirname,'smoke.cjs')]);
}
if(process.argv.includes('--full')){
 run('descent-test');
 run('sprint',[root]);run('sprint',[root,'--eight']);
 run('client-test',[game],{LOCAL:'0'});run('client-test',[game],{LOCAL:'1'});
 run('Renderer/wake');run('Renderer/draw');run('Renderer/draw',[game,'?inspect&impact=tear']);run('Renderer/draw',[game,'?inspect&impact=contact']);run('Renderer/lite',[game,'?lite&s=688']);run('Renderer/lite',[game,'?lite&weather=mud&s=688']);
 run('smoke',[game,'?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=Apex&scale=100&resident=1&workers=6'],{HZ:'480'});
}
console.log('All selected checks passed');
