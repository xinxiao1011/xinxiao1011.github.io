// 定点标注截图：node mark_shot.js OUT PX PY PZ TX TY TZ x,y,z,标签 ...
// 在世界坐标上打十字标记（投影到屏幕），用于核对「哪块几何是哪个零件」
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
const [OUT, PX, PY, PZ, TX, TY, TZ] = [process.argv[2], ...process.argv.slice(3, 9).map(Number)];
const PTS = process.argv.slice(9).map(s => { const a = s.split(','); return { x: +a[0], y: +a[1], z: +a[2], t: a[3] || '' }; });
const W = parseInt(process.env.W || '1200'), H = parseInt(process.env.H || '900');
(async () => {
  await new Promise(r => server.listen(9219, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9219/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, PTS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const nk = v.scene.getObjectByName('NECK_FIX'); if (nk) nk.visible = false;
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    for (const p of PTS) {
      const q = new THREE.Vector3(p.x, p.y, p.z).project(v.camera);
      const sx = r.left + (q.x * 0.5 + 0.5) * r.width;
      const sy = r.top + (-q.y * 0.5 + 0.5) * r.height;
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:' + (sx - 9) + 'px;top:' + (sy - 9) + 'px;width:18px;height:18px;' +
        'border:2px solid #ff2255;border-radius:50%;z-index:99;pointer-events:none;box-shadow:0 0 6px #000';
      const lab = document.createElement('div');
      lab.textContent = p.t;
      lab.style.cssText = 'position:fixed;left:' + (sx + 12) + 'px;top:' + (sy - 20) + 'px;z-index:99;' +
        'font:700 12px/1.2 system-ui;color:#fff;background:rgba(190,10,40,.92);padding:2px 5px;border-radius:3px;pointer-events:none';
      document.body.append(d, lab);
    }
    return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }, PX, PY, PZ, TX, TY, TZ, PTS);
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  await b.close(); server.close();
})();
