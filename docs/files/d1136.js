// 探针：工装11 / 工装16 的形状与安装关系（正确相机做法：走 controls.target）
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
  await new Promise(r => server.listen(9321, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9321/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  // ---- 1. 紧凑统计 ----
  const stat = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = n => Math.round(n * 1000);
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    const res = {};
    for (const nm of ['工作台_工装11', '工作台_工装16', '工作台_台面02']) {
      const m = pick(nm); if (!m) { res[nm] = 'not found'; continue; }
      const g = m.geometry, pos = g.attributes.position, tmp = new TH.Vector3();
      const ys = [], bb = new TH.Box3();
      for (let i = 0; i < pos.count; i++) {
        tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        ys.push(tmp.y); bb.expandByPoint(tmp);
      }
      const y0 = Math.min(...ys), y1 = Math.max(...ys);
      const N = 10, sl = [];
      for (let i = 0; i < N; i++) {
        const a = y0 + (y1 - y0) * i / N, c = y0 + (y1 - y0) * (i + 1) / N;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
        for (let k = 0; k < pos.count; k++) {
          tmp.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
          if (tmp.y >= a && tmp.y <= c) {
            n++; x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x);
            z0 = Math.min(z0, tmp.z); z1 = Math.max(z1, tmp.z);
          }
        }
        sl.push(n ? `${mm((a + c) / 2)}: x${mm(x0)}~${mm(x1)} z${mm(z0)}~${mm(z1)} (${n})` : `${mm((a + c) / 2)}: -`);
      }
      res[nm] = { tris: pos.count / 3, y: [mm(y0), mm(y1)], slices: sl };
    }
    // 附近有哪些实体（距离工装16中心 0.35 m 内）
    const C = new TH.Vector3(1.40, 2.10, 2.16);
    const near = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const bx = new TH.Box3().setFromObject(o);
      if (bx.isEmpty()) return;
      const d = bx.distanceToPoint(C);
      if (d < 0.30) near.push({ name: o.name || '(无名)', d: +(d * 1000).toFixed(0) });
    });
    near.sort((a, b) => a.d - b.d);
    return { res, near: near.slice(0, 26) };
  }).catch(e => ({ err: e.message }));
  if (stat.err) { console.log('ERR', stat.err); }
  else {
    for (const k in stat.res) {
      const r = stat.res[k];
      if (typeof r === 'string') { console.log(k, r); continue; }
      console.log(`\n=== ${k}  tris=${r.tris}  y ${r.y[0]}~${r.y[1]} ===`);
      r.slices.forEach(s => console.log('  ' + s));
    }
    console.log('\n=== 工装16 附近 0.30 m 内的实体 ===');
    stat.near.forEach(n => console.log(`  ${String(n.d).padStart(4)} mm  ${n.name}`));
  }

  // ---- 2. 出图 ----
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('[class*="lbl"],[class*="label"],[class*="tag"]').forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const C = [1.40, 2.12, 2.16];
  await cam([C[0] - 0.30, C[1] + 0.10, C[2] - 0.46], C, 34); await shot('gz_a_frontX');
  await cam([C[0] + 0.42, C[1] + 0.12, C[2] - 0.40], C, 34); await shot('gz_b_backX');
  await cam([C[0] + 0.02, C[1] + 0.42, C[2] - 0.42], C, 34); await shot('gz_c_top');
  await cam([C[0] + 0.46, C[1] + 0.06, C[2] + 0.10], C, 34); await shot('gz_d_sideZ');
  await cam([C[0] - 0.44, C[1] + 0.22, C[2] + 0.30], C, 34); await shot('gz_e_iso');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
