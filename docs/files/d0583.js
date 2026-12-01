const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9698;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, vp = window.__vision, fa = v.flowAction, T = window.__THREE;
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.4) break; fa.update(1 / 60); }
    vp.update(0.016);
    const gl = v.renderer.getContext();
    const cv = v.renderer.domElement;
    const r = vp._rect;
    /* 同一任务内：主渲染 → 取像素 → 副渲染 → 再取像素 */
    v.renderer.setScissorTest(false);
    v.renderer.setViewport(0, 0, cv.clientWidth, cv.clientHeight);
    v.renderer.render(v.scene, v.camera);
    const px = (x, y) => { const a = new Uint8Array(4); gl.readPixels(x, cv.height - y - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); return Array.from(a); };
    const before = px(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
    const st0 = { vp: v.renderer.getViewport(new T.Vector4()).toArray(), sc: v.renderer.getScissorTest() };
    vp._live = true;
    vp.render(v.renderer);
    const after = px(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
    const after2 = px(Math.round(r.x + 10), Math.round(r.y + 10));
    /* 再试：把副相机抄成主相机 */
    vp.cam.position.copy(v.camera.position);
    vp.cam.quaternion.copy(v.camera.quaternion);
    vp.cam.fov = v.camera.fov; vp.cam.updateProjectionMatrix();
    vp.render(v.renderer);
    const clone = px(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
    return { r, before, after, after2, clone, st0, camPos: vp.cam.position.toArray().map(n => +n.toFixed(2)) };
  });
  console.log(JSON.stringify(out, null, 1));
  console.log('ERR', JSON.stringify(errs));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
