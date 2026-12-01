// 探针：沿柱脚所在区域扫描地面高度（自上而下射线），找出台面/导轨台阶边界
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9345, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9345/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const G = v.unloadArm.group;
    const self = new Set(); G.traverse(o => o.isMesh && self.add(o));
    const rc = new TH.Raycaster(); rc.far = 1.2;
    const rows = [];
    for (const z of [2100, 2130, 2160, 2190, 2220, 2250]) {
      const line = [];
      for (let x = 860; x <= 1220; x += 20) {
        rc.set(new TH.Vector3(x / 1000, 1.72, z / 1000), new TH.Vector3(0, -1, 0));
        const h = rc.intersectObjects(v.scene.children, true).find(q => q.object.visible && !self.has(q.object));
        line.push(h ? Math.round(h.point.y * 1000) : '--');
      }
      rows.push({ z, line });
    }
    return { xs: Array.from({ length: 19 }, (_, i) => 860 + i * 20), rows };
  });
  console.log('x:     ', out.xs.map(v => String(v).padStart(5)).join(''));
  for (const r of out.rows) console.log('z=' + r.z, r.line.map(v => String(v).padStart(5)).join(''));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
