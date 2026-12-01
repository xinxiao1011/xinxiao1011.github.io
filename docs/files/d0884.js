// 在座面上画参考圆（Φ26 / Φ40 / Φ48），俯视截图核对真实孔径
// node mark_circles.js out.png CX CZ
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
const OUT = process.argv[2] || '_checks/circles.png';
const CX = parseFloat(process.argv[3] || '-0.684');
const CZ = parseFloat(process.argv[4] || '0.867');
(async () => {
  await new Promise(r => server.listen(9263, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 1000 });
  await pg.goto('http://127.0.0.1:9263/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const rect = await pg.evaluate(async (CX, CZ) => {
    window.__CAMH = 2.42;
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const K = 2.386 / 1000 * 0.78;                  // 1 建模毫米 → 场景
    const col = [0xff3355, 0x00e5ff, 0xffe600];
    [13, 20, 24].forEach((r, i) => {
      const g = new THREE.RingGeometry(r * K * 1000 / 1000 * 1000, (r + 0.4) * K * 1000 / 1000 * 1000, 64);
      // 上面这行等价于 r*K；写清楚点：半径 = r 毫米 × K
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * K, (r + 0.5) * K, 96),
        new THREE.MeshBasicMaterial({ color: col[i], side: THREE.DoubleSide, depthTest: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(CX, 2.204, CZ);
      ring.renderOrder = 999;
      v.scene.add(ring);
      g.dispose();
    });
    v.camera.position.set(CX, Number(window.__CAMH || 2.42), CZ + 0.0012);
    v.controls.target.set(CX, 2.19, CZ);
    v.controls.update();
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const r = v.renderer.domElement.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }, CX, CZ);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h } });
  console.log('ok');
  await b.close(); server.close();
})();
