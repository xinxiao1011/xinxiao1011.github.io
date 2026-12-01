// 探针：工装16 单独隔离渲染 + 20 层精细剖面（重建轮廓）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks');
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
  await new Promise(r => server.listen(9324, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9324/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  const prof = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    const src = pick('工作台_工装16');
    const g = src.geometry.clone(); g.applyMatrix4(src.matrixWorld);
    // 隐藏所有
    v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    const m = new TH.Mesh(g, new TH.MeshStandardMaterial({ color: 0x6fd0ff, roughness: 0.5, metalness: 0.2, side: TH.DoubleSide }));
    v.scene.add(m);
    // 网格线辅助（每 20mm 一条，便于读尺寸）
    const mm = n => Math.round(n * 1000 * 10) / 10;
    const pos = g.attributes.position, tmp = new TH.Vector3();
    const P = [];
    for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i); P.push([tmp.x, tmp.y, tmp.z]); }
    const y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1]));
    const N = 20, sl = [];
    for (let i = 0; i < N; i++) {
      const a = y0 + (y1 - y0) * i / N, c = y0 + (y1 - y0) * (i + 1) / N;
      const s = P.filter(p => p[1] >= a && p[1] <= c);
      if (!s.length) { sl.push(`${mm((a + c) / 2)}: -`); continue; }
      // x 方向分段（找连续区间）
      const xs = [...new Set(s.map(p => +(p[0] * 1000).toFixed(0)))].sort((A, B) => A - B);
      const segs = []; let st = xs[0], pv = xs[0];
      for (const x of xs.slice(1)) { if (x - pv > 3) { segs.push([st, pv]); st = x; } pv = x; }
      segs.push([st, pv]);
      sl.push(`${mm((a + c) / 2)}: xSeg ${segs.map(([u, w]) => u + '~' + w).join(' , ')}  z ${mm(Math.min(...s.map(p => p[2])))}~${mm(Math.max(...s.map(p => p[2])))}  (${s.length})`);
    }
    return sl;
  });
  console.log('=== 工装16 竖向 20 层剖面（世界 mm）===');
  prof.forEach(s => console.log('  ' + s));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const T = [1.419, 2.099, 2.163];
  await cam([1.419, 2.099, 1.560], T, 26);  await shot('g16_front');      // -z 正面
  await cam([1.419, 2.099, 2.770], T, 26);  await shot('g16_back');       // +z 背面
  await cam([1.760, 2.099, 2.163], T, 26);  await shot('g16_plusX');      // +x 侧面
  await cam([1.080, 2.099, 2.163], T, 26);  await shot('g16_minusX');     // -x 侧面
  await cam([1.419, 2.430, 2.163], T, 26);  await shot('g16_top');
  await cam([1.419, 1.790, 2.163], T, 26);  await shot('g16_bottom');
  await cam([1.66, 2.34, 1.82], T, 30);     await shot('g16_iso');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
