const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8991, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8991/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 停在 t=0，量夹爪与附近件的世界坐标
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(0);
    v.animActions.forEach(a => { a.paused = true; });
    v.scene.updateMatrixWorld(true);
    const out = [];
    v.meshes.forEach(m => {
      if (!/夹爪/.test(m.name)) return;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      out.push({ n: m.name, mn: bb.min.toArray().map(x => +x.toFixed(4)), mx: bb.max.toArray().map(x => +x.toFixed(4)) });
    });
    return { grip: out, s: v.normalizeScale, p: v.root.position.toArray() };
  });
  console.log('### scale', info.s, 'root', info.p.map(x => +x.toFixed(3)));
  info.grip.forEach(g => console.log('  ' + g.n.padEnd(22), 'x', g.mn[0] + '~' + g.mx[0], 'y', g.mn[1] + '~' + g.mx[1], 'z', g.mn[2] + '~' + g.mx[2]));

  // 拍一张夹爪附近特写（与用户视角接近：斜前上方看末端）
  const cam = [0.42, -1.42, 1.62], tgt = [0.44, -1.24, 1.42];
  await pg.evaluate((cam, tgt) => {
    const v = window.__twin, s = v.normalizeScale, p = v.root.position;
    const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
    const C = cv(cam), T = cv(tgt);
    v.controls.minDistance = 0.02;
    v.camera.position.set(C[0], C[1], C[2]);
    v.controls.target.set(T[0], T[1], T[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
  }, cam, tgt);
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'k_grip_ctx.png') });
  console.log('SHOT k_grip_ctx');
  await b.close(); server.close();
})();
