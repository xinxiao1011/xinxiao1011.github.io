// 单独渲染 工装71（HMI 控制台）本体，只截 WebGL 画布
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9265, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9265/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const views = [
    ['solo_front', [0.831, 0.5562, 0], 2.3, 25],
    ['solo_iso', [0.93, 0.62, -0.60], 2.5, 25],
    ['solo_right', [0.55, 0.75, 0.62], 2.5, 25],
  ];
  for (const [name, dir, dist, fov] of views) {
    const c = await pg.evaluate(({ dir, dist, fov }) => {
      const THREE = window.__THREE, v = window.__twin;
      v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      const keep = v.root.getObjectByName('工作台_工装71');
      v.root.traverse(o => { if (o.isMesh && o !== keep) o.visible = false; });
      const panel = v.scene.getObjectByName('HMI_PANEL');
      if (panel) panel.visible = false;
      const bx = new THREE.Box3().setFromObject(keep);
      const ct = bx.getCenter(new THREE.Vector3());
      const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(ct).add(d.multiplyScalar(dist));
      v.controls.target.copy(ct); v.controls.update(); v.camera.updateMatrixWorld(true);
      return { c: [+ct.x.toFixed(3), +ct.y.toFixed(3), +ct.z.toFixed(3)] };
    }, { dir, dist, fov });
    await new Promise(r => setTimeout(r, 350));
    const el = await pg.$('canvas');
    await el.screenshot({ path: path.join(ROOT, '_checks', name + '.png') });
    console.log(name, JSON.stringify(c));
  }
  await b.close(); server.close();
})();
