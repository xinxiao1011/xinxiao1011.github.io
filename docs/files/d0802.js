const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9286, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 860 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9286/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const info = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const m = v.root.getObjectByName('工作台_工装45');
    const clone = m.clone(); clone.visible = true;
    clone.material = new THREE.MeshStandardMaterial({ color: 0xf2c66a, roughness: 0.65 });
    m.parent.add(clone);
    v.scene.traverse(o => { if (o.isMesh && o !== clone) o.visible = false; });
    const rc = new THREE.Raycaster();
    const cands = [
      ['1', 0.50, 0.28, 0xff2255],
      ['2', 0.53, 0.30, 0x00e5ff],
      ['3', 0.50, -0.10, 0x22ff66],
      ['4', 0.44, 0.06, 0x9b5cff],
      ['5', 0.55, 0.10, 0xff8800],
    ];
    const L = [];
    for (const [n, x, z, col] of cands) {
      rc.set(new THREE.Vector3(x, 2.3, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
      if (!h) { L.push(n + ' 无命中'); continue; }
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), new THREE.MeshBasicMaterial({ color: col }));
      sph.position.copy(h.point); v.scene.add(sph);
      L.push(`#${n} 球在 (${x}, ${z}) y=${h.point.y.toFixed(4)}`);
    }
    v.camera.fov = 28; v.camera.updateProjectionMatrix();
    v.camera.position.set(1.75, 3.10, 1.55); v.controls.target.set(0.416, 2.00, 0.150); v.controls.update();
    return L.join('\n');
  });
  console.log(info);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/iso45_multi.png') });
  // 俯视
  await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.position.set(0.416, 3.35, 0.16); v.controls.target.set(0.416, 2.01, 0.16); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 450));
  await pg.screenshot({ path: path.join(ROOT, '_checks/iso45_multi_top.png') });
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
