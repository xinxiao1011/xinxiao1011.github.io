/**
 * 第 130 轮：按件名正则隔离渲染（自动对焦到该组包围盒）。
 *   node tools/qa/solo130.js OUT.png "REGEX" [az=45] [el=28] [pad=2.2]
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const OUTDIR = path.join(__dirname, '_scratch', 'round130');
const PORT = 9550;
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
  const [out, pat, az = 45, el = 28, pad = 2.2] = process.argv.slice(2);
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
  const info = await pg.evaluate((pat, az, el, pad) => {
    const T = window.__THREE, v = window.__twin;
    v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const re = new RegExp(pat);
    v.scene.traverse(o => { if (o.isMesh) o.visible = re.test(o.name || ''); });
    for (const bt of v.batches || []) if (bt.isMesh) bt.visible = re.test(bt.name || '');
    const box = new T.Box3();
    v.scene.traverse(o => { if (o.isMesh && o.visible && o.geometry) box.union(new T.Box3().setFromObject(o)); });
    const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3());
    const rad = s.length() / 2;
    const A = az * Math.PI / 180, E = el * Math.PI / 180;
    const dist = rad * pad + 0.15;
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e5;
    v.camera.position.set(
      c.x + Math.cos(E) * Math.cos(A) * dist,
      c.y + Math.sin(E) * dist,
      c.z + Math.cos(E) * Math.sin(A) * dist,
    );
    v.controls.target.copy(c);
    v.camera.near = 0.01; v.camera.far = 1e4;
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    const r2 = v.renderer.domElement.getBoundingClientRect();
    return { rect: [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)],
      size: s.toArray().map(n => +(n * 419.1).toFixed(0)), c: c.toArray().map(n => +n.toFixed(3)), dist: +dist.toFixed(3) };
  }, pat, Number(az), Number(el), Number(pad));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUTDIR, out), clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); srv.close();
})();
