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
  await new Promise(r => server.listen(9279, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9279/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const sr = v.stage.getBoundingClientRect();
    const m = v.root.getObjectByName('工作台_工装45');
    const g = m.geometry.boundingBox;
    const inv = m.matrixWorld.clone().invert();
    const bb = new THREE.Box3().setFromObject(m);
    const fix = (v.labels || []).find(o => o.spec.text === '固定台');
    const fdr = fix.dot.getBoundingClientRect();
    const fdot = [fdr.left + fdr.width / 2, fdr.top + fdr.height / 2];
    const proj = (p) => { const q = p.clone().project(v.camera); return [(q.x * 0.5 + 0.5) * sr.width + sr.left, (-q.y * 0.5 + 0.5) * sr.height + sr.top]; };
    const rc = new THREE.Raycaster();
    const N = 7, rows = [];
    for (let j = 0; j < N; j++) {
      const row = [];
      const z = bb.min.z + (bb.max.z - bb.min.z) * (j + 0.5) / N;
      for (let i = 0; i < N; i++) {
        const x = bb.min.x + (bb.max.x - bb.min.x) * (i + 0.5) / N;
        rc.set(new THREE.Vector3(x, 2.3, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
        if (!h) { row.push('  ----  '); continue; }
        const w = h.point;
        const sp = proj(w);
        const d = Math.round(Math.hypot(sp[0] - fdot[0], sp[1] - fdot[1]));
        row.push((w.y > 2.03 ? 'H' : ' ') + String(d).padStart(3) + (w.y > 2.03 ? 'H' : ' '));
      }
      rows.push(`z=${z.toFixed(3)} | ` + row.join(' '));
    }
    L.push('默认视角：网格点到「固定台」圆点的屏幕距离(px)，H=高位凸台(>2.03)');
    L.push('固定台圆点=' + fdot.map(n => Math.round(n)) + '   板投影 89x55px 左右');
    L.push(...rows);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
