// 第 65 轮验证：盒台三格标注 + 静止/夹取 对比（标签用页面 DOM 叠加，按画布矩形投影）
// 用法: node cas_annotate.js [idle|grab]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });

const MODE = process.argv[2] || 'idle';
const CAM = { p: [0.10, 2.72, -1.98], t: [0.11, 2.19, -1.24] };

(async () => {
  await new Promise(r => server.listen(9215, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9215/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));

  await pg.evaluate((p, t) => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(p[0], p[1], p[2]);
    if (v.controls) { v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); }
    v.camera.lookAt(t[0], t[1], t[2]);
    if (v.renderOnce) v.renderOnce();
  }, CAM.p, CAM.t);
  await new Promise(r => setTimeout(r, 500));

  if (MODE === 'grab') {
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); v.flowAction.trigger(); });
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 4, { timeout: 90000, polling: 50 });
    await new Promise(r => setTimeout(r, 600));
  }

  // 画布已用新相机渲染过一帧，再投影
  await pg.evaluate(() => {
    const v = window.__twin;
    const rc = v.renderer.domElement.getBoundingClientRect();
    const proj = (x, y, z) => {
      const q = new window.__THREE.Vector3(x, y, z).project(v.camera);
      return [rc.left + (q.x * 0.5 + 0.5) * rc.width, rc.top + (-q.y * 0.5 + 0.5) * rc.height];
    };
    const cells = [
      { n: '① 第一格 x=+0.3004', x: 0.3004, c: '#22c55e' },
      { n: '② 中间 x=+0.1107', x: 0.1107, c: '#94a3b8' },
      { n: '③ 第三格 x=-0.0802', x: -0.0802, c: '#ef4444' },
    ];
    cells.forEach((c, i) => {
      const [sx, sy] = proj(c.x, 2.30, -1.2356);
      const lab = document.createElement('div');
      lab.textContent = c.n;
      lab.style.cssText = `position:fixed;left:${sx}px;top:${sy - 96 - i * 34}px;transform:translate(-50%,-50%);
        background:${c.c};color:#0b1220;font:600 15px/1.2 system-ui;padding:5px 9px;border-radius:6px;z-index:9999;white-space:nowrap`;
      document.body.appendChild(lab);
      const ln = document.createElement('div');
      ln.style.cssText = `position:fixed;left:${sx - 1}px;top:${sy - 80}px;width:2px;height:78px;background:${c.c};z-index:9998`;
      document.body.appendChild(ln);
    });
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks/cas_ann_' + MODE + '.png') });
  console.log('saved _checks/cas_ann_' + MODE + '.png');
  await b.close(); server.close();
})();
