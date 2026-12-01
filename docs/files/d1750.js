/* 第 142 轮 · 出图 C：整场景 + 摄像头染红，四个方位近景看穿模
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9719;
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
  await pg.setViewport({ width: 1120, height: 840, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    a.update = () => { };
    v.scene.updateMatrixWorld(true);

    /* 全屏画布 */
    for (const s of ['.topbar', '.panel--left', '.panel--right', '.footer', '.hud', '.card-info', '.toolbar', '.vp']) {
      document.querySelectorAll(s).forEach(e => e.style.display = 'none');
    }
    const st = document.getElementById('stage');
    st.style.position = 'fixed'; st.style.inset = '0'; st.style.width = '100vw'; st.style.height = '100vh'; st.style.zIndex = '99';
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.inset = '0'; cv.style.width = '100vw'; cv.style.height = '100vh';
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);

    /* 关标签（viewer 的标签层） */
    if (v.labelEl) v.labelEl.style.display = 'none';
    document.querySelectorAll('[class*="label"]').forEach(e => { if (e.style) e.style.display = 'none'; });

    const cam = v.root.getObjectByName('工作台_工装67');
    cam.material = cam.material.clone();
    cam.material.color.set(0xff2d55);
    if (cam.material.emissive) cam.material.emissive.set(0x3a0008);

    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const wb = new T.Box3().setFromObject(w);
    const cb = new T.Box3().setFromObject(cam);
    window.__center = [
      (Math.max(wb.min.x, cb.min.x) + Math.min(wb.max.x, cb.max.x)) / 2,
      (Math.max(wb.min.y, cb.min.y) + Math.min(wb.max.y, cb.max.y)) / 2,
      (Math.max(wb.min.z, cb.min.z) + Math.min(wb.max.z, cb.max.z)) / 2,
    ];
    window.__cam = (px, py, pz, tx, ty, tz, fov) => {
      v.camera.position.set(px, py, pz);
      v.camera.up.set(0, 1, 0);
      v.camera.fov = fov || 40; v.camera.updateProjectionMatrix();
      v.controls.target.set(tx, ty, tz);
      v.camera.lookAt(new T.Vector3(tx, ty, tz));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    };
    return { center: window.__center, visible: w.visible, wtype: w.type };
  });
  console.log(JSON.stringify(info));

  const c = info.center;
  const views = [
    ['v_mz', [c[0] + 0.30, c[1] + 0.18, c[2] - 0.80]],   // 从 -z 看
    ['v_pz', [c[0] - 0.55, c[1] + 0.25, c[2] + 0.85]],   // 从 +z 看
    ['v_px', [c[0] + 0.95, c[1] + 0.30, c[2] - 0.55]],   // 从 +x 看
    ['v_top', [c[0] + 0.05, c[1] + 0.95, c[2] - 0.45]],  // 俯视
  ];
  for (const [nm, p] of views) {
    await pg.evaluate((p, c) => window.__cam(p[0], p[1], p[2], c[0], c[1], c[2], 42), p, c);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(ROOT, OUT, nm + '.png') });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
