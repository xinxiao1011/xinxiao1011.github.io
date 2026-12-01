/* 第 142 轮 · 探针 E：腕部 mesh 到底是什么形状（AABB 0.64×0.59×0.60 明显大于腕部模块）
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9716;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round142';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 760, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  const stat = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const pos = w.geometry.attributes.position;
    const dp = [];
    for (let i = 0; i < pos.count; i++) dp.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    const n = pos.count;
    const ax = [], ay = [], az = [], ad = [];
    for (let i = 0; i < n; i++) { ax.push(dp[i * 3]); ay.push(dp[i * 3 + 1]); az.push(dp[i * 3 + 2]); }
    ax.sort((p, q) => p - q); ay.sort((p, q) => p - q); az.sort((p, q) => p - q);
    const q = (arr, f) => +arr[Math.min(arr.length - 1, Math.floor(arr.length * f))].toFixed(4);
    return {
      n,
      localX: [q(ax, 0), q(ax, 0.01), q(ax, 0.5), q(ax, 0.99), q(ax, 1)],
      localY: [q(ay, 0), q(ay, 0.01), q(ay, 0.5), q(ay, 0.99), q(ay, 1)],
      localZ: [q(az, 0), q(az, 0.01), q(az, 0.5), q(az, 0.99), q(az, 1)],
      scale: w.scale.toArray(),
      parent: w.parent && w.parent.name,
      matrix: w.matrixWorld.elements.map(x => +x.toFixed(3)),
    };
  });
  console.log(JSON.stringify(stat, null, 1));

  /* 只留腕部（白）+ 摄像头1（红），拍摄三视图 —— 拉远到 2.2 m 看清整体 */
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    for (const s of ['.topbar', '.panel--left', '.panel--right', '.footer', '.hud', '.card-info', '.toolbar', '.vp', '#labels']) {
      document.querySelectorAll(s).forEach(e => e.style.display = 'none');
    }
    const st = document.getElementById('stage');
    st.style.position = 'fixed'; st.style.inset = '0'; st.style.width = '100vw'; st.style.height = '100vh'; st.style.zIndex = '99';
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.inset = '0'; cv.style.width = '100vw'; cv.style.height = '100vh';
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);

    const cam = v.root.getObjectByName('工作台_工装67');
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let p = o, keep = false;
      while (p) { if (p === cam || p === w) { keep = true; break; } p = p.parent; }
      o.visible = keep;
    });
    cam.material = cam.material.clone();
    cam.material.color.set(0xff2d55);
    cam.material.emissive && cam.material.emissive.set(0x400000);
    w.material = w.material.clone();
    w.material.color.set(0xdfe7ee);
    w.material.emissive && w.material.emissive.set(0x000000);

    window.__cam = (px, py, pz, tx, ty, tz) => {
      v.camera.position.set(px, py, pz);
      v.camera.up.set(0, 1, 0);
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.controls.target.set(tx, ty, tz);
      v.camera.lookAt(new T.Vector3(tx, ty, tz));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    };
  });

  const t = [0.95, 2.62, 0.76];
  const views = [
    ['wr_top', [t[0] - 0.05, t[1] + 1.55, t[2] - 0.15]],
    ['wr_front', [t[0] + 0.15, t[1] + 0.55, t[2] - 1.85]],
    ['wr_side', [t[0] + 1.9, t[1] + 0.45, t[2] - 0.25]],
    ['wr_iso', [t[0] + 1.25, t[1] + 1.05, t[2] - 1.35]],
  ];
  for (const [nm, p] of views) {
    await pg.evaluate((p, t) => window.__cam(p[0], p[1], p[2], t[0], t[1], t[2]), p, t);
    await new Promise(r => setTimeout(r, 280));
    await pg.screenshot({ path: path.join(ROOT, OUT, nm + '.png') });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
