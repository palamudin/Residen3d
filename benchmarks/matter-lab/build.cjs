// Standalone release. All modules and the worker source are inlined for file:// use.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');
process.chdir(join(__dirname, 'src'));
const read = name => fs.readFileSync(name, 'utf8');
const b64 = name => fs.readFileSync(name).toString('base64');

if (process.argv.includes('--compile')) {
  require('./src/compile.cjs');
  execFileSync(process.env.ZIG || 'zig', [
    'cc', '-target', 'wasm32-freestanding', '-msimd128', '-O3', '-ffast-math',
    '-nostdlib', '-Wl,--no-entry', '-Wl,--export-memory', '-Wl,--strip-all',
    '-o', 'studio.wasm', 'studio.c'
  ], {stdio:'inherit'});
}
const thumbs = [0,1,2,3].map(n => JSON.stringify(b64(n+'.webp'))).join(',');
const engine = ['probe.js','core.js','surface.js','flow.js','render.js'].map(read).join('');
const main = ['resident.js','rig.js','gpu.js'].map(read).join('\n')+'\n'
  + read('init.js').replace('THUMBNAILS', thumbs)
  + read('runtime.js')+'\n'+read('app.js')+read('controls.js')
  + '\nsync();selectTool(0);channel(0);movePanel();build();\n\n';
new Function(engine + '\n' + main);
const output = read('page.html')+'<script id="engine">\n'+engine+'\n</script>\n'
  + '<script type="application/octet-stream" id="wasm">'+b64('studio.wasm')+'</script>\n'
  + '<script id="wgsl" type="text/wgsl">\n'+read('studio.wgsl')+'</script>\n'
  + '<script>\n'+main+'\n</script>\n</body></html>\n';
const target = join(__dirname, 'index.html');
if (process.argv.includes('--check')) {
  if (read(target) !== output) throw Error('The checked-in index.html needs a rebuild');
  console.log('Standalone file matches the sources.');
} else {
  fs.writeFileSync(target,output);
  console.log('Built '+target);
}
