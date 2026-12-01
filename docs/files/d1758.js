/* 实况图：完整界面 + 流程一第 2022 帧，镜头对着腕部与摄像头 1 安装座 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9753;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 900, deviceScaleFactor: 1.5 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1/60);
    a.stop();
    v.scene.updateMatrixWorld(true);
    v.controls.enabled = false; v.camera.up.set(0, 1, 0);
    v.camera.position.set(1.62, 3.02, 1.42);
    v.camera.lookAt(new T.Vector3(1.04, 2.70, 0.79));
    v.camera.fov = 33; v.camera.updateProjectionMatrix();
    v.controls.target.set(1.04, 2.70, 0.79); v.camera.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_checks/live142.png') });
  console.log('live142.png ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
