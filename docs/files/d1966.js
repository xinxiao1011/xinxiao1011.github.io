// 实验：把第二/第三格的深灰定位凸台从合批网格里挖掉，补一块浅灰底板，看视觉是否与第一格一致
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
  await new Promise(r => server.listen(9246, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9246/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const log = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 藏我方盒子
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let q = o, own = false;
      while (q) { if (/^FLOW_|^补_盒台盒子/.test(q.name || '')) own = true; q = q.parent; }
      if (own) o.visible = false;
    });

    const L = [];
    const CELLS = [{ k: '第二格', x: 0.1107 }, { k: '第三格', x: -0.0802 }];
    const zc = -1.2356;
    const HW = 0.058, Y0 = 2.0505, Y1 = 2.30;

    let removed = 0, scanned = 0;
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld, e = m.elements;
      const n = idx.count;
      const keep = [];
      let cutCnt = 0;
      const a = new THREE.Vector3(), bb = new THREE.Vector3(), cc = new THREE.Vector3(), ctr = new THREE.Vector3();
      for (let i = 0; i < n; i += 3) {
        const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
        a.fromBufferAttribute(pos, i0); bb.fromBufferAttribute(pos, i1); cc.fromBufferAttribute(pos, i2);
        ctr.set((a.x + bb.x + cc.x) / 3, (a.y + bb.y + cc.y) / 3, (a.z + bb.z + cc.z) / 3).applyMatrix4(m);
        scanned++;
        let cut = false;
        if (ctr.y > Y0 && ctr.y < Y1) {
          for (const c of CELLS) {
            if (Math.abs(ctr.x - c.x) < HW && Math.abs(ctr.z - zc) < HW) { cut = true; break; }
          }
        }
        if (cut) { cutCnt++; removed++; } else { keep.push(i0, i1, i2); }
      }
      if (!cutCnt) return;
      g.setIndex(keep);
      g.computeBoundingBox(); g.computeBoundingSphere();
      L.push(`${o.name}: 剔除 ${cutCnt} 三角，剩 ${keep.length / 3}`);
    });
    L.push(`扫描 ${scanned} 三角`);

    // 补底板（浅灰），顶面 2.0558，与第一格坑底齐
    const capMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.7, metalness: 0.2 });
    for (const c of CELLS) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.010, 0.118), capMat);
      cap.position.set(c.x, 2.0558 - 0.005, -1.2356);
      cap.name = 'TEST_CAP_' + c.k;
      v.scene.add(cap);
    }

    // 相机
    v.camera.position.set(0.11 + 0.02, 2.44, -1.2356 + 0.44);
    v.controls.target.set(0.11, 2.12, -1.2356);
    v.controls.update();
    return L.join('\n');
  });
  console.log(log);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/carve_test1.png') });

  await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.position.set(0.11 + 0.02, 2.30, -1.2356 + 0.62);
    v.controls.target.set(0.11, 2.14, -1.2356);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks/carve_test2.png') });

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
