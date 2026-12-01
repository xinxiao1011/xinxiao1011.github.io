// 第三格近景：隐藏我方盒子，只看台体那个 105mm 凸台长什么样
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
  await new Promise(r => server.listen(9244, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9244/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const info = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 藏掉我方盒子
    v.scene.traverse(o => {
      if (o.isMesh) {
        let q = o, own = false;
        while (q) { if (/^FLOW_|^补_盒台盒子/.test(q.name || '')) own = true; q = q.parent; }
        if (own) o.visible = false;
      }
    });
    // BATCH 网格信息
    const L = [];
    v.scene.traverse(o => {
      if (o.isMesh && /^BATCH_/.test(o.name)) {
        const g = o.geometry;
        L.push(`${o.name} 三角=${(g.index ? g.index.count : g.attributes.position.count) / 3} 材质=${o.material.type} side=${o.material.side} 顶点色=${!!g.attributes.color}`);
      }
    });
    // 相机：俯视 + 斜视
    v.camera.position.set(-0.0802 + 0.02, 2.42, -1.2356 + 0.42);
    v.controls.target.set(-0.0802, 2.14, -1.2356);
    v.controls.update();
    return L.join('\n');
  });
  console.log(info);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/c3_body.png') });

  await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.position.set(-0.0802 + 0.30, 2.28, -1.2356 + 0.30);
    v.controls.target.set(-0.0802, 2.12, -1.2356);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks/c3_body_iso.png') });

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
