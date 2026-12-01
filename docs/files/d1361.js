const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3000));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const batches = v.batches.filter(m => (m.name || '').includes('柜体')).map(m => m.name + ':' + (m.geometry.index ? m.geometry.index.count / 3 : 0));
    let tris = 0; v.scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    return {
      calls: v.renderer.info.render.calls,
      triRender: v.renderer.info.render.triangles,
      batches: batches,
      nBatch: v.batches.length,
      fps: v.fps ? Math.round(v.fps) : null,
      errs: 0,
    };
  });
  // FPS 采样
  const fps = await pg.evaluate(() => new Promise(res => {
    let n = 0, t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round(n / ((performance.now() - t0) / 1000))); };
    requestAnimationFrame(tick);
  }));
  console.log(JSON.stringify({ ...out, fps, errs }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
