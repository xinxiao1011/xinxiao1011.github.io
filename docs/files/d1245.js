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
  await new Promise(r => server.listen(9285, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9285/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const hitAll = (x, z, y0) => {
      rc.set(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0));
      return rc.intersectObject(v.scene, true).filter(o => o.object.isMesh).map(o => ({ y: o.point.y, n: o.object.name }));
    };
    // 末端放置台：竖直通道图（x -0.56~-0.32, z 0.78~0.98），O=通到 1.85 以下，数字=挡住的高度
    L.push('=== 末端放置台腹下 竖直通道图（自上而下第一个面，×1000） ===');
    L.push('    x: -0.56 -> -0.32 (每列 10mm), z: 0.78 -> 0.98 (每行 10mm)');
    for (let j = 0; j <= 20; j++) {
      const z = 0.78 + j * 0.01;
      let row = '';
      for (let i = 0; i <= 24; i++) {
        const x = -0.56 + i * 0.01;
        const h = hitAll(x, z, 2.6);
        const first = h[0];
        row += first ? (first.y > 1.98 ? '#' : (first.y > 1.90 ? '+' : '.')) : ' ';
      }
      L.push('z=' + z.toFixed(2) + ' |' + row + '|');
    }
    // 吸嘴附近逐层
    L.push('\n=== 吸嘴轴线 (x=-0.443,z=0.871) 逐层 ===');
    for (const h of hitAll(-0.443, 0.871, 2.6)) L.push('  y=' + h.y.toFixed(4) + ' ' + h.n);
    L.push('\n=== 夹爪位 (x=-0.193,z=0.959) 逐层 ===');
    for (const h of hitAll(-0.193, 0.959, 2.6)) L.push('  y=' + h.y.toFixed(4) + ' ' + h.n);

    // 芯片 工装75 附近：确认它不是 BATCH（在 buildBatches 里可选排除）
    L.push('\n=== 芯片 工装75 ===');
    const c = v.root.getObjectByName('工作台_工装75');
    L.push('parent=' + (c.parent && c.parent.name) + ' visible=' + c.visible);
    L.push('userData=' + JSON.stringify(c.userData));
    const bb = new THREE.Box3().setFromObject(c);
    L.push('bbox y ' + bb.min.y.toFixed(4) + '~' + bb.max.y.toFixed(4));
    // 六个芯片件
    for (const n of ['工作台_工装75', '工作台_工装76', '工作台_工装77', '工作台_工装78', '工作台_工装79', '工作台_工装80']) {
      const o = v.root.getObjectByName(n);
      if (!o) { L.push(n + ' 缺失'); continue; }
      const b2 = new THREE.Box3().setFromObject(o);
      L.push(n + ' c=' + b2.getCenter(new THREE.Vector3()).toArray().map(x => x.toFixed(4)).join(',') +
        ' size=' + b2.getSize(new THREE.Vector3()).toArray().map(x => (x * 1000).toFixed(1)).join('x'));
    }
    // 这个场景里所有 88x88 薄片（可能是芯片）
    L.push('\n=== 疑似芯片薄片（y 2.37~2.40, 厚<10mm） ===');
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb2 = new THREE.Box3().setFromObject(o);
      const s = bb2.getSize(new THREE.Vector3());
      if (bb2.min.y > 2.36 && bb2.max.y < 2.40 && s.y * 1000 < 12 && s.x * 1000 > 60) {
        L.push('  ' + o.name + ' c=' + bb2.getCenter(new THREE.Vector3()).toArray().map(x => x.toFixed(3)) +
          ' ' + (s.x * 1000).toFixed(0) + 'x' + (s.y * 1000).toFixed(1) + 'x' + (s.z * 1000).toFixed(0));
      }
    });
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
