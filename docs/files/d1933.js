// 台面区域网格巡检：按目标点逐个渲染（保留全场景），输出到 PREFIX_xxx.png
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
const PREFIX = process.argv[2] || '_checks/sw';
const DIST = parseFloat(process.env.DIST || '0.55');
const EL = parseFloat(process.env.EL || '12');
const AZ = parseFloat(process.env.AZ || '20');
const X0 = parseFloat(process.env.X0 || '-0.50'), X1 = parseFloat(process.env.X1 || '0.45');
const Z0 = parseFloat(process.env.Z0 || '-1.05'), Z1 = parseFloat(process.env.Z1 || '0.50');
const NX = parseInt(process.env.NX || '4'), NZ = parseInt(process.env.NZ || '4');
const W = parseInt(process.env.W || '420'), H = parseInt(process.env.H || '360');
const TY = parseFloat(process.env.TY || '0.85');
(async () => {
  await new Promise(r => server.listen(9123, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const idx = [];
  let i = 0;
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const tx = X0 + (X1 - X0) * (NX === 1 ? 0.5 : ix / (NX - 1));
      const tz = Z0 + (Z1 - Z0) * (NZ === 1 ? 0.5 : iz / (NZ - 1));
      await pg.evaluate((tx, ty, tz, D, el, az) => {
        const v = window.__twin; v.setAutoRotate(false);
        const r = el * Math.PI / 180, a = az * Math.PI / 180;
        v.camera.position.set(tx + D * Math.cos(r) * Math.sin(a), ty + D * Math.sin(r), tz + D * Math.cos(r) * Math.cos(a));
        v.controls.target.set(tx, ty, tz);
        v.camera.updateMatrixWorld(true); v.controls.update();
      }, tx, TY, tz, DIST, EL, AZ);
      await new Promise(r => setTimeout(r, 220));
      const url = await pg.evaluate(() => { const v = window.__twin; v.renderer.render(v.scene, v.camera); return v.renderer.domElement.toDataURL('image/png'); });
      fs.writeFileSync(`${PREFIX}_${String(i).padStart(3, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
      idx.push(`${String(i).padStart(3, '0')}  x=${tx.toFixed(2)} z=${tz.toFixed(2)}`);
      i++;
    }
  }
  fs.writeFileSync(`${PREFIX}.txt`, idx.join('\n') + '\n');
  console.log('done', i);
  await b.close(); server.close();
})();
