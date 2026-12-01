/**
 * 第 130 轮：给一个世界包围盒，列出落在里面的所有件（含网格数/尺寸），
 * 并把它们单独渲染出来，用来确认一套工装由哪些零件组成。
 *   node tools/qa/box_parts130.js X0 Y0 Z0 X1 Y1 Z1 OUT.png [az el pad]
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const OUTDIR = path.join(__dirname, '_scratch', 'round130');
const PORT = 9551;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  const a = process.argv.slice(2);
  const [x0, y0, z0, x1, y1, z1] = a.slice(0, 6).map(Number);
  const out = a[6] || 'box.png';
  const az = Number(a[7] ?? 60), el = Number(a[8] ?? 30), pad = Number(a[9] ?? 2.4);

  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const res = await pg.evaluate((x0, y0, z0, x1, y1, z1, az, el, pad) => {
    const T = window.__THREE, v = window.__twin;
    v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const q = new T.Box3(new T.Vector3(x0, y0, z0), new T.Vector3(x1, y1, z1));
    const inside = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(q)) return;
      inside.push({ o, bb });
    });
    // 统计名字
    const names = new Map();
    for (const it of inside) {
      const nm = it.o.name || '(无名)';
      const e2 = names.get(nm) || { n: 0, box: new T.Box3() };
      e2.n++; e2.box.union(it.bb);
      names.set(nm, e2);
    }
    const rows = [...names.entries()].map(([nm, e2]) => ({
      nm, n: e2.n,
      size: e2.box.getSize(new T.Vector3()).toArray().map(n => +(n * 419.1).toFixed(0)),
      c: e2.box.getCenter(new T.Vector3()).toArray().map(n => +n.toFixed(3)),
    })).sort((p, q2) => p.nm.localeCompare(q2.nm, 'zh'));
    // 只显示这些件
    const keep = new Set(inside.map(it => it.o));
    v.scene.traverse(o => { if (o.isMesh) o.visible = keep.has(o); });
    const box = new T.Box3();
    for (const it of inside) box.union(it.bb);
    const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3());
    const rad = s.length() / 2;
    const A = az * Math.PI / 180, E = el * Math.PI / 180, dist = rad * pad + 0.1;
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e5;
    v.camera.position.set(c.x + Math.cos(E) * Math.cos(A) * dist, c.y + Math.sin(E) * dist, c.z + Math.cos(E) * Math.sin(A) * dist);
    v.controls.target.copy(c);
    v.camera.near = 0.01; v.camera.far = 1e4;
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    const r2 = v.renderer.domElement.getBoundingClientRect();
    return { rows, n: inside.length, rect: [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)] };
  }, x0, y0, z0, x1, y1, z1, az, el, pad);
  console.log('meshes inside:', res.n);
  for (const r of res.rows) console.log(String(r.n).padStart(3), r.nm.padEnd(18), r.size.join('x').padEnd(14), r.c.join(','));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUTDIR, out), clip: { x: res.rect[0], y: res.rect[1], width: res.rect[2], height: res.rect[3] } });
  await b.close(); srv.close();
})();
