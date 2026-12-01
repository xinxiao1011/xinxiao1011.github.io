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
const VARS = [
  ['A_ignore',      { at: [0.4974, 0.4640, 0.1096], ignoreParts: true }],
  ['B_ignoreGap34', { at: [0.4974, 0.4640, 0.1096], ignoreParts: true, extraGap: 34 }],
  ['C_overOwn',     { at: [0.4974, 0.4640, 0.1096], overOwn: true }],
  ['D_ignoreBack',  { at: [0.4974, 0.5150, 0.7985], ignoreParts: true }],
];
(async () => {
  await new Promise(r => server.listen(9277, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9277/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const mesh = v.root.getObjectByName('工作台_工装45');
    const spec = { text: '盖子台', tag: 'LID', node: '工作台_工装45', at: [0.5, 1, 0.5], ignoreParts: true };
    const el = document.createElement('div');
    el.className = 'lb'; el.dataset.tag = 'LID';
    el.innerHTML = `<span>盖子台</span><em>LID</em>`;
    const stem = document.createElement('i'); stem.className = 'lb-stem';
    const dot = document.createElement('i'); dot.className = 'lb-dot';
    v.labelLayer.append(el, stem, dot);
    v.labels.push({ spec, mesh, bb: mesh.geometry.boundingBox, el, stem, dot, w: el.offsetWidth, h: el.offsetHeight });
    window.__lid = v.labels[v.labels.length - 1];
  });
  for (const [nm, sp] of VARS) {
    await pg.evaluate((sp) => {
      const L = window.__lid;
      L.spec.at = sp.at; L.spec.ignoreParts = !!sp.ignoreParts;
      L.spec.overOwn = !!sp.overOwn; L.spec.extraGap = sp.extraGap || 0;
    }, sp);
    await new Promise(r => setTimeout(r, 420));
    const m = await pg.evaluate(() => {
      const v = window.__twin, L = window.__lid;
      const rr = L.el.getBoundingClientRect(), dd = L.dot.getBoundingClientRect(), ss = L.stem.getBoundingClientRect();
      const k = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
      const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0 && o !== L);
      const ov = [];
      for (const o of vis) { const c = o.el.getBoundingClientRect(); if (rr.left < c.right && rr.right > c.left && rr.top < c.bottom && rr.bottom > c.top) ov.push(o.spec.text); }
      return { bub: k(rr), dot: [Math.round(dd.left + dd.width / 2), Math.round(dd.top + dd.height / 2)], stem: Math.round(Math.hypot(ss.width, ss.height)), ov };
    });
    console.log(nm.padEnd(14) + ` 气泡[${m.bub}] 圆点(${m.dot}) 引导线=${m.stem}px 重叠=${m.ov.length ? m.ov.join(',') : '无'}`);
    await pg.screenshot({ path: path.join(ROOT, '_checks/try45c_' + nm + '.png') });
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
