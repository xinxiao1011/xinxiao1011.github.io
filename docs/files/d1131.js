// 探针（第 80 轮）：下料机械手末端夹爪现状（子件清单 + 多角度出图）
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
const OUT = path.join(ROOT, '_checks', 'ref');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9315, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9315/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  await pg.evaluate(() => {
    document.querySelectorAll('.overlay,.panel,.sidebar,#hud,.topbar,.statusbar,.dock,.toolbar').forEach(e => e.style.display = 'none');
    window.__twin.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; });
  });

  const info = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const g = v.scene.getObjectByName('下料机械手');
    if (!g) return { err: '未找到 下料机械手' };
    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    const out = [];
    g.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      const mm = (val, o0) => Math.round((val - o0) / K);
      out.push({
        name: o.name,
        mat: o.material && o.material.color ? '#' + o.material.color.getHexString() : '',
        tris: Math.round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3),
        // 局部 mm 坐标（相对立柱轴线 ∩ 导轨顶面）
        mmX: [mm(bb.min.x, OX), mm(bb.max.x, OX)],
        mmY: [mm(bb.min.y, OY), mm(bb.max.y, OY)],
        mmZ: [mm(bb.min.z, OZ), mm(bb.max.z, OZ)],
      });
    });
    return { origin: [g.position.x, g.position.y, g.position.z], scale: g.scale.x, children: out };
  });
  console.log(JSON.stringify(info, null, 1));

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

  // 末端整体中心（局部 mm x=97, y≈90, z=-26）—— 覆盖气缸顶 170 到白爪底 14
  const T = [0.908 + 97 * 0.00238555, 1.6979 + 92 * 0.00238555, 2.177 - 26 * 0.00238555];
  console.log('目标点 ' + JSON.stringify(T.map(n => +n.toFixed(4))));
  const R = 0.30;
  await cam([T[0], T[1] + 0.02, T[2] - R], T, 34);            await shot('cur_front');
  await cam([T[0] + R, T[1] + 0.02, T[2]], T, 34);             await shot('cur_plusX');
  await cam([T[0] - R, T[1] + 0.02, T[2]], T, 34);             await shot('cur_minusX');
  await cam([T[0], T[1] + 0.34, T[2] - 0.06], T, 34);          await shot('cur_top');
  await cam([T[0] + 0.22, T[1] + 0.15, T[2] - 0.24], T, 36);   await shot('cur_iso');
  await cam([T[0], T[1] - 0.30, T[2] - 0.10], [T[0], T[1] - 0.05, T[2]], 36); await shot('cur_below');
  await cam([T[0] + 0.16, T[1] - 0.06, T[2] - 0.22], [T[0], T[1] - 0.10, T[2]], 30); await shot('cur_jaw');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
