// 加热台四向特写（隐藏 UI 与标签），用来确认「三个小圆点」在哪个面
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const HEAT = { x: -0.52794, y: 1.79, z: 0.41249 };
const SHOTS = [
  ['Zplus', [0, 0.05, 0.60]],
  ['Zminus', [0, 0.05, -0.60]],
  ['Xplus', [0.60, 0.05, 0]],
  ['Xminus', [-0.60, 0.05, 0]],
];
(async () => {
  const PORT = 9284;
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  await pg.evaluate(() => {
    const v = window.__twin;
    if (v.setLabels) v.setLabels(false);
    if (v.labelLayer) v.labelLayer.style.display = 'none';
  });
  await pg.addStyleTag({ content: `
    header.topbar, aside.panel, footer.footer { display:none !important; }
    #stage .overlay, #stage .hud, #stage .toolbar { display:none !important; }
    #app { display:block !important; }
    #stage { position:fixed !important; inset:0 !important; width:100vw !important; height:100vh !important; }
  ` });
  await pg.evaluate(() => window.dispatchEvent(new Event('resize')));
  await wait(600);

  for (const [tag, off] of SHOTS) {
    await pg.evaluate((H, off) => {
      const v = window.__twin, T = window.__THREE;
      const c = new T.Vector3(H.x, H.y, H.z);
      v.camera.position.set(c.x + off[0], c.y + off[1], c.z + off[2]);
      v.camera.near = 0.02; v.camera.far = 50;
      v.camera.updateProjectionMatrix();
      v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
      if (v.controls) v.controls.target.copy(c);
      if (v.render) v.render();
    }, HEAT, off);
    await wait(250);
    await pg.screenshot({ path: `${ROOT}/_checks/_fr3_${tag}.png` });
    console.log('shot', tag);
  }
  await b.close(); server.close();
})();
