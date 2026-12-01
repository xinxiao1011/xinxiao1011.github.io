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
  await new Promise(r => server.listen(9269, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9269/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  await pg.evaluate(() => { const v = window.__twin; v.setAutoRotate(false); v.setAnimationPlaying(false); });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/f69_default.png') });

  const stat = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    const me = (v.labels || []).find(o => o.spec.text === '校准斜台');
    const rr = me.el.getBoundingClientRect(), dd = me.dot.getBoundingClientRect(), ss = me.stem.getBoundingClientRect();
    L.push(`校准斜台：气泡(${Math.round(rr.left)},${Math.round(rr.top)}) 圆点(${Math.round(dd.left + dd.width/2)},${Math.round(dd.top + dd.height/2)}) 引导线=${Math.round(Math.hypot(ss.width, ss.height))}px`);
    const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0);
    let ov = 0, pairs = [];
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i].el.getBoundingClientRect(), c = vis[j].el.getBoundingClientRect();
      if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) { ov++; pairs.push(vis[i].spec.text + '×' + vis[j].spec.text); }
    }
    L.push(`标注总数=${vis.length} 气泡重叠=${ov}` + (pairs.length ? ' [' + pairs.join(', ') + ']' : ''));
    return L.join('\n');
  });
  console.log(stat);

  // 3/4 近景：看清斜台本体 + 标签
  const shots = [
    ['f69_iso1', [1.45, 2.95, -0.10], [0.62, 2.02, 0.70]],
    ['f69_iso2', [1.05, 2.55, -0.05], [0.50, 2.03, 0.71]],
  ];
  for (const [nm, pos, tgt] of shots) {
    await pg.evaluate((pos, tgt) => {
      const v = window.__twin;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.camera.fov = 26; v.camera.updateProjectionMatrix();
      v.camera.position.set(...pos); v.controls.target.set(...tgt); v.controls.update();
    }, pos, tgt);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + nm + '.png') });
    const s = await pg.evaluate(() => {
      const v = window.__twin;
      const me = (v.labels || []).find(o => o.spec.text === '校准斜台');
      const ss = me.stem.getBoundingClientRect();
      const dd = me.dot.getBoundingClientRect();
      return `  引导线=${Math.round(Math.hypot(ss.width, ss.height))}px 圆点可见=${dd.width > 0}`;
    });
    console.log(nm + s);
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
