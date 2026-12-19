const fs=require('node:fs'), src=fs.readFileSync('optics.k','utf8');
const type=t=>({float:'f32',int:'i32',v3:'vec3f',v4:'vec4f'})[t];
const wg=src.replace(/fn (\w+) (\w+)\(([^)]*)\)/g,(_,r,n,a)=>'fn '+n+'('+a.split(',').map(arg=>{let [t,v]=arg.trim().split(' ');return v+':'+type(t)}).join(',')+')->'+type(r))
 .replace(/\b(float|int|v3|v4) (\w+)/g,(_,t,v)=>'var '+v+':'+type(t))
 .replace(/\bV\(/g,'vec3f(').replace(/\broot\(/g,'sqrt(').replace(/\bfloor3\(/g,'floor(');
fs.writeFileSync('mechanics.wgsl',fs.readFileSync('raster.wgsl','utf8').replace('// OPTICAL_KERNEL',wg));
fs.writeFileSync('optics.inc',src.replace(/\bfn /g,'static inline ').replace(/(\d*\.\d+)\b/g,'$1f'));
require('node:child_process').execFileSync(process.env.ZIG||'zig',['cc','-target','wasm32-freestanding','-msimd128','-mbulk-memory','-O3','-ffast-math','-nostdlib','-Wl,--no-entry','-Wl,--export-memory','-Wl,--strip-all','-o','mechanics.wasm','mechanics.c'],{stdio:'inherit'});
