// 对若干候选逐个近摄（保持全场景），输出 PREFIX_00x.png
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const NAMES = process.argv.slice(3);
const PREFIX = process.argv[2];
const D = parseFloat(process.env.DIST || '0.40');
const EL = parseFloat(process.env.EL || '12');
const AZ = parseFloat(process.env.AZ || '20');
(async () => {
  await new Promise(r => server.listen(9125, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9125/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const idx = [];
  for (let i = 0; i < NAMES.length; i++) {
    const n = NAMES[i];
    const c = await pg.evaluate((n, D, el, az) => {
      const v = window.__twin; v.setAutoRotate(false); if (v.toggleLabels) v.toggleLabels(false);
      const o = v.root.getObjectByName(n); if (!o) return null;
      const bb = new v.camera.position.constructor(); // 占位
      const box = new (v.controls.target.constructor)(); // 占位
      const b3 = { min: { x: 1e9, y: 1e9, z: 1e9 }, max: { x: -1e9, y: -1e9, z: -1e9 } };
      o.updateWorldMatrix(true, false);
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const V = v.camera.position.constructor; const p = new V();
      for (let k = 0; k < 8; k++) {
        p.set((k & 1) ? g.boundingBox.max.x : g.boundingBox.min.x, (k & 2) ? g.boundingBox.max.y : g.boundingBox.min.y, (k & 4) ? g.boundingBox.max.z : g.boundingBox.min.z).applyMatrix4(o.matrixWorld);
        b3.min.x = Math.min(b3.min.x, p.x); b3.min.y = Math.min(b3.min.y, p.y); b3.min.z = Math.min(b3.min.z, p.z);
        b3.max.x = Math.max(b3.max.x, p.x); b3.max.y = Math.max(b3.max.y, p.y); b3.max.z = Math.max(b3.max.z, p.z);
      }
      const cx = (b3.min.x + b3.max.x) / 2, cy = (b3.min.y + b3.max.y) / 2, cz = (b3.min.z + b3.max.z) / 2;
      const r = el * Math.PI / 180, a = az * Math.PI / 180;
      v.camera.position.set(cx + D * Math.cos(r) * Math.sin(a), cy + D * Math.sin(r), cz + D * Math.cos(r) * Math.cos(a));
      v.controls.target.set(cx, cy, cz);
      v.camera.updateMatrixWorld(true); v.controls.update();
      return { c: [cx, cy, cz].map(x => +x.toFixed(3)) };
    }, n, D, EL, AZ);
    await new Promise(r => setTimeout(r, 260));
    if (!c) { console.log('MISS', n); continue; }
    await pg.screenshot({ path: `${PREFIX}_${String(i).padStart(3, '0')}.png`, clip: { x: 340, y: 250, width: 520, height: 420 } });
    idx.push(`${String(i).padStart(3, '0')} ${n} c=${c.c.join(',')}`);
    process.stdout.write('.');
  }
  fs.writeFileSync(`${PREFIX}.txt`, idx.join('\n') + '\n');
  console.log('\ndone');
  await b.close(); server.close();
})();
