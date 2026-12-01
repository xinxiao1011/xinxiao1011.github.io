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
  await new Promise(r => server.listen(9264, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/标注|Twin|缺/.test(t)) console.log('[console] ' + t); });
  await pg.goto('http://127.0.0.1:9264/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));

  const info = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    L.push('标注总数=' + (v.labels || []).length);
    const me = (v.labels || []).find(o => o.spec.text === '校准斜台');
    L.push('找到校准斜台: ' + !!me);
    if (me) {
      const r = me.el.getBoundingClientRect();
      const d = me.dot.getBoundingClientRect();
      const s = me.stem.getBoundingClientRect();
      L.push(`  气泡 屏幕 (${(r.left).toFixed(0)},${(r.top).toFixed(0)}) ${r.width.toFixed(0)}x${r.height.toFixed(0)}  文本="${me.el.innerText.replace(/\n/g,'|')}"`);
      L.push(`  圆点 屏幕 (${(d.left + d.width/2).toFixed(0)},${(d.top + d.height/2).toFixed(0)})  显示=${d.width > 0}`);
      L.push(`  引导线 长=${Math.hypot(s.width, s.height).toFixed(0)}px`);
    }
    // 重叠统计
    const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0);
    let ov = 0; const pairs = [];
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i].el.getBoundingClientRect(), c = vis[j].el.getBoundingClientRect();
      if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) { ov++; pairs.push(vis[i].spec.text + '×' + vis[j].spec.text); }
    }
    L.push('可见标注=' + vis.length + '  重叠对=' + ov + (pairs.length ? '  [' + pairs.join(', ') + ']' : ''));
    return L.join('\n');
  });
  console.log(info);
  await pg.screenshot({ path: path.join(ROOT, '_checks/l69_default.png') });

  // 近景：对准校准斜台
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.position.set(-0.20, 2.62, -0.32);
    v.controls.target.set(0.445, 2.03, 0.709);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_checks/l69_close.png') });

  const info2 = await pg.evaluate(() => {
    const v = window.__twin;
    const me = (v.labels || []).find(o => o.spec.text === '校准斜台');
    const d = me.dot.getBoundingClientRect();
    const s = me.stem.getBoundingClientRect();
    return `近景：圆点 (${(d.left + d.width/2).toFixed(0)},${(d.top + d.height/2).toFixed(0)}) 引导线 ${Math.hypot(s.width, s.height).toFixed(0)}px`;
  });
  console.log(info2);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
