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
  await new Promise(r => server.listen(9288, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9288/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1100));
  await pg.evaluate(() => { const v = window.__twin; v.setAutoRotate(false); v.setAnimationPlaying(false); });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/f70_default.png') });
  // 对照：临时把盖子台藏掉，量固定台原引导线
  const before = await pg.evaluate(() => {
    const v = window.__twin;
    const lid = (v.labels || []).find(o => o.spec.text === '盖子台');
    lid.el.style.display = 'none'; lid.stem.style.display = 'none'; lid.dot.style.display = 'none';
    lid.hidden = true;
    const fix = (v.labels || []).find(o => o.spec.text === '固定台');
    return `对照(隐藏盖子台)：固定台引导线=${Math.round(Math.hypot(fix.stem.getBoundingClientRect().width, fix.stem.getBoundingClientRect().height))}px 气泡(${Math.round(fix.el.getBoundingClientRect().left)},${Math.round(fix.el.getBoundingClientRect().top)})`;
  });
  console.log(before);
  const after = await pg.evaluate(() => {
    const v = window.__twin;
    const lid = (v.labels || []).find(o => o.spec.text === '盖子台');
    lid.el.style.display = ''; lid.stem.style.display = ''; lid.dot.style.display = ''; lid.hidden = false;
    return true;
  });

  const stat = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    const g = (t) => (v.labels || []).find(o => o.spec.text === t);
    const lid = g('盖子台'), fix = g('固定台');
    L.push('找到 盖子台: ' + !!lid + ' / 固定台: ' + !!fix);
    const r = (o) => { const q = o.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; };
    if (lid) {
      L.push(`  盖子台 气泡[${r(lid.el)}] 圆点(${r(lid.dot)}) 引导线=${Math.round(Math.hypot(lid.stem.getBoundingClientRect().width, lid.stem.getBoundingClientRect().height))}px`);
      L.push(`  固定台 气泡[${r(fix.el)}] 圆点(${r(fix.dot)})`);
      const a = lid.dot.getBoundingClientRect(), c = fix.dot.getBoundingClientRect();
      L.push(`  两圆点间距=${Math.round(Math.hypot((a.left + a.width / 2) - (c.left + c.width / 2), (a.top + a.height / 2) - (c.top + c.height / 2)))}px`);
    }
    const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0);
    let ov = 0, pairs = [];
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i].el.getBoundingClientRect(), c = vis[j].el.getBoundingClientRect();
      if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) { ov++; pairs.push(vis[i].spec.text + '×' + vis[j].spec.text); }
    }
    L.push(`可见标注=${vis.length} 气泡重叠=${ov}` + (pairs.length ? ' [' + pairs.join(', ') + ']' : ''));
    return L.join('\n');
  });
  console.log(stat);

  // 近景：正对盖子台平面
  const shots = [
    ['f70_near', [1.05, 2.52, 0.95], [0.416, 2.01, 0.180]],
    ['f70_low',  [0.95, 2.28, 0.62], [0.416, 2.02, 0.180]],
  ];
  for (const [nm, pos, tgt] of shots) {
    await pg.evaluate((pos, tgt) => {
      const v = window.__twin;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(...pos); v.controls.target.set(...tgt); v.controls.update();
    }, pos, tgt);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + nm + '.png') });
    const s = await pg.evaluate(() => {
      const v = window.__twin;
      const lid = (v.labels || []).find(o => o.spec.text === '盖子台');
      const a = lid.dot.getBoundingClientRect(), f = (v.labels || []).find(o => o.spec.text === '固定台').dot.getBoundingClientRect();
      return `  近景：圆点间距=${Math.round(Math.hypot((a.left) - (f.left), (a.top) - (f.top)))}px 引导线=${Math.round(Math.hypot(lid.stem.getBoundingClientRect().width, lid.stem.getBoundingClientRect().height))}px`;
    });
    console.log(nm + s);
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
