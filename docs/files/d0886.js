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
  await new Promise(r => server.listen(9265, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9265/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const m = v.root.getObjectByName('工作台_工装105');
    // 高亮副本：洋红
    const clone = m.clone(); clone.visible = true;
    clone.material = new THREE.MeshStandardMaterial({ color: 0xff2fd0, roughness: 0.5, metalness: 0.1 });
    m.parent.add(clone);
    // 锚点标记球
    const wb = new THREE.Box3().setFromObject(m);
    const g = m.geometry.boundingBox;
    const at = [0.5237, 0.7805, 0.4997];
    const p = new THREE.Vector3(
      g.min.x + (g.max.x - g.min.x) * at[0],
      g.min.y + (g.max.y - g.min.y) * at[1],
      g.min.z + (g.max.z - g.min.z) * at[2]
    ).applyMatrix4(m.matrixWorld);
    const sph = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
    sph.position.copy(p); v.scene.add(sph);
    window.__mkP = p.clone();
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.set(1.45, 2.95, -0.10);
    v.controls.target.set(0.62, 2.02, 0.70);
    v.controls.update();
    return `锚点世界=(${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)})`;
  });
  console.log(out);
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_checks/m105_wide.png') });
  // 更近
  await pg.evaluate(() => {
    const v = window.__twin, p = window.__mkP;
    v.camera.position.set(p.x + 0.62, p.y + 0.40, p.z - 0.52);
    v.controls.target.copy(p); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/m105_near.png') });
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
