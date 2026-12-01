// 默认视角下把若干世界点投影成屏幕像素，并输出截图（便于核对锚点落位）
// node proj_point.js OUT.png x,y,z [x,y,z ...]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || '_checks/proj.png';
const PTS = process.argv.slice(3).map(s => s.split(',').map(Number));
(async () => {
  await new Promise(r => server.listen(9143, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:9143/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const info = await pg.evaluate(async (PTS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const r = v.renderer.domElement.getBoundingClientRect();
    const out = PTS.map(([x, y, z]) => {
      const p = new THREE.Vector3(x, y, z).project(v.camera);
      return [Math.round(r.left + (p.x + 1) / 2 * r.width), Math.round(r.top + (1 - (p.y + 1) / 2) * r.height), +p.z.toFixed(3)];
    });
    return { out, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      cam: v.camera.position.toArray().map(n => +n.toFixed(2)), tgt: v.controls.target.toArray().map(n => +n.toFixed(2)) };
  }, PTS);
  console.log(JSON.stringify(info));
  await pg.screenshot({ path: OUT });
  await b.close(); server.close();
})();
