// 8137 页面按指定机位截图（不染色），用于验收
const puppeteer = require('puppeteer-core');
const OUT = process.argv[2];
const [PX, PY, PZ, TX, TY, TZ] = process.argv.slice(3, 9).map(Number);
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 950 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const ok = await pg.evaluate((PX, PY, PZ, TX, TY, TZ) => {
    const v = window.__twin;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true); v.renderer.render(v.scene, v.camera);
    return (v.cassetteBox || []).length;
  }, PX, PY, PZ, TX, TY, TZ);
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: OUT });
  console.log('cassetteBox =', ok);
  await b.close();
})();
