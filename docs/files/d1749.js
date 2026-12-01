/* 第 142 轮 · 出图 B：把摄像头1染红、腕部留白，只留这两组件，拍清楚「谁插进谁」
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9713;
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
  await pg.setViewport({ width: 1100, height: 820, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  await pg.evaluate(() => {
    const v = window.__twin, a = v.flowAction;
    a.__raw = a.update.bind(a); a.update = () => { };
    a.trigger();
    window.__seek = (n) => { for (let i = 0; i < n; i++) a.__raw(1 / 60); };

    const T = window.__THREE;
    const cam = v.root.getObjectByName('工作台_工装67');
    const j4 = v.root.getObjectByName('IRB_J4_WRIST');

    /* 只留「摄像头1 + 腕部子树」，其余可见性关掉；摄像头染红 */
    window.__iso = (on) => {
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        o.userData.__vis = o.visible;
      });
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        let p = o, keep = false;
        while (p) { if (p === cam || p === j4) { keep = true; break; } p = p.parent; }
        o.visible = on ? keep : true;
      });
      if (on) {
        cam.material = cam.material.clone();
        cam.material.color.set(0xff3355);
        cam.material.emissive && cam.material.emissive.set(0x330000);
        cam.material.transparent = true; cam.material.opacity = 0.92;
      }
    };

    /* 隐藏所有 HTML 覆盖层，只留 3D */
    for (const s of ['.hud', '.toolbar', '#card-info', '#labels', '.vp', '.topbar', '.docs', '.orders', '.telemetry', '.footer', '.leftbar', '.rightbar']) {
      document.querySelectorAll(s).forEach(e => e.style.display = 'none');
    }
    const st = document.getElementById('stage');
    if (st) { st.style.position = 'fixed'; st.style.inset = '0'; st.style.width = '100vw'; st.style.height = '100vh'; st.style.zIndex = '99'; }
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.inset = '0'; cv.style.width = '100vw'; cv.style.height = '100vh';
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    document.body.style.overflow = 'hidden';

    window.__cam = (px, py, pz, tx, ty, tz) => {
      v.camera.position.set(px, py, pz);
      v.camera.up.set(0, 1, 0);
      v.camera.fov = 34; v.camera.updateProjectionMatrix();
      v.controls.target.set(tx, ty, tz);
      v.camera.lookAt(new T.Vector3(tx, ty, tz));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    };
  });

  const frames = [1907, 2013, 2479, 4753, 6456, 13937, 24594, 27179, 29335, 30290];
  let cur = 0;
  for (const f of frames) {
    await pg.evaluate((f, cur) => window.__seek(f - cur), f, cur); cur = f;
    await pg.evaluate(() => {
      const v = window.__twin, T = window.__THREE;
      const j4 = v.root.getObjectByName('IRB_J4_WRIST');
      const cam = v.root.getObjectByName('工作台_工装67');
      const a = new T.Box3().setFromObject(j4), c = new T.Box3().setFromObject(cam);
      /* 取两者交叠区中心作为构图中心 */
      const t = new T.Vector3(
        (Math.max(a.min.x, c.min.x) + Math.min(a.max.x, c.max.x)) / 2,
        (Math.max(a.min.y, c.min.y) + Math.min(a.max.y, c.max.y)) / 2,
        (Math.max(a.min.z, c.min.z) + Math.min(a.max.z, c.max.z)) / 2);
      window.__cam(t.x - 0.80, t.y + 0.30, t.z - 0.95, t.x, t.y, t.z);
    });
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(ROOT, OUT, 'iso_' + f + '.png') });
  }

  /* 再拍一组「只染红摄像头、其余照常」的斜视图，便于对照实物 */
  await pg.evaluate(() => window.__iso(false));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    window.__cam(1.9, 2.95, -0.55, 1.0, 2.3, 0.8);
  });
  await new Promise(r => setTimeout(r, 260));
  await pg.screenshot({ path: path.join(ROOT, OUT, 'ctx_wide.png') });
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
