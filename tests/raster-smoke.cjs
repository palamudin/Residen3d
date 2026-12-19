// Run from the repository root with Playwright and Chrome installed. No web server or CDN needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

async function smoke() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1097, height: 859 } }); // partial 64 px tiles
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) errors.push(m.text());
    });
    await page.route('**/*', route => route.request().url() === 'http://localhost/'
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync('dist/index.html') })
      : route.abort());
    await page.goto('http://localhost/');
    await page.waitForFunction(() => window.__bench?.info());
    assert.match(await page.title(), /^Residen3d\b/);
    assert.match(await page.locator('h1').first().innerText(), /^Residen3d\b/);
    assert.equal(await page.evaluate(() => window.__bench.describe().page), 'Residen3d');
    const report = await page.evaluate(async () => {
      const b = window.__bench;
      b.pause(true);
      const device = b.describe().device;
      if (!b.count(100000) || b.count(123456) || await b.setMode('missing')) throw Error('Invalid selection');
      const results = {};
      let reference;
      for (const id of ['raster_nohz', 'raster', 'raster32', 'raster_noez', 'raster_stored', 'ultra', 'ultra_nohz']) {
        b.zoom(true);
        if (!await b.setMode(id)) throw Error(id + ' ' + document.querySelector('#msg').textContent);
        await b.snap('image/png');   // first frame seeds visibility
        const first = await b.debug();
        const second = await b.snap('image/png');
        const debug = await b.debug();
        const passes = b.passes();
        if (b.describe().current !== id) throw Error('Wrong mode ' + id);
        results[id] = { first, debug, passes };
        if (id === 'raster' || id === 'raster_nohz') {
          const image = new Image();
          image.src = second;
          await image.decode();
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
          ctx.drawImage(image, 0, 0);
          const pix = ctx.getImageData(0, 0, image.width, image.height).data;
          if (reference) {
            let changed = 0;
            for (let j = 0; j < pix.length; j += 4) {
              if (pix[j] !== reference[j] || pix[j + 1] !== reference[j + 1] || pix[j + 2] !== reference[j + 2]) changed++;
            }
            results[id].changed = changed;
          }
          reference = pix;
        }
      }
      return { device, count: b.modes().length, results };
    });
    // Only opt in on a device with sufficient free VRAM for the full workload.
    if (process.env.RESIDENT_256M === '1') {
      const full = await page.evaluate(async () => {
        const b = window.__bench;
        b.zoom(false);
        if (!b.count(256000000)) throw Error('256M exceeds the device buffer limit');
        if (!await b.setMode('raster')) throw Error(document.querySelector('#msg').textContent);
        await b.snap('image/png');
        await b.snap('image/png');
        return { debug: await b.debug(), passes: b.passes() };
      });
      const d = full.debug;
      assert.ok(d.inView > 100000000 && d.hidden > 0 && d.filled > 0.01);
      assert.equal(d.rasterized + d.hardware + d.hidden + d.tiny, d.inView);
      assert.equal(d.deferred, d.deferredBits);
      assert.equal(full.passes.names.length, 7);
      console.log('256M functional check', JSON.stringify(full));
    }
    assert.deepEqual(errors, []);
    assert.equal(report.count, 18);
    for (const [id, { first, debug, passes }] of Object.entries(report.results)) {
      const raster = id.startsWith('raster');
      const hiz = !id.endsWith('_nohz');
      const names = raster
        ? (hiz ? ['step', 'coop', 'HW', 'Hi-Z', 'occl', 'coop 2', 'resolve'] : ['step', 'coop', 'HW + resolve'])
        : (hiz ? ['step', 'draw', 'Hi-Z + test', 'draw 2'] : ['step', 'draw']);
      assert.deepEqual(passes.names, names);
      if (report.device.timestampQuery) {
        assert.equal(passes.ms.length, names.length);
        assert.ok(passes.ms.every(v => Number.isFinite(v) && v >= 0));
      }
      if (!raster) continue;
      assert.equal(debug.occlusion, hiz);
      assert.equal(debug.earlyZ, id !== 'raster_noez');
      assert.equal(debug.bodyBytes, id === 'raster_stored' ? 32 : 24);
      if (id === 'raster32') assert.equal(debug.atomics, 32);
      if (hiz) {
        assert.ok(first.visibleNext > 0 && debug.hidden > 0 && debug.hizCovered > 0);
        assert.equal(debug.deferred, debug.deferredBits);
        assert.equal(debug.rasterized + debug.hardware + debug.hidden + debug.tiny, debug.inView);
      }
    }
    const { raster, raster_nohz } = report.results;
    assert.equal(raster.debug.inView, raster_nohz.debug.inView);
    assert.ok(raster.debug.filled > 0.1);
    assert.equal(raster.debug.filled, raster_nohz.debug.filled);
    assert.equal(raster.changed, 0, 'Hi-Z changed the rendered frame');
    console.log(report.device.adapter, raster.debug.atomics, 'bits', raster.debug.W, raster.debug.H,
      raster.debug.hidden, 'hidden,', raster.changed, 'pixels changed');
  } finally {
    await browser.close();
  }
}

smoke().catch(error => { console.error(error); process.exitCode = 1; });
