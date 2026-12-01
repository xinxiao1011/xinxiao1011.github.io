// 盒台三个格位到底堆了几个盒子：列出盒台区域所有 mesh 的世界 AABB，并对三格中心打竖射线。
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
  await new Promise(r => server.listen(9232, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9232/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const f = n => n.toFixed(4);
    const bb = new THREE.Box3(), c = new THREE.Vector3();
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      bb.setFromObject(o);
      if (!isFinite(bb.min.y)) return;
      c.copy(bb.min).add(bb.max).multiplyScalar(0.5);
      if (c.x < -0.40 || c.x > 0.65) return;
      if (c.z < -1.55 || c.z > -0.90) return;
      if (bb.max.y < 2.00 || bb.min.y > 2.60) return;
      hits.push({
        name: o.name || (o.parent && o.parent.name) || '?',
        cn: (o.userData && o.userData.cn) || '',
        vis: o.visible, y0: bb.min.y, y1: bb.max.y,
        x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z,
      });
    });
    hits.sort((a, b2) => b2.y0 - a.y0);
    const L = hits.map(h => (h.vis ? ' ' : 'X') + ' ' + h.name.padEnd(34) +
      ' y[' + f(h.y0) + ',' + f(h.y1) + '] h=' + String(Math.round((h.y1 - h.y0) * 1000)).padStart(4) +
      ' x[' + f(h.x0) + ',' + f(h.x1) + '] z[' + f(h.z0) + ',' + f(h.z1) + ']' +
      (h.cn ? '  《' + h.cn + '》' : ''));

    const rc = new THREE.Raycaster();
    const rays = [];
    for (const [nm, x, z] of [['第一格 +0.3004', 0.3004, -1.2356], ['第二格? +0.1101', 0.1101, -1.2356], ['第三格 -0.0802', -0.0802, -1.2356]]) {
      rc.set(new THREE.Vector3(x, 3.2, z), new THREE.Vector3(0, -1, 0));
      const hs = rc.intersectObject(v.scene, true)
        .filter(h => h.object.isMesh && h.object.visible && h.point.y > 2.0);
      rays.push(nm + ' : ' + (hs.length ? hs.slice(0, 5).map(h => (h.object.name || '?') + '@' + f(h.point.y)).join(' | ') : '(空)'));
    }
    return { list: L, rays, boxVisible: v.flowAction.box.visible, active: v.flowAction.active };
  });

  console.log('=== 盒台区域 mesh（y 从高到低；X = 隐藏） ===');
  for (const l of out.list) console.log(l);
  console.log('\n=== 三格中心竖射线（自上而下前 5 个命中） ===');
  for (const r of out.rays) console.log(' ' + r);
  console.log('\nFLOW_BOX visible=' + out.boxVisible + ' flow.active=' + out.active);
  await b.close(); server.close();
})();
