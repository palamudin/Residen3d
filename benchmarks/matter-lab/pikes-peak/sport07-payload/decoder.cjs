const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),{createHash}=require('node:crypto');
const hash=b=>createHash('sha256').update(b).digest('hex');
const m=JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8'));
const base=require('../sport06-payload/decoder.cjs').pp;
if(hash(base)!==m.basePP)throw Error('Sport 06 base hash mismatch');
const parts=[];
for(let i=0;i<m.chunks;i++){
 const raw=fs.readFileSync(path.join(__dirname,'part'+String(i).padStart(2,'0')+'.js'),'utf8').match(/^globalThis\.__sport07Parts\[(\d+)\]="([A-Za-z0-9+/=]+)";\s*$/);
 if(!raw||Number(raw[1])!==i)throw Error('Sport 07 invalid chunk '+i);
 parts.push(Buffer.from(raw[2],'base64'));
}
const packed=Buffer.concat(parts);
if(packed.length!==m.gzipBytes||hash(packed)!==m.gzipSHA256)throw Error('Sport 07 patch hash mismatch');
const lines=base.toString('utf8').split('\n');
for(const [i,j,replacement] of JSON.parse(zlib.gunzipSync(packed)).reverse())lines.splice(i,j-i,...replacement);
const pp=Buffer.from(lines.join('\n')),cr=Buffer.from(pp.toString('utf8').replace('<title>Pikes Peak','<title>Crash Roulette').replace("const rrLanding='home';","const rrLanding='roulette';"));
if(hash(pp)!==m.ppSHA256||hash(cr)!==m.crSHA256)throw Error('Sport 07 markup hash mismatch');
module.exports={pp,cr};
