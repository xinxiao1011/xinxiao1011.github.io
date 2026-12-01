// 找出「加热台正面」到底是哪个方向：dump 加热台/台面01 的 bbox，并朝 ±X/±Z 四个方向出图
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
(async () => {
  const PORT = 9283;
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, out = [];
    v.scene.updateMatrixWorld(true);
    const list = [];
    v.scene.traverse(o => {
      const n = o.name || '';
      if (/加热|台面|工装72|工装149|末端放置/.test(n)) {
        const bb = new T.Box3().setFromObject(o);
        if (bfEmpty(bb)) return;
        list.push([n, o.type, (bb.max.x - bb.min.x).toFixed(3), (bb.max.y - bb.min.y).toFixed(3), (bb.max.z - bb.min.z).toFixed(3),
          bb.min.x.toFixed(4), bb.max.x.toFixed(4), bb.min.y.toFixed(4), bb.max.y.toFixed(4), bb.min.z.toFixed(4), bb.max.z.toFixed(4)].join(' | '));
      }
    });
    function bfEmpty(bb) { return !isFinite(bb.min.x) || bb.isEmpty(); }
    // 去重同名
    const seen = new Set();
    for (const l of list) { const k = l.split(' | ')[0]; if (seen.has(k)) continue; seen.add(k); out.push(l); }
    return out;
  });
  console.log('name | type | sizeX sizeY sizeZ | minX maxX minY maxY minZ maxZ');
  console.log(info.join('\n'));

  // 四个方向出图：从远处朝加热台中心看
  const shots = [
    ['fromZplus', [0, 0.30, 1.00]],
    ['fromZminus', [0, 0.30, -1.00]],
    ['fromXplus', [1.00, 0.30, 0]],
    ['fromXminus', [-1.00, 0.30, 0]],
    ['isoNE', [0.62, 0.55, 0.62]],
  ];
  for (const [tag, off] of shots) {
    await pg.evaluate(([tag, off]) => {
      const v = window.__twin, T = window.__THREE;
      const c = new T.Vector3(-0.52794, 1.75, 0.41249);   // 加热台中心偏上
      const cam = v.camera;
      cam.position.set(c.x + off[0], c.y + off[1], c.z + off[2]);
      cam.lookAt(c);
      cam.updateMatrixWorld(true);
      v.controls && v.controls.target && v.controls.target.copy(c);
      v.render && v.render();
    }, [tag, off]);
    await wait(180);
    await pg.screenshot({ path: `${ROOT}/_checks/_fr_${tag}.png` });
    console.log('shot', tag);
  }
  await b.close(); server.close();
})();
