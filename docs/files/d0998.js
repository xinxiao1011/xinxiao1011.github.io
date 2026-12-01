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
  await new Promise(r => server.listen(9262, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9262/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));

  const rep = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const m = v.root.getObjectByName('工作台_工装105');
    const bb = new THREE.Box3().setFromObject(m);
    // 顶点密度统计：看这块是不是一个斜板（顶面 y 随 x/z 线性变化）
    const pos = m.geometry.attributes.position;
    const vv = new THREE.Vector3();
    // 顶面扫描：足迹 9x9 竖直射线
    const rc = new THREE.Raycaster();
    L.push('足迹顶面高程（行=z 由小到大，列=x 由小到大）：');
    const N = 9;
    for (let j = 0; j < N; j++) {
      const row = [];
      const pz = bb.min.z + (bb.max.z - bb.min.z) * (j + 0.5) / N;
      for (let i = 0; i < N; i++) {
        const px = bb.min.x + (bb.max.x - bb.min.x) * (i + 0.5) / N;
        rc.set(new THREE.Vector3(px, bb.max.y + 0.3, pz), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
        row.push(h ? h.point.y.toFixed(3) : ' --- ');
      }
      L.push('  z=' + pz.toFixed(3) + '  ' + row.join(' '));
    }
    // 顶点数 + 局部 bbox
    L.push('顶点数=' + pos.count + '  三角数=' + (m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3));
    const g = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    L.push('geo bbox min=' + JSON.stringify(g.min.toArray().map(n=>+n.toFixed(4))) + ' max=' + JSON.stringify(g.max.toArray().map(n=>+n.toFixed(4))));
    return L.join('\n');
  });
  console.log(rep);

  // 隔离渲染：只显示这块（克隆一份 + 高亮材质）
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const m = v.root.getObjectByName('工作台_工装105');
    const clone = m.clone();
    clone.visible = true;
    clone.material = new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.55, metalness: 0.1 });
    clone.name = 'ISO_105';
    m.parent.add(clone);
    v.scene.traverse(o => { if (o.isMesh && o !== clone) o.visible = false; });
    window.__iso = clone;
    const bb = new THREE.Box3().setFromObject(clone);
    window.__isoC = bb.getCenter(new THREE.Vector3());
    window.__isoS = bb.getSize(new THREE.Vector3());
  });
  const shots = [
    ['iso105_iso', [1.6, 1.4, 1.6]],
    ['iso105_side', [0.0, 0.25, 1.7]],
    ['iso105_top', [0.02, 1.7, 0.02]],
  ];
  for (const [nm, d] of shots) {
    await pg.evaluate((d) => {
      const v = window.__twin, c = window.__isoC, s = window.__isoS;
      const r = Math.max(s.x, s.y, s.z) * 1.9 + 0.5;
      v.camera.fov = 32; v.camera.updateProjectionMatrix();
      v.camera.position.set(c.x + d[0] * r / 1.7, c.y + d[1] * r / 1.7, c.z + d[2] * r / 1.7);
      v.controls.target.copy(c); v.controls.update();
    }, d);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + nm + '.png') });
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
