// 屏幕点选：把画布上若干像素点反投影成射线，输出命中的 mesh 名与世界坐标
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
  await new Promise(r => server.listen(9234, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9234/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(0.11 + 0.30, 2.20 + 0.42, -1.235 + 0.62);
    v.controls.target.set(0.11, 2.20, -1.235);
    v.controls.update();
    // 供点选用的 helper
    window.__pick = (px, py) => {
      const THREE = window.__THREE;
      const cv = v.renderer.domElement, r = cv.getBoundingClientRect();
      const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, v.camera);
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible);
      if (!hs.length) return 'none';
      const h = hs[0], bb = new THREE.Box3().setFromObject(h.object);
      return h.object.name + ' | y[' + bb.min.y.toFixed(3) + ',' + bb.max.y.toFixed(3) + '] x[' +
        bb.min.x.toFixed(3) + ',' + bb.max.x.toFixed(3) + '] z[' + bb.min.z.toFixed(3) + ',' + bb.max.z.toFixed(3) + ']';
    };
  });
  await new Promise(r => setTimeout(r, 300));

  const pts = [[533, 280], [533, 340], [533, 400], [687, 467], [833, 500], [600, 300], [450, 330]];
  for (const [x, y] of pts) {
    const s = await pg.evaluate((x, y) => window.__pick(x, y), x, y);
    console.log(`(${x},${y}) -> ${s}`);
  }

  // 顺便：把场景里所有「高 0.10~0.40、宽 0.08~0.20」的可见块列出来（不受区域限制）
  const tall = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const bb = new THREE.Box3(), c = new THREE.Vector3(), L = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let p = o.parent, vis = true;
      while (p) { if (!p.visible) vis = false; p = p.parent; }
      if (!vis) return;
      bb.setFromObject(o);
      if (!isFinite(bb.min.y)) return;
      const w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y;
      if (w < 0.08 || w > 0.20 || h < 0.15 || h > 0.45) return;
      c.copy(bb.min).add(bb.max).multiplyScalar(0.5);
      if (c.y < 2.0 || c.y > 2.6) return;
      if (c.z < -1.6 || c.z > -0.9) return;
      L.push(o.name.padEnd(26) + ' c=(' + c.x.toFixed(3) + ',' + c.y.toFixed(3) + ',' + c.z.toFixed(3) +
        ') h=' + (h * 1000).toFixed(0) + ' y[' + bb.min.y.toFixed(3) + ',' + bb.max.y.toFixed(3) + ']');
    });
    return L;
  });
  console.log('\n=== 盒台附近的高块（h 150~450mm） ===');
  console.log(tall.length ? tall.join('\n') : ' (none)');

  await b.close(); server.close();
})();
