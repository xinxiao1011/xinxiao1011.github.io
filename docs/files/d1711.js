// 试装高度对比：同一机位下把整阀抬高 0/12/22 mm 各拍一张，用来决定"抬高多少才看得见下半部分"
// node shot_rise.js [outPrefix]
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const P = process.argv[2] || '_checks/rise';
(async () => {
  await new Promise(r => server.listen(9261, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  await pg.goto('http://127.0.0.1:9261/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate(async () => {
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    v.camera.position.set(-0.455, 2.505, 1.235);
    v.controls.target.set(-0.678, 2.30, 0.861);
    v.controls.update();
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    window.__baseY = v.dispenseValve.group.position.y;
  });
  for (const rise of [0, 12, 22]) {
    await pg.evaluate((rise, K) => {
      const g = window.__twin.dispenseValve.group;
      g.position.y = window.__baseY + rise * K;
    }, rise, 2.386 / 1000 * 0.78);
    await new Promise(r => setTimeout(r, 350));
    const rect = await pg.evaluate(async () => {
      const THREE = await import('/lib/three.module.min.js');
      const v = window.__twin;
      const box = new THREE.Box3().setFromObject(v.dispenseValve.group);
      const r = v.renderer.domElement.getBoundingClientRect();
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(v.camera);
        const sx = r.left + (p.x + 1) / 2 * r.width, sy = r.top + (1 - p.y) / 2 * r.height;
        minx = Math.min(minx, sx); maxx = Math.max(maxx, sx); miny = Math.min(miny, sy); maxy = Math.max(maxy, sy);
      }
      return { x: minx, y: miny, w: maxx - minx, h: maxy - miny, r };
    });
    const pad = 40;
    await pg.screenshot({
      path: `${P}${rise}.png`,
      clip: {
        x: Math.max(0, rect.x - pad), y: Math.max(0, rect.y - pad),
        width: Math.min(1000, rect.w + pad * 2), height: Math.min(900, rect.h + pad * 2),
      },
    });
    console.log('rise', rise, JSON.stringify({ w: Math.round(rect.w), h: Math.round(rect.h) }));
  }
  await b.close(); server.close();
})();
