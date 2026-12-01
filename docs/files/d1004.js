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
  await new Promise(r => server.listen(9276, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9276/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const sr = v.stage.getBoundingClientRect();
    L.push(`stage rect left=${sr.left.toFixed(0)} top=${sr.top.toFixed(0)} ${sr.width}x${sr.height}`);
    L.push(`camera pos=(${v.camera.position.toArray().map(n => n.toFixed(2))}) target=(${v.controls.target.toArray().map(n => n.toFixed(2))}) fov=${v.camera.fov}`);
    const mb = new THREE.Box3().setFromObject(v.root);
    L.push('模型盒 ' + mb.min.toArray().map(n => n.toFixed(2)) + ' ~ ' + mb.max.toArray().map(n => n.toFixed(2)));
    const m = v.root.getObjectByName('工作台_工装45');
    const bb = new THREE.Box3().setFromObject(m);
    const W = sr.width, H = sr.height;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      p.set((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).project(v.camera);
      const sx = (p.x * 0.5 + 0.5) * W + sr.left, sy = (-p.y * 0.5 + 0.5) * H + sr.top;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    L.push(`工装45 屏幕(viewport) x[${x0.toFixed(0)},${x1.toFixed(0)}] y[${y0.toFixed(0)},${y1.toFixed(0)}] = ${(x1 - x0).toFixed(0)}x${(y1 - y0).toFixed(0)} px`);
    // 标签层坐标基准：某个标签的 dot 与 left 样式对比
    const fix = (v.labels || []).find(o => o.spec.text === '固定台');
    const dd = fix.dot.getBoundingClientRect();
    L.push(`固定台 dot viewport (${(dd.left + dd.width / 2).toFixed(0)},${(dd.top + dd.height / 2).toFixed(0)})  style.left=${fix.dot.style.left} top=${fix.dot.style.top}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
