// 在「盒台正侧视」这个相机下点选三格，确认每格那块深色物是什么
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
  await new Promise(r => server.listen(9239, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9239/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 22; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.11 + 0.02, 2.19 + 0.62, -1.235 + 0.86);
    v.controls.target.set(0.11, 2.19, -1.235);
    v.controls.update();
    window.__pickAt = (px, py) => {
      const THREE = window.__THREE;
      const cv = v.renderer.domElement, r = cv.getBoundingClientRect();
      const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, v.camera);
      const hs = rc.intersectObject(v.scene, true)
        .filter(h => h.object.isMesh && h.object.visible && h.object.parent && h.object.parent.visible);
      if (!hs.length) return '(空)';
      const out = hs.slice(0, 2).map(h => {
        const bb = new THREE.Box3().setFromObject(h.object);
        return `${h.object.name || '?'}@y${h.point.y.toFixed(3)} AABB y[${bb.min.y.toFixed(3)},${bb.max.y.toFixed(3)}]`;
      });
      return out.join('  ||  ');
    };
  });
  await new Promise(r => setTimeout(r, 400));

  // 侧视图（clip 起点 100,60）里三块深色物的位置
  const pts = [[400, 480], [645, 500], [855, 485], [400, 400], [645, 420], [855, 405]];
  for (const [x, y] of pts) {
    console.log(`(${x},${y}) -> ` + await pg.evaluate((x, y) => window.__pickAt(x, y), x, y));
  }

  // 三格竖射线（此相机下不可靠，改用世界坐标直查）
  const rows = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const rc = new THREE.Raycaster(), out = [];
    for (const [nm, x] of [['第三格 −0.0802', -0.0802], ['第二格 +0.1107', 0.1107], ['第一格 +0.3004', 0.3004]]) {
      rc.set(new THREE.Vector3(x, 3.2, -1.2356), new THREE.Vector3(0, -1, 0));
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible && h.point.y > 2.0);
      out.push(nm + ' : ' + hs.slice(0, 4).map(h => (h.object.name || '?') + '@' + h.point.y.toFixed(4)).join(' | '));
    }
    return out;
  });
  console.log('\n三格竖射线：\n  ' + rows.join('\n  '));

  await b.close(); server.close();
})();
