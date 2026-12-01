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
  await new Promise(r => server.listen(9287, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9287/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const sr = v.stage.getBoundingClientRect();
    const m = v.root.getObjectByName('工作台_工装45');
    const g = m.geometry.boundingBox, inv = m.matrixWorld.clone().invert();
    const fix = (v.labels || []).find(o => o.spec.text === '固定台').dot.getBoundingClientRect();
    const fdot = [fix.left + fix.width / 2, fix.top + fix.height / 2];
    const proj = (p) => { const q = p.clone().project(v.camera); return [(q.x * 0.5 + 0.5) * sr.width + sr.left, (-q.y * 0.5 + 0.5) * sr.height + sr.top]; };
    const rc = new THREE.Raycaster();
    const pts = [[0.44, 0.06], [0.47, 0.06], [0.50, -0.10], [0.47, 0.20], [0.44, 0.20], [0.47, 0.30]];
    for (const [x, z] of pts) {
      rc.set(new THREE.Vector3(x, 2.3, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
      if (!h) { L.push(`(${x},${z}) 无命中`); continue; }
      const w = h.point, local = w.clone().applyMatrix4(inv);
      const at = [(local.x - g.min.x) / (g.max.x - g.min.x), (local.y - g.min.y) / (g.max.y - g.min.y), (local.z - g.min.z) / (g.max.z - g.min.z)];
      const sp = proj(w);
      L.push(`(${x},${z}) y=${w.y.toFixed(4)} at=[${at.map(n => n.toFixed(4)).join(', ')}] 距固定台=${Math.round(Math.hypot(sp[0] - fdot[0], sp[1] - fdot[1]))}px`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
