// Node 24. Run from the kit root. No public matchmaking or hardware required.
const {spawnSync}=require('node:child_process'),P=require('node:path'),fs=require('node:fs');
const root=P.dirname(__dirname),game=P.join(root,'Pikes-Peak-Residen3d.html');
const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(game)).digest('hex');
if(hash!==fs.readFileSync(P.join(root,'SHA256.txt'),'utf8').split(' ')[0])throw Error('HTML and tests are from different releases');
function run(test,args=[],env={}){
 console.log('\n'+test,...args,...Object.keys(env));
 const cmd=spawnSync(process.execPath,[P.resolve(__dirname,test+'.cjs'),game,...args],{cwd:root,env:{...process.env,...env},stdio:'inherit'});
 if(cmd.error)throw cmd.error;if(cmd.status!==0)process.exit(cmd.status||1)
}
console.log('Crash Roulette',hash);
run('fronts');run('matchups');run('aero');run('local-impact');run('rollout');run('roulette-cues');
run('roulette-sectors');run('roulette-bots');run('roulette-director');run('../Source/mp/cove-repair-test');
run('terminals');run('impacts');run('roulette-link');run('roulette-link',[],{LOCAL_RACE:'1'});
run('roulette-renderer');run('roulette-renderer',['lite']);run('roulette-heat');run('roulette-room');
console.log('All Crash Roulette checks passed');
