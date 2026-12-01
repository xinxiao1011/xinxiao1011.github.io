// 截图末端放置台(工装01)，看它上面放夹爪的位置
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9202, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9202/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const THREE = window.__THREE; const v = window.__twin;
    v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0);
    const o = v.root.getObjectByName('工作台_工装01');
    const bb = new THREE.Box3().setFromObject(o);
    const c = bb.getCenter(new THREE.Vector3());
    v.controls.enabled = false;
    v.camera.position.set(c.x + 1.2, c.y + 1.0, c.z + 1.0);
    v.camera.lookAt(c);
    v.camera.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks/place01_shot.png') });
  // 再拍一个更俯视的
  await pg.evaluate(() => {
    const THREE = window.__THREE; const v = window.__twin;
    const o = v.root.getObjectByName('工作台_工装01');
    const bb = new THREE.Box3().setFromObject(o);
    const c = bb.getCenter(new THREE.Vector3());
    v.camera.position.set(c.x, c.y + 2.2, c.z + 0.05);
    v.camera.lookAt(c);
    v.camera.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks/place01_top.png') });
  await b.close(); server.close();
})();
