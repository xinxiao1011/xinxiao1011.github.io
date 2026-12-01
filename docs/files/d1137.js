// 探针：定位 + 出图（不隐藏任何 DOM，避免误伤渲染容器）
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
  await new Promise(r => server.listen(9322, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9322/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      window.__cam = { pos: [c.position.x, c.position.y, c.position.z], tgt: [v.controls.target.x, v.controls.target.y, v.controls.target.z], fov: c.fov };
    }, pos, tgt, fov);
    await wait(520);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const info = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    const g11 = pick('工作台_工装11'), g16 = pick('工作台_工装16');
    const c = new TH.Vector3(); new TH.Box3().setFromObject(g16).getCenter(c);
    return {
      cam0: [v.camera.position.x, v.camera.position.y, v.camera.position.z],
      tgt0: [v.controls.target.x, v.controls.target.y, v.controls.target.z],
      g11vis: g11 ? g11.visible : null, g16vis: g16 ? g16.visible : null,
      c16: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
      parent16: g16 && g16.parent ? (g16.parent.name || g16.parent.type) : null,
      mat16: g16 && g16.material ? (g16.material.name || g16.material.type) : null,
      side16: g16 && g16.material ? g16.material.side : null,
      ptype: g16 ? g16.geometry.type : null,
    };
  }).catch(e => ({ err: e.message }));
  console.log(JSON.stringify(info));

  const C = [1.40, 2.10, 2.16];
  await cam([C[0] - 0.34, C[1] + 0.14, C[2] - 0.52], C, 36); await shot('gz_a_frontX');
  await cam([C[0] + 0.50, C[1] + 0.16, C[2] - 0.46], C, 36); await shot('gz_b_backX');
  await cam([C[0] + 0.03, C[1] + 0.46, C[2] - 0.46], C, 36); await shot('gz_c_top');
  await cam([C[0] + 0.52, C[1] + 0.10, C[2] + 0.06], C, 36); await shot('gz_d_sideZ');
  await cam([C[0] - 0.52, C[1] + 0.26, C[2] + 0.34], C, 36); await shot('gz_e_iso');
  // 拉到远处看整体位置关系
  await cam([0.62, 2.62, 1.42], [1.18, 2.18, 2.16], 44);      await shot('gz_f_wide');
  await cam([1.28, 2.30, 1.36], [1.30, 2.20, 2.20], 50);      await shot('gz_g_wide2');

  console.log('cam: ' + JSON.stringify(await pg.evaluate(() => window.__cam)));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
