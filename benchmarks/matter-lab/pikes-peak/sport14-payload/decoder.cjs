const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),{createHash}=require('node:crypto');
const hash=b=>createHash('sha256').update(b).digest('hex');
const m=JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8'));
const base=require('../sport13-payload/decoder.cjs').pp;
if(hash(base)!==m.basePP)throw Error('GT 13 base hash mismatch');
const parts=[];
for(let i=0;i<m.chunks;i++){
 const raw=fs.readFileSync(path.join(__dirname,'part'+String(i).padStart(2,'0')+'.js'),'utf8').match(/^globalThis\.__sport14Parts\[(\d+)\]="([A-Za-z0-9+/=]+)";\s*$/);
 if(!raw||Number(raw[1])!==i)throw Error('GT 14 invalid chunk '+i);
 parts.push(Buffer.from(raw[2],'base64'));
}
const packed=Buffer.concat(parts);
if(packed.length!==m.gzipBytes||hash(packed)!==m.gzipSHA256)throw Error('GT 14 patch hash mismatch');
const lines=base.toString('utf8').split('\n');
const update=JSON.parse(zlib.gunzipSync(packed));
const atlasLine=lines.findIndex(l=>l.startsWith('const liteURLs='));
if(atlasLine<0)throw Error('Missing vehicle atlas');
const atlas=JSON.parse(lines[atlasLine].slice('const liteURLs='.length,-1));
for(const [k,url] of Object.entries(update.atlases))atlas[+k]=url;
lines[atlasLine]='const liteURLs='+JSON.stringify(atlas)+';';
for(const [i,j,replacement] of update.patch.reverse())lines.splice(i,j-i,...replacement);
const pp=Buffer.from(lines.join('\n')),cr=Buffer.from(pp.toString('utf8').replace('<title>Pikes Peak','<title>Crash Roulette').replace("const rrLanding='home';","const rrLanding='roulette';"));
if(hash(pp)!==m.ppSHA256||hash(cr)!==m.crSHA256)throw Error('GT 14 markup hash mismatch');
module.exports={pp,cr};
