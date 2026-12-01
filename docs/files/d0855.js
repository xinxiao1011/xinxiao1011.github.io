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
  await new Promise(r => server.listen(9274, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 860 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9274/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 高亮 工装45（半透明洋红叠加，保留原形）
    const m = v.root.getObjectByName('工作台_工装45');
    const clone = m.clone(); clone.visible = true;
    clone.material = new THREE.MeshStandardMaterial({ color: 0xff2fd0, transparent: true, opacity: 0.55, roughness: 0.6 });
    m.parent.add(clone);
    window.__hm = clone;
  });
  const views = [
    ['lid_viewA', [0.95, 2.62, 0.86]],
    ['lid_viewB', [-0.30, 2.70, 0.95]],
    ['lid_top',   [0.42, 3.05, 0.16]],
  ];
  for (const [nm, pos] of views) {
    await pg.evaluate((pos) => {
      const v = window.__twin;
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(...pos); v.controls.target.set(0.416, 2.00, 0.122); v.controls.update();
    }, pos);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + nm + '.png') });
  }
  const st = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const fix = (v.labels || []).find(o => o.spec.text === '固定台');
    const fd = fix.dot.getBoundingClientRect();
    const W = v.stage.clientWidth, H = v.stage.clientHeight;
    // 工装45 屏幕包围盒尺寸
    const m = v.root.getObjectByName('工作台_工装45');
    const bb = new THREE.Box3().setFromObject(m);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      p.set((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).project(v.camera);
      const sx = (p.x * 0.5 + 0.5) * W, sy = (-p.y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return `俯近景下 工装45 投影 ${Math.round(x1 - x0)} x ${Math.round(y1 - y0)} px；固定台圆点 (${Math.round(fd.left + fd.width/2)},${Math.round(fd.top + fd.height/2)})`;
  });
  console.log(st);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
