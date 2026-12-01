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
  await new Promise(r => server.listen(9291, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9291/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.scene.updateMatrixWorld(true);
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    const box = new THREE.Box3();
    let cnt = 0, total = 0;
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const M = o.matrixWorld;
      let n = 0;
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i)); b2.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3).applyMatrix4(M);
        total++;
        if (ctr.x > -0.52 && ctr.x < -0.36 && ctr.z > 0.79 && ctr.z < 0.96 && ctr.y > 1.84 && ctr.y < 2.045) {
          n++; box.expandByPoint(ctr);
          // 记录各 y 高度分布
        }
      }
      if (n) { cnt += n; L.push(o.name + ' 命中 ' + n + ' 三角形'); }
    });
    L.push('合计 ' + cnt + ' / ' + total + '；质心包围盒 ' + box.min.toArray().map(x => x.toFixed(4)) + ' ~ ' + box.max.toArray().map(x => x.toFixed(4)));

    // 该区域三角形按 y 分桶，看有几层结构
    const hist = {};
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const M = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i)); b2.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3).applyMatrix4(M);
        if (ctr.x > -0.52 && ctr.x < -0.36 && ctr.z > 0.79 && ctr.z < 0.96 && ctr.y > 1.80 && ctr.y < 2.05) {
          const k = (Math.round(ctr.y * 100) / 100).toFixed(2);
          hist[k] = (hist[k] || 0) + 1;
        }
      }
    });
    L.push('y 分布: ' + Object.entries(hist).sort().map(([k, n]) => k + ':' + n).join(' '));

    // 水平半径分布（相对吸嘴轴心 -0.443, 0.871）
    const rad = {};
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const M = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i)); b2.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3).applyMatrix4(M);
        if (ctr.x > -0.52 && ctr.x < -0.36 && ctr.z > 0.79 && ctr.z < 0.96 && ctr.y > 1.84 && ctr.y < 2.045) {
          const r = Math.round(Math.hypot(ctr.x + 0.443, ctr.z - 0.871) * 1000 / 10) * 10;
          rad[r] = (rad[r] || 0) + 1;
        }
      }
    });
    L.push('半径分布(mm): ' + Object.entries(rad).sort((x, y) => x[0] - y[0]).map(([k, n]) => k + ':' + n).join(' '));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
