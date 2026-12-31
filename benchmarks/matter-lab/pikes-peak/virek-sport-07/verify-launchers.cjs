const fs=require('fs'),vm=require('vm'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const mf=require('./release-payload/manifest.json');
async function go(name,dirname,want){
 const source=fs.readFileSync(name,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
 let promise;
 const ctx={Blob,Response,DecompressionStream,TextEncoder,Uint8Array,atob,crypto:crypto.webcrypto,
  document:{getElementById:()=>({set textContent(v){throw Error(v)}}),createElement:()=>({remove(){}}),head:{append(t){try{vm.runInContext(fs.readFileSync(path.resolve(dirname,t.src),'utf8'),context);t.onload()}catch(e){console.error(e);t.onerror()}}},open(){},write(s){assert.equal(crypto.createHash('sha256').update(s).digest('hex'),want);promise=s.length},close(){}}};
 const context=vm.createContext(ctx);await vm.runInContext(source,context);assert.ok(promise>19000000);console.log(name,'exact HTML',promise)
}
(async()=>{await go('repo-index.html','repo-check',mf.ppSHA256);await go('repo-cr.html','repo-check/crash-roulette',mf.crSHA256);await go('repo-pp-copy.html','repo-check/crash-roulette',mf.ppSHA256)})().catch(e=>{console.error(e);process.exit(1)})
