// 净空探测：下料机械手末端下方（夹爪要重建的竖向空间）里有哪些别的实体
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
  await new Promise(r => server.listen(9314, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9314/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    const mm = (val, o0) => (val - o0) / K;
    // 待建区：局部 mm x 40..155, z -70..20, y -20..180
    const zone = new THREE.Box3(
      new THREE.Vector3(OX + 40 * K, OY - 20 * K, OZ - 70 * K),
      new THREE.Vector3(OX + 155 * K, OY + 180 * K, OZ + 20 * K));
    const self = v.scene.getObjectByName('下料机械手');
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let n = o; while (n) { if (n === self) return; n = n.parent; }
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (!bb.intersectsBox(zone)) return;
      // 只报与该区真正重叠的部分
      const inter = bb.clone().intersect(zone);
      const sz = inter.getSize(new THREE.Vector3());
      if (sz.x < 0.004 || sz.y < 0.004 || sz.z < 0.004) return;
      hits.push({
        name: o.name || '(无名)',
        mmX: [Math.round(mm(inter.min.x, OX)), Math.round(mm(inter.max.x, OX))],
        mmY: [Math.round(mm(inter.min.y, OY)), Math.round(mm(inter.max.y, OY))],
        mmZ: [Math.round(mm(inter.min.z, OZ)), Math.round(mm(inter.max.z, OZ))],
      });
    });
    hits.sort((a, b) => b.mmY[1] - a.mmY[1]);
    return { count: hits.length, hits };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
