// 逐件单独渲染缩略图（白底、只截 canvas）：_sheet/NNN.png + map.json
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9148, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 1000 });
  await pg.goto('http://127.0.0.1:9148/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const rect = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.controls.update = () => {};                 // 主循环别再改我的相机
    v.scene.background = new THREE.Color(0xf2f4f7);
    for (const sel of ['.hud', '.toolbar', '#card-info', '.labelLayer', 'header', 'aside', '.side', '.topbar']) {
      document.querySelectorAll(sel).forEach(e => e.style.display = 'none');
    }
    const rc = v.renderer.domElement.getBoundingClientRect();
    window.__shoot = (i) => {
      const m = v.meshes[i]; if (!m) return null;
      v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
      m.visible = true;
      for (const bt of v.batches) bt.visible = false;
      v.scene.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m);
      const c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      const R = Math.max(s.length(), 0.04);
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(c.x + R * 0.75, c.y + R * 0.62, c.z + R * 1.35);
      v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
      return { name: m.name, cn: m.userData.cn || '', c: [c.x, c.y, c.z], mm: [s.x, s.y, s.z] };
    };
    return [Math.round(rc.left), Math.round(rc.top), Math.round(rc.width), Math.round(rc.height)];
  });
  const n = await pg.evaluate(() => window.__twin.meshes.length);
  const map = [];
  const clip = { x: rect[0], y: rect[1], width: Math.min(rect[2], 700), height: Math.min(rect[3], 700) };
  for (let i = 0; i < n; i++) {
    const info = await pg.evaluate(i => window.__shoot(i), i);
    await new Promise(r => setTimeout(r, 45));
    const buf = await pg.screenshot({ type: 'png', clip });
    fs.writeFileSync(path.join(ROOT, '_sheet', String(i).padStart(3, '0') + '.png'), buf);
    map.push({ i, ...info });
  }
  fs.writeFileSync(path.join(ROOT, '_sheet', 'map.json'), JSON.stringify(map, null, 1));
  console.log('done', n, clip);
  await b.close(); server.close();
})();
