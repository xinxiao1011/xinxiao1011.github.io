// 盒台区域「到底有几只盒子」的分离验证：
//  A 只显示合批件（BATCH_*）  B 只显示补件（补_盒台盒子*）  C 全部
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
  await new Promise(r => server.listen(9235, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9235/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const info = await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(0.11 + 0.32, 2.05 + 0.55, -1.235 + 0.72);
    v.controls.target.set(0.11, 2.10, -1.235);
    v.controls.update();

    const batches = [], patches = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (/^BATCH_/.test(o.name)) batches.push(o);
      if (/^补_/.test(o.name)) patches.push(o);
    });
    window.__setVis = (which) => {
      for (const o of batches) o.visible = (which === 'batch' || which === 'all');
      for (const o of patches) o.visible = (which === 'patch' || which === 'all');
    };
    // BATCH 里有没有一块盒子尺寸的子几何？统计 bbox 尺寸分布
    const sizes = batches.map(o => {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      return o.name + ' ' + [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z]
        .map(n => n.toFixed(2)).join(' x ');
    });
    return { nb: batches.length, np: patches.length, sizes };
  });
  console.log('BATCH 件数=' + info.nb + '  补件数=' + info.np);
  console.log('BATCH 各件几何尺寸：\n  ' + info.sizes.join('\n  '));

  const shot = async (which, name) => {
    await pg.evaluate(w => window.__setVis(w), which);
    await new Promise(r => setTimeout(r, 300));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
  };
  await shot('batch', 'split_batch');
  await shot('patch', 'split_patch');
  await shot('all', 'split_all');

  // 只显示 BATCH 时，对三格中心做射线，看网格面在哪
  const rays = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    window.__setVis('batch');
    const rc = new THREE.Raycaster(), out = [];
    for (const [nm, x, z] of [['第一格', 0.3004, -1.2356], ['第二格', 0.1101, -1.2356], ['第三格', -0.0802, -1.2356]]) {
      rc.set(new THREE.Vector3(x, 3.2, z), new THREE.Vector3(0, -1, 0));
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible && h.point.y > 2.0);
      out.push(nm + ' : ' + hs.slice(0, 6).map(h => (h.object.name || '?') + '@' + h.point.y.toFixed(4)).join(' | '));
    }
    return out;
  });
  console.log('\n只显示 BATCH 时三格竖射线：\n  ' + rays.join('\n  '));

  await b.close(); server.close();
})();
