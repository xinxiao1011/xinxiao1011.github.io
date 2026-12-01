/* 第 158 轮 g：draw calls / 三角面 / 纹理 计数（与第 157 轮同机位同口径） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    v.renderer.info.autoReset = false;
    v.renderer.info.reset();
    v.renderer.render(v.scene, v.camera);
    const i = v.renderer.info;
    const r = { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length };
    v.renderer.info.autoReset = true;
    return r;
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
