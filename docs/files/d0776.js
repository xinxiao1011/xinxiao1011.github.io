const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9101, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 1000 });
  await pg.goto('http://127.0.0.1:9101/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const rep = await pg.evaluate(() => {
    const v = window.__twin;
    // 关掉自动旋转与动画，固定姿态
    v.setAutoRotate(false);
    const COLORS = [0xff3b30, 0x34c759, 0x0a84ff, 0xffd60a, 0xff2d95, 0x00e5ff];
    const log = [];
    // 隐藏所有批处理网格（把场景清空，只留上色的 6 件）
    v.scene.traverse(o => {
      if (o.isMesh && o.name && o.name.startsWith('batch')) { o.visible = false; log.push('hid ' + o.name); }
    });
    if (v.batches) v.batches.forEach(b => { b.visible = false; });
    v.labels.forEach((L, i) => {
      const m = L.mesh;
      m.visible = true;
      const mat = m.material.clone();
      mat.color?.setHex(COLORS[i]);
      if (mat.emissive) mat.emissive.setHex(COLORS[i]);
      mat.emissiveIntensity = 0.55;
      mat.transparent = false;
      mat.opacity = 1;
      m.material = mat;
      m.castShadow = false; m.receiveShadow = false;
      log.push(`${L.spec.text} <- ${m.name}`);
    });
    // 相机：与默认视角一致，对准机械臂
    const s = v.normalizeScale, p = v.root.position;
    const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
    const C = cv([0.42, -1.02, 1.25]);
    v.controls.minDistance = 0.05;
    v.camera.position.set(C[0] + 1.55, C[1] + 0.95, C[2] + 1.75);
    v.controls.target.set(C[0], C[1], C[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
    return log;
  });
  console.log(rep.join('\n'));
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'id2.png') });
  await b.close(); server.close();
})();
