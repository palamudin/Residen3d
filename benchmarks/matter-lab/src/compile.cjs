const fs=require('fs'),file=x=>fs.readFileSync(x,'utf8');
const code=file('studio.k');
function type(x){return ({float:'f32',int:'i32',v4:'vec4f',v3:'vec3f',v2:'vec2f'})[x]||x}
let wg=code.replace(/fn (\w+) (\w+)\(([^)]*)\)/g,(_,r,n,a)=>'fn '+n+'('+a.split(',').map(k=>{const [t,v]=k.trim().split(' ');return v+':'+type(t)}).join(',')+')'+(r==='void'?'':'->'+type(r)))
.replace(/\b(float|int|v[234]|Rock|Cell) ([a-zA-Z0-9_]+)/g,(_,t,v)=>'var '+v+':'+type(t))
.replace(/\b(V|P|Q|inversesqrt|sqrt[13]|clamp1|pow1)\(/g,(_,t)=>({V:'vec3f',P:'vec2f',Q:'vec4f',inversesqrt:'inverseSqrt',sqrt1:'sqrt',sqrt3:'sqrt',pow1:'pow',clamp1:'clamp'})[t]+'(');
fs.writeFileSync('studio.wgsl',[file('premise.wgsl'),wg,file('suf.wgsl')].join('\n'));
let cc=code.replace(/\bfn /g,'static inline ').replace(/\b(\d+\.\d+)\b/g,'$1f');
fs.writeFileSync('studio.c',[file('premise.c'),cc,file('suf.c')].join('\n'));
