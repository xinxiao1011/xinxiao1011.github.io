/* 第 158 轮 g2：与第 157 轮同口径（1500×900，默认机位，读 info.render） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      textures: v.renderer.info.memory.textures, parts: v.meshes.length,
      batches: v.batches.length, visibleBatches: v.batches.filter(x => x.visible).length };
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
