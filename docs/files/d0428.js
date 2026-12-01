// 生成盒子台标注图（用户视角，台后向前看）：①②③ 三格，③＝本次夹取目标
// 用法: node boxes_annotated.js [grab|idle]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const MODE = process.argv[2] || 'idle';
(async () => {
  await new Promise(r => server.listen(9214, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 780 });
  await pg.goto('http://127.0.0.1:9214/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));
  await pg.evaluate((grab) => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    if (grab) v.flowAction.trigger();
  }, MODE === 'grab');
  if (MODE === 'grab') {
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 4, { timeout: 60000, polling: 50 });
    await new Promise(r => setTimeout(r, 780));
  }
  // 第一遍：只设相机
  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(0.16, 4.05, -3.05);
    if (v.controls) { v.controls.target.set(0.07, 2.17, -1.27); v.controls.update(); }
    v.camera.lookAt(0.07, 2.17, -1.27);
    v.camera.updateMatrixWorld(true);
    v.camera.updateProjectionMatrix();
  });
  await new Promise(r => setTimeout(r, 400));
  // 第二遍：投影 + 画标签
  await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    // 3D canvas 只是页面中间一块，必须用它的实际矩形做投影，不能拿 window 尺寸
    const rc = v.renderer.domElement.getBoundingClientRect();
    const W = rc.width, H = rc.height;
    const proj = p => { const q = p.clone().project(v.camera); return [rc.left + (q.x * 0.5 + 0.5) * W, rc.top + (-q.y * 0.5 + 0.5) * H]; };
    const cells = [
      { n: '①', sub: '格 1', p: new THREE.Vector3(0.3004, 2.20, -1.2356) },
      { n: '②', sub: '格 2', p: new THREE.Vector3(0.1107, 2.20, -1.2356) },
      { n: '③', sub: '格 3 · 夹取目标', p: new THREE.Vector3(-0.0802, 2.20, -1.2356) },
    ];
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999';
    document.body.appendChild(layer);
    const OFF = { '①': 150, '②': 200, '③': 250 };
    cells.forEach(c => {
      const [x, y] = proj(c.p);
      const off = OFF[c.n] || 150;
      const isT = c.n === '③';
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:${x}px;top:${y - off}px;transform:translate(-50%,-50%);
        background:${isT ? 'rgba(220,38,38,.95)' : 'rgba(15,23,42,.88)'};
        color:#fff;border:1px solid ${isT ? '#fecaca' : '#94a3b8'};border-radius:8px;
        padding:4px 10px;font:600 13px/1.35 "Microsoft YaHei",sans-serif;white-space:nowrap`;
      d.textContent = c.n + ' ' + c.sub;
      layer.appendChild(d);
      const line = document.createElement('div');
      line.style.cssText = `position:absolute;left:${x - 1}px;top:${y - off + 14}px;width:2px;height:${off - 22}px;background:${isT ? '#dc2626' : '#94a3b8'}`;
      layer.appendChild(line);
    });
    const t = document.createElement('div');
    t.style.cssText = `position:absolute;left:20px;top:92px;background:rgba(15,23,42,.88);color:#e2e8f0;
      border:1px solid #334155;border-radius:10px;padding:9px 13px;font:600 13.5px/1.65 "Microsoft YaHei",sans-serif`;
    t.innerHTML = '盒子台 · 用户视角（台后向前看）<br><span style="color:#f87171">③ 为本次夹取格位（最右）</span>　x = −0.0802';
    layer.appendChild(t);
  });
  await new Promise(r => setTimeout(r, 350));
  const out = '_checks/boxes_' + MODE + '.png';
  await pg.screenshot({ path: path.join(ROOT, out) });
  console.log('saved ' + out);
  await b.close(); server.close();
})();
