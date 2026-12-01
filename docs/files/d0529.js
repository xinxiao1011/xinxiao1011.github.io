// 量台板下表面的确切高度 + 腹下还有哪些三角面（决定挖除盒子）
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
  await new Promise(r => server.listen(9298, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror]', e.message));
  await pg.goto('http://127.0.0.1:9298/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const AX = { x: -0.4425, z: 0.871 };
    const hits = [];       // 水平面片
    const cloud = [];      // 腹下 r<0.12, y 1.86~2.09 的面片：y / r / 法向
    let scanned = 0;
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld;
      const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3();
      const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        b2.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        c.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        const cx = (a.x + b2.x + c.x) / 3, cy = (a.y + b2.y + c.y) / 3, cz = (a.z + b2.z + c.z) / 3;
        const r = Math.hypot(cx - AX.x, cz - AX.z);
        if (r > 0.14 || cy < 1.86 || cy > 2.09) continue;
        ab.subVectors(b2, a); ac.subVectors(c, a); n.crossVectors(ab, ac).normalize();
        const area = Math.abs(n.length()) * 0;
        scanned++;
        cloud.push({ y: +cy.toFixed(4), r: +r.toFixed(4), ny: +n.y.toFixed(2), mat: o.material.name });
        if (Math.abs(n.y) > 0.92 && r < 0.10) hits.push({ y: +cy.toFixed(4), r: +r.toFixed(4), ny: +n.y.toFixed(2) });
      }
    });
    // 水平面片按 y 分组统计
    const byY = {};
    for (const h of hits) { const k = h.y.toFixed(3); byY[k] = (byY[k] || 0) + 1; }
    // 腹下每个 y 段的半径分布
    const prof = [];
    for (let y = 1.86; y < 2.09; y += 0.005) {
      const s = cloud.filter(p => p.y >= y && p.y < y + 0.005);
      if (!s.length) continue;
      prof.push({ y: +y.toFixed(3), n: s.length, rmax: +Math.max(...s.map(p => p.r)).toFixed(4) });
    }
    return { scanned, horizontalByY: byY, prof, mats: [...new Set(cloud.map(p => p.mat))] };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
