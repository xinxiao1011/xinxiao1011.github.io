/* 第 155 轮 收尾体检：页面错误 / draw call / 三角面 / 新件 / 部件数 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const bands = [];
    v.scene.traverse(o => { if (o.userData.beltBand) bands.push({ name: o.name, mat: o.material.name, tris: o.geometry.index ? o.geometry.index.count / 3 : 0 }); });
    return {
      calls: v.renderer.info.render.calls,
      tris: v.renderer.info.render.triangles,
      textures: v.renderer.info.memory.textures,
      parts: v.meshes.length,
      bands,
    };
  });
  console.log(JSON.stringify({ ...info, errs }, null, 1));
  await b.close();
})();
