const fs=require('node:fs');
const run=require('node:child_process').execFileSync;
const src=fs.readFileSync('ground.k','utf8');
const type=t=>({float:'f32',int:'i32',uint:'u32',v3:'vec3f',v4:'vec4f'})[t];
const wg=src.replace(/fn (\w+) (\w+)\(([^)]*)\)/g,(_,r,n,a)=>'fn '+n+'('+a.split(',').map(arg=>{let [t,v]=arg.trim().split(' ');return v+':'+type(t)}).join(',')+')->'+type(r))
 .replace(/\b(float|int|uint|v3|v4) (\w+)/g,(_,t,v)=>'var '+v+':'+type(t))
 .replace(/\bV\(/g,'vec3f(').replace(/\bsqrt3\(/g,'sqrt(');
fs.writeFileSync('terrain.wgsl',fs.readFileSync('ground.wgsl','utf8').replace('// SHADING',wg));
fs.writeFileSync('earth.inc',src.replace(/\bfn /g,'static inline ').replace(/(\d*\.\d+)\b/g,'$1f'));
run(process.env.ZIG||'zig',['cc','-target','wasm32-freestanding','-msimd128','-mbulk-memory','-O3','-ffast-math','-nostdlib','-Wl,--no-entry','-Wl,--export-memory','-Wl,--strip-all','-o','ground.wasm','ground.c'],{stdio:'inherit'});
