// 生成带标注的对照图：用户视角（台后）下 ①②③ 三格，③＝本次夹取目标
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(const process_env_grab = process.env.GRAB !== '0';
(async () => {
  await new Promise(r => server.listen(9213, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 780 });
  await pg.goto('http://127.0.0.1:9213/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    if (process_env_grab) v.flowAction.trigger();
  });
  if (process_env_grab) {
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 4, { timeout: 60000, polling: 50 });
    await new Promise(r => setTimeout(r, 760));
  }
  await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(1.2, 3.4, -3.0);
    if (v.controls) { v.controls.target.set(0.05, 2.16, -1.28); v.controls.update(); }
    v.camera.lookAt(0.05, 2.16, -1.28);
    v.camera.updateMatrixWorld(true);
    v.camera.updateProjectionMatrix();
  });
  // 先让渲染循环用新相机渲染一帧，再投影（否则 matrixWorldInverse 是旧的）
  await new Promise(r => setTimeout(r, 350));
  await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const W = window.innerWidth, H = window.innerHeight;
    const proj = p => { const q = p.clone().project(v.camera); return [(q.x * 0.5 + 0.5) * W, (-q.y * 0.5 + 0.5) * H]; };
    const cells = [
      { n: '①', sub: '格1', p: new THREE.Vector3(0.3004, 2.18, -1.2356) },
      { n: '②', sub: '格2', p: new THREE.Vector3(0.1107, 2.18, -1.2356) },
      { n: '③', sub: '格3 · 夹取目标', p: new THREE.Vector3(-0.0802, 2.18, -1.2356) },
    ];
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999';
    document.body.appendChild(layer);
    cells.forEach(c => {
      const [x, y] = proj(c.p);
      const isTarget = c.n === '③';
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:${x}px;top:${y - 96}px;transform:translate(-50%,-50%);
        background:${isTarget ? 'rgba(239,68,68,.92)' : 'rgba(15,23,42,.85)'};
        color:#fff;border:1px solid ${isTarget ? '#fecaca' : '#64748b'};border-radius:8px;
        padding:4px 9px;font:600 13px/1.35 "Microsoft YaHei",sans-serif;white-space:nowrap;text-align:center`;
      d.innerHTML = c.n + ' ' + c.sub;
      layer.appendChild(d);
      const line = document.createElement('div');
      line.style.cssText = `position:absolute;left:${x - 1}px;top:${y - 80}px;width:2px;height:72px;background:${isTarget ? '#ef4444' : '#94a3b8'}`;
      layer.appendChild(line);
    });
    const t = document.createElement('div');
    t.style.cssText = `position:absolute;left:24px;top:96px;background:rgba(15,23,42,.86);color:#e2e8f0;
      border:1px solid #334155;border-radius:10px;padding:10px 14px;font:600 14px/1.6 "Microsoft YaHei",sans-serif`;
    t.innerHTML = '盒子台 · 用户视角（台后向前看）<br><span style="color:#f87171">③ 为本次夹取格位</span>　x = −0.0802';
    layer.appendChild(t);
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/flow63_annotated_' + (process_env_grab ? 'grab' : 'idle') + '.png') });
  console.log('saved _checks/flow63_annotated_' + (process_env_grab ? 'grab' : 'idle') + '.png');
  await b.close(); server.close();
})();
