/* 第 142 轮 · 出图 D：把「那一小团区域」里的每个可见件染成不同颜色，一次拍清楚是谁插进腕部
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9725;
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

    for (const s of ['.topbar', '.panel--left', '.panel--right', '.footer', '.hud', '.card-info', '.toolbar', '.vp']) {
      document.querySelectorAll(s).forEach(e => e.style.display = 'none');
    }
    const st = document.getElementById('stage');
    st.style.position = 'fixed'; st.style.inset = '0'; st.style.width = '100vw'; st.style.height = '100vh'; st.style.zIndex = '99';
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.inset = '0'; cv.style.width = '100vw'; cv.style.height = '100vh';
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    document.querySelectorAll('div').forEach(e => { if (/label/i.test(e.className || '')) e.style.display = 'none'; });

    /* 区域里的可见件 */
    const R = new T.Box3(new T.Vector3(0.93, 2.50, 0.66), new T.Vector3(1.26, 2.86, 0.88));
    const COLORS = [0xff2d55, 0x22dd77, 0x2f7bff, 0xffcc00, 0xff00ff, 0x00ffff, 0xff8800, 0x9900ff];
    const picked = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (/^IRB_/.test(o.name)) return;                       // 腕部自己留白
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(R)) return;
      if (picked.length >= COLORS.length) return;
      const c = COLORS[picked.length];
      o.material = o.material.clone();
      o.material.color.set(c);
      if (o.material.emissive) o.material.emissive.set(c).multiplyScalar(0.25);
      picked.push({ name: o.name, cn: o.userData.cn || '', color: '#' + c.toString(16).padStart(6, '0'), bb: [bb.min.toArray().map(n => +n.toFixed(3)), bb.max.toArray().map(n => +n.toFixed(3))] });
    });

    window.__cam = (px, py, pz, tx, ty, tz, fov) => {
      v.camera.position.set(px, py, pz);
      v.camera.up.set(0, 1, 0);
      v.camera.fov = fov || 34; v.camera.updateProjectionMatrix();
      v.controls.target.set(tx, ty, tz);
      v.camera.lookAt(new T.Vector3(tx, ty, tz));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    };
    return picked;
  });
  info.forEach(p => console.log(`${p.color}  ${p.name}  ${p.cn}  ${JSON.stringify(p.bb)}`));

  const t = [1.03, 2.63, 0.76];
  const views = [
    ['c_mz', [t[0] + 0.06, t[1] - 0.10, t[2] - 0.62]],
    ['c_px', [t[0] + 0.72, t[1] + 0.16, t[2] - 0.28]],
    ['c_top', [t[0] + 0.20, t[1] + 0.62, t[2] - 0.30]],
  ];
  for (const [nm, p] of views) {
    await pg.evaluate((p, t) => window.__cam(p[0], p[1], p[2], t[0], t[1], t[2], 38), p, t);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(ROOT, OUT, nm + '.png') });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
