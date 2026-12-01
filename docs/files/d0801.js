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
  await new Promise(r => server.listen(9285, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9285/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 保留 App 默认相机；只显示工装45 的克隆
    const m = v.root.getObjectByName('工作台_工装45');
    const clone = m.clone(); clone.visible = true;
    clone.material = new THREE.MeshStandardMaterial({ color: 0xffb020, roughness: 0.5 });
    m.parent.add(clone);
    v.scene.traverse(o => { if (o.isMesh && o !== clone) o.visible = false; });
    // 在锚点放红球（前中）
    const g = m.geometry.boundingBox;
    const at = [0.6490, 0.5150, 0.8703];
    const p = new THREE.Vector3(g.min.x + (g.max.x - g.min.x) * at[0], g.min.y + (g.max.y - g.min.y) * at[1], g.min.z + (g.max.z - g.min.z) * at[2]).applyMatrix4(m.matrixWorld);
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
    s1.position.copy(p); v.scene.add(s1);
    // 固定台锚点（bbox 顶心）红球
    const p2 = new THREE.Vector3((g.min.x + g.max.x) / 2, g.max.y, (g.min.z + g.max.z) / 2).applyMatrix4(m.matrixWorld);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff2255 }));
    s2.position.copy(p2); v.scene.add(s2);
    window.__p1 = p; window.__p2 = p2;
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/iso45_default.png') });
  const st = await pg.evaluate(() => {
    const v = window.__twin, W = v.stage.getBoundingClientRect();
    const pr = (p) => { const q = p.clone().project(v.camera); return [Math.round((q.x * 0.5 + 0.5) * W.width + W.left), Math.round((-q.y * 0.5 + 0.5) * W.height + W.top)]; };
    return `盖子台锚点屏幕=${pr(window.__p1)}  固定台锚点屏幕=${pr(window.__p2)}`;
  });
  console.log(st);
  // 近景
  await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.fov = 26; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.98, 2.34, 0.72); v.controls.target.set(0.416, 2.02, 0.180); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/iso45_near.png') });
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
