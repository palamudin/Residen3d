const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),{createHash}=require('node:crypto');
const m=JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const parts=[];
for(let i=0;i<m.chunks;i++){
 const s=fs.readFileSync(path.join(__dirname,'part'+String(i).padStart(2,'0')+'.js'),'utf8');
 const raw=s.match(/^globalThis\.__sport06Parts\[(\d+)\]="([A-Za-z0-9+/=]+)";\s*$/);
 if(!raw||Number(raw[1])!==i)throw Error('Sport 06 invalid chunk '+i);
 parts.push(Buffer.from(raw[2],'base64'));
}
const packed=Buffer.concat(parts);
if(packed.length!==m.gzipBytes||hash(packed)!==m.gzipSHA256)throw Error('Sport 06 payload hash mismatch');
const pp=zlib.gunzipSync(packed);
const cr=Buffer.from(pp.toString('utf8').replace('<title>Pikes Peak','<title>Crash Roulette').replace("const rrLanding='home';","const rrLanding='roulette';"));
if(hash(pp)!==m.ppSHA256||hash(cr)!==m.crSHA256)throw Error('Sport 06 markup hash mismatch');
module.exports={pp,cr};
