// 沿 x 每 1 mm 打一条竖射线，量出格口的真实剖面（坑底 / 台阶 / 台面），据此定盒子坐面
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});

(async () => {
  await new Promise(r => server.listen(9247, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/Twin|开挖|盒子台/.test(t)) console.log('[console] ' + t); });
  await pg.goto('http://127.0.0.1:9247/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const rc = new THREE.Raycaster();
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let q = o, own = false;
      while (q) { if (/^FLOW_|^补_盒台盒子/.test(q.name || '')) own = true; q = q.parent; }
      if (own) o.visible = false;
    });
    const L = [];
    for (const c of [{ k: '第一格', x: 0.3004 }, { k: '第三格', x: -0.0802 }]) {
      L.push(`\n===== ${c.k} 沿 x 剖面（z=-1.2356）=====`);
      const rows = [];
      for (let d = -70; d <= 70; d += 2) {
        const px = c.x + d / 1000;
        rc.set(new THREE.Vector3(px, 2.30, -1.2356), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(v.scene, true).filter(o => o.object.isMesh && o.point.y > 1.99)[0];
        rows.push(`${String(d).padStart(4)}mm: ${h ? (h.point.y * 1000).toFixed(1) : '---'}`);
      }
      for (let i = 0; i < rows.length; i += 5) L.push('   ' + rows.slice(i, i + 5).join('  '));
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
