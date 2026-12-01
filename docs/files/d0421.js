const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const CAM = process.argv[2] || 'side';
const OUT = process.argv[3] || 'belt_color.png';
const BOX = (process.argv[4] || '-1,1.3,-2.1,-0.95,0.78,1.15').split(',').map(Number);
(async () => {
  await new Promise(r => server.listen(9103, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 860 });
  await pg.goto('http://127.0.0.1:9103/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const info = await pg.evaluate((BOX) => {
    const v = window.__twin;
    v.setAutoRotate(false);
    const s = v.normalizeScale, p = v.root.position;
    const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
    const C = cv([1.00, -1.50, 0.92]);
    v.controls.minDistance = 0.02;
    v.camera.position.set(C[0] + 0.55, C[1] + 0.86, C[2] + 0.86);
    v.controls.target.set(C[0] - 0.06, C[1] + 0.02, C[2] - 0.02);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);

    // 世界包围盒（用 matrixWorld 变换几何包围盒 8 角）
    const xf = (m, q) => { const e = m.elements; return [e[0]*q[0]+e[4]*q[1]+e[8]*q[2]+e[12], e[1]*q[0]+e[5]*q[1]+e[9]*q[2]+e[13], e[2]*q[0]+e[6]*q[1]+e[10]*q[2]+e[14]]; };
    const bboxOf = o => {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, MW = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(MW, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      return [[0,1,2].map(k=>Math.min(...pts.map(q=>q[k]))), [0,1,2].map(k=>Math.max(...pts.map(q=>q[k])))];
    };
    // 换算回“模型坐标”（除以 rootScale 去掉缩放）
    const S = v.normalizeScale;
    const toModel = (w) => [ (w[0]-p.x)/S, (p.z-w[2])/S, (w[1]-p.y)/S ];

    const PALETTE = [0xff3b30,0x34c759,0x0a84ff,0xffd60a,0xff2d95,0x00e5ff,0xff9f0a,0xbf5af2,0x64d2ff,0x30d158,0xff6482,0xac8e68,0x5e5ce6,0xffd1dc,0x8e8e93,0x00ffa3];
    const picked = [];
    v.meshes.forEach(m => {
      if (!m.isMesh || !m.geometry) return;
      const [mn, mx] = bboxOf(m);
      const c = toModel([(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2]);
      if (!(c[0]>BOX[0] && c[0]<BOX[1] && c[1]>BOX[2] && c[1]<BOX[3] && c[2]>BOX[4] && c[2]<BOX[5])) return;
      picked.push({ m, c, name: m.name, size: [
        (mx[0]-mn[0])/S, (mx[2]-mn[2])/S, (mx[1]-mn[1])/S
      ] });
    });
    // 隐藏所有批次，逐个上色
    v.scene.traverse(o => { if (o.isMesh && o.userData && o.userData.isBatch) o.visible = false; });
    v.batches.forEach(o => { o.visible = false; });
    const legend = [];
    picked.forEach((it, i) => {
      const col = PALETTE[i % PALETTE.length];
      it.m.visible = true;
      const mat = it.m.material.clone();
      if (mat.color) mat.color.setHex(col);
      if (mat.emissive) { mat.emissive.setHex(col); mat.emissiveIntensity = 0.5; }
      mat.transparent = false; mat.opacity = 1;
      mat.map = null; mat.metalness = 0; mat.roughness = 0.8;
      it.m.material = mat;
      it.m.castShadow = false; it.m.receiveShadow = false;
      legend.push(`${String(i).padStart(2)} #${col.toString(16).padStart(6,'0')} ${it.name} @(${it.c[0].toFixed(3)},${it.c[1].toFixed(3)},${it.c[2].toFixed(3)}) ${it.size.map(v=>Math.round(v*1000)).join('x')}mm`);
    });
    return { legend, dbg: { meshes: v.meshes.length, picked: picked.length, S: v.normalizeScale, root: [p.x, p.y, p.z] } };
  }, BOX);
  console.log(JSON.stringify(info.dbg));
  console.log(info.legend.join('\n'));
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks', OUT) });
  await b.close(); server.close();
})();
