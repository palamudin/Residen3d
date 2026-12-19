// Offline map baker. Uses the same simulation and pixel routines as the studio.
// Run with Node.js 24. No browser, third-party modules or GPU required.
const fs = require('node:fs');
const path = require('node:path');
const {deflateSync, crc32} = require('node:zlib');
const input = process.argv.slice(2);
const [name='all', seedArg='218', sizeArg='1024', stepsArg='0'] = input;
const seed = Number(seedArg), n = Number(sizeArg), lavaSteps = Number(stepsArg);
const usage = 'node bake.cjs [all|granite|basalt|porphyry|lava] [seed] [512|1024|2048] [lavaSteps]';
if (name === '--help') { console.log(usage); process.exit(0); }
if (typeof crc32 !== 'function') throw Error('Use Node.js 24 for the offline baker.');

const modules = ['probe', 'core', 'surface', 'flow', 'render'].map(f =>
  fs.readFileSync(path.join(__dirname,'src',f+'.js'),'utf8'));
const api = new Function(modules.join('\n') + '\nreturn {recipes,paths,grow,fields,film,surface,channels,pixels,W,Z};')();
const chosen = api.recipes.map((recipe, mat) => ({...recipe, mat}))
  .filter(recipe => name === 'all' || recipe.name.toLowerCase() === name.toLowerCase());
if (!chosen.length || input.length > 4 || !Number.isInteger(seed) || seed < 0 || seed > 999999 ||
    ![512,1024,2048].includes(n) || !Number.isSafeInteger(lavaSteps) || lavaSteps < 0 ||
    (lavaSteps && !chosen.some(r => r.name === 'Lava'))) {
  console.error(usage);
  process.exit(2);
}

function uint32(v) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(v);
  return bytes;
}
function chunk(tag, data) {
  const body = Buffer.concat([Buffer.from(tag), data]);
  return Buffer.concat([uint32(data.length), body, uint32(crc32(body))]);
}
function png(rgba, srgb) {
  // RGB8. The lab's packed pixel format has red in the least significant byte.
  const rows = Buffer.alloc(n*(1+n*3));
  for (let y=0, i=0, k=0; y<n; y++) {
    rows[k++] = 0;
    for (let x=0; x<n; x++,i++) {
      const p = rgba[i];
      rows[k++] = p & 255;
      rows[k++] = (p >>> 8) & 255;
      rows[k++] = (p >>> 16) & 255;
    }
  }
  const header = Buffer.concat([uint32(n), uint32(n), Buffer.from([8,2,0,0,0])]);
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',header),
    ...(srgb ? [chunk('sRGB',Buffer.from([0]))] : []),
    chunk('IDAT',deflateSync(rows)), chunk('IEND',Buffer.alloc(0))
  ]);
}

for (const recipe of chosen) {
  const cfg = {...recipe, seed, cut:0, binding:100, cooling:48};
  const steps = cfg.heat ? lavaSteps : 0;
  const dir = path.join(__dirname,'materials',[cfg.name, seed, n, 's'+steps].join('-'));
  fs.mkdirSync(dir, {recursive:true});
  const volume = api.grow(cfg);
  const layer = api.film(cfg,volume);
  for (let i=0; i<steps; i++) layer.step(cfg.heat, cfg.slope, cfg.cooling);
  const face = api.surface(api.fields(volume,cfg,n,false)[0], cfg.heat ? layer : null, 0);
  const maps = {};
  for (const ch of [1,2,3,4,9,5]) {
    const file = api.channels[ch].replace(' ','')+'.png';
    const srgb = ch === 1 || ch === 5;
    fs.writeFileSync(path.join(dir,file), png(api.pixels(face,ch),srgb));
    maps[file] = srgb ? 'sRGB' : 'linear';
  }
  const manifest = {
    model:'Matter Lab Studio 0.2', ...cfg, resolution:n, grids:[api.W,api.W,api.Z],
    history:api.paths[cfg.path], surface:layer.stats(), maps,
    normal:'Tangent space +Y', height:'cell units = (red / 255) * 6 - 3'
  };
  fs.writeFileSync(path.join(dir,'Material.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(dir);
}
