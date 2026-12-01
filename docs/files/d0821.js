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
const VARIANTS = [
  ['A_default',      { at: [0.5237, 0.7805, 0.4997] }],
  ['B_overOwn',      { at: [0.5237, 0.7805, 0.4997], overOwn: true }],
  ['C_ignore',       { at: [0.5237, 0.7805, 0.4997], ignoreParts: true }],
  ['D_ignore_gap',   { at: [0.5237, 0.7805, 0.4997], ignoreParts: true, extraGap: 24 }],
  ['E_crest',        { at: [0.70, 0.90, 0.50], overOwn: true }],
];
(async () => {
  await new Promise(r => server.listen(9266, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9266/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  await pg.evaluate(() => { const v = window.__twin; v.setAutoRotate(false); v.setAnimationPlaying(false); });
  for (const [nm, spec] of VARIANTS) {
    const r = await pg.evaluate((spec) => {
      const v = window.__twin;
      const L = (v.labels || []).find(o => o.spec.text === '校准斜台');
      L.spec.at = spec.at; L.spec.overOwn = !!spec.overOwn;
      L.spec.ignoreParts = !!spec.ignoreParts; L.spec.extraGap = spec.extraGap || 0;
      return true;
    }, spec);
    await new Promise(r2 => setTimeout(r2, 450));
    const m = await pg.evaluate(() => {
      const v = window.__twin;
      const L = (v.labels || []).find(o => o.spec.text === '校准斜台');
      const rr = L.el.getBoundingClientRect();
      const dd = L.dot.getBoundingClientRect();
      const ss = L.stem.getBoundingClientRect();
      // 与其他标签重叠
      const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0 && o !== L);
      let ov = [];
      for (const o of vis) {
        const c = o.el.getBoundingClientRect();
        if (rr.left < c.right && rr.right > c.left && rr.top < c.bottom && rr.bottom > c.top) ov.push(o.spec.text);
      }
      return { bub: [Math.round(rr.left), Math.round(rr.top)], dot: [Math.round(dd.left + dd.width / 2), Math.round(dd.top + dd.height / 2)],
               stem: Math.round(Math.hypot(ss.width, ss.height)), ov };
    });
    console.log(nm.padEnd(14) + ` 气泡(${m.bub}) 圆点(${m.dot}) 引导线=${m.stem}px 重叠=${m.ov.length ? m.ov.join(',') : '无'}`);
    await pg.screenshot({ path: path.join(ROOT, '_checks/try69_' + nm + '.png') });
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
