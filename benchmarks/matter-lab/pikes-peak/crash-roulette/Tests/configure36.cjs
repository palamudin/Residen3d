// node configure36.cjs Crash-Roulette.html
// Exercise the shipped WebGPU configure() with a mock device. No GPU required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2] || 'Crash-Roulette.html', 'utf8');
const start = html.indexOf('let roadScale=1;');
const end = html.indexOf('const skyJobs=', start);
assert(start >= 0 && end > start, 'Could not locate WebGPU configure()');
const source = html.slice(start, end) + '\nconfigure';

for (const road of [2, 3]) {
  test(`road detail ${road} resizes the cache independently of plume density`, () => {
    const textures = [], writes = [], links = [];
    function texture() {
      return { view: {}, destroyed: false,
        createView() { return this.view; },
        destroy() { this.destroyed = true; }
      };
    }
    const original = texture();
    const ctx = {
      shadowSide: 2048, packedGrid: false, skyTable: [[512]], skySize: [512],
      cache: original, bindings: [], mirrorView: null, relinkLab24() {},
      T: { TEXTURE_BINDING: 4, STORAGE_BINDING: 8 },
      d: { createTexture(spec) {
        textures.push({ ...spec, size: [...spec.size] });
        return texture();
      } },
      refresh: { link(cache, scale) { links.push([cache, scale]); } },
      constants: 'main', rearConstants: 'rear', hubOffset: 64,
      q: { writeBuffer(buffer, offset, data) { writes.push([buffer, offset, [...data]]); } }
    };
    for (const name of ['skyg', 'scene', 'grove', 'fine', 'bedFace', 'roadOnly22',
      'bedOnly22', 'road24', 'bed24', 'castCar', 'chips', 'glass', 'probe',
      'groundCover', 'grass', 'integrateSky', 'pines']) ctx[name] = { link() {} };

    const configure = vm.runInNewContext(source, ctx);
    const settings = { shadow: 2048, sky: 0, road, plumeAO: 1, plumeTint: 2, plumeHigh: 3 };
    for (const [plumeDensity, density] of [1, .75, 1.25, 1.6].entries()) {
      const g = { ...settings, plumeDensity };
      configure(g, false);
      configure(g, false); // Identical settings should also reuse the uniform data.
      const optics = [density, .07, 2, 2.5].map(Math.fround);
      assert.deepEqual(writes.splice(0), [['main', 400, optics], ['rear', 400, optics]]);
    }
    assert.equal(original.destroyed, true);
    assert.deepEqual(textures, [{
      size: [2048, road === 3 ? 8192 : 4096, 2], format: 'rgba16float', usage: 12
    }]);
    assert.equal(ctx.bindings[13], ctx.cache.view);
    assert.equal(links.length, 1);
    assert.equal(links[0][0], ctx.cache);
    assert.equal(links[0][1], road);
  });
}
